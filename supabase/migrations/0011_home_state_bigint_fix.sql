-- Migration 0011: the same home_state as 0010, with the sum cast to bigint.
--
-- 0010 declared reach_at_max as bigint but built it from sum(), which returns
-- numeric, so the function failed at run time with "Returned type numeric does
-- not match expected type bigint". Caught the moment the preview loaded it.
--
-- 0009 added how many payments are left and what the max would reach. The
-- warning needs the goal's own target, its date and its ceiling to read in plain
-- words: "At $40 max a week you'll reach $1,040 by 29 June 2027, not $3,750."

drop function if exists stash.home_state();
create function stash.home_state()
returns table (
  goal_id uuid, name text, icon text, frequency text,
  amount_cents bigint, due_today boolean, period_id uuid, period_status text,
  next_due date, proof_status text,
  payments_left int, reach_at_max bigint, reachable boolean,
  target_cents bigint, target_date date, max_cents bigint
) language plpgsql security definer set search_path = stash, public as $$
declare tz text; today date;
begin
  select s.timezone into tz from stash.settings s where s.user_id = auth.uid();
  tz := coalesce(tz, 'Australia/Brisbane');
  today := (now() at time zone tz)::date;

  perform stash.ensure_periods(g.id) from stash.goals g
   where g.user_id = auth.uid() and g.status = 'active';

  return query
  select g.id, g.name, g.icon, g.frequency,
         p.amount_cents,
         (p.id is not null and p.period_start = today),
         p.id, p.status,
         case when p.period_start = today then null::date
              when g.frequency = 'daily' then today + 1
              else (today + ((g.pay_day - extract(dow from today)::int + 7) % 7))::date
         end,
         p.proof_status,
         l.remaining,
         (paid.paid + l.remaining * g.max_cents)::bigint,
         (paid.paid + l.remaining * g.max_cents) >= g.target_cents,
         g.target_cents, g.target_date, g.max_cents
    from stash.goals g
    left join stash.periods p on p.goal_id = g.id and p.period_start = today
    cross join lateral (
      select greatest(stash.scheduled_payments(greatest(today, g.start_date), g.target_date, g.frequency, g.pay_day), 0) as remaining
    ) l
    cross join lateral (
      select coalesce(sum(coalesce(q.confirmed_cents, q.amount_cents)), 0)::bigint as paid
        from stash.periods q where q.goal_id = g.id and q.status = 'transferred'
    ) paid
   where g.user_id = auth.uid() and g.status = 'active' and today between g.start_date and g.target_date
   order by g.created_at;
end;
$$;

revoke all on function stash.home_state() from public;
revoke all on function stash.home_state() from anon;
grant execute on function stash.home_state() to authenticated;
