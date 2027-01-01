-- Migration 0009: payments are steered toward the goal, and the app can tell
-- when a goal has become impossible.
--
-- Until now every payment was a flat random draw inside min/max, with no idea
-- what the goal was. A goal could be unreachable from the first day (his Tow
-- truck goal can reach $1,040 of a $3,750 target) and nothing said so, and even
-- a reachable goal drifted by luck.
--
-- The draw now centres on what is still needed divided by the payments left, and
-- stays random in a window around that centre, inside his own min and max. Early
-- payments sit near the average; as payments land, the centre moves to pull the
-- total back toward the target, so an achievable goal actually lands on it.
--
-- The blind rule is untouched: the steering reads the running total inside the
-- database and never shows it to anyone.

create or replace function stash.ensure_periods(p_goal_id uuid)
returns void language plpgsql security definer set search_path = stash, public as $$
declare
  g stash.goals;
  tz text; today date;
  p_start date; p_end date;
  paid bigint; needed bigint; v_left int;
  centre numeric; spread numeric; amt bigint;
begin
  select * into g from stash.goals where id = p_goal_id;
  if not found then return; end if;

  select timezone into tz from stash.settings where user_id = g.user_id;
  tz := coalesce(tz, 'Australia/Brisbane');
  today := (now() at time zone tz)::date;

  update stash.periods set status = 'missed'
   where goal_id = g.id and status = 'due' and period_end < today;

  if g.status <> 'active' or today < g.start_date or today > g.target_date then
    return;
  end if;

  if g.frequency = 'daily' then
    p_start := today; p_end := today;
  else
    if extract(dow from today)::int <> g.pay_day then
      return;
    end if;
    p_start := today; p_end := today + 6;
    if p_end > g.target_date then p_end := g.target_date; end if;
  end if;

  -- what has actually been transferred so far (a raised payment counts as what
  -- he paid, not what was drawn), and how many payments are still to come
  select coalesce(sum(coalesce(confirmed_cents, amount_cents)), 0)
    into paid
    from stash.periods
   where goal_id = g.id and status = 'transferred';

  needed := greatest(g.target_cents - paid, 0);
  v_left := stash.scheduled_payments(p_start, g.target_date, g.frequency, g.pay_day);
  if v_left < 1 then v_left := 1; end if;

  centre := needed::numeric / v_left;
  -- the window around the centre, never reaching outside his own min and max;
  -- when the centre is outside the range the draw sits on the nearest edge
  spread := least(centre - g.min_cents, g.max_cents - centre);
  if spread is null or spread < 0 then spread := 0; end if;

  amt := round(centre + (random() * 2 - 1) * spread);
  amt := greatest(g.min_cents, least(g.max_cents, amt));

  insert into stash.periods (goal_id, user_id, period_start, period_end, amount_cents)
  values (g.id, g.user_id, p_start, p_end, amt)
  on conflict (goal_id, period_start) do nothing;
end;
$$;

-- What Home needs to say "this one cannot reach its target any more".
drop function if exists stash.home_state();
create function stash.home_state()
returns table (
  goal_id uuid, name text, icon text, frequency text,
  amount_cents bigint, due_today boolean, period_id uuid, period_status text,
  next_due date, proof_status text,
  payments_left int, reach_at_max bigint, reachable boolean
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
         (paid.paid + l.remaining * g.max_cents),
         (paid.paid + l.remaining * g.max_cents) >= g.target_cents
    from stash.goals g
    left join stash.periods p on p.goal_id = g.id and p.period_start = today
    cross join lateral (
      select greatest(stash.scheduled_payments(greatest(today, g.start_date), g.target_date, g.frequency, g.pay_day), 0) as remaining
    ) l
    cross join lateral (
      select coalesce(sum(coalesce(q.confirmed_cents, q.amount_cents)), 0) as paid
        from stash.periods q where q.goal_id = g.id and q.status = 'transferred'
    ) paid
   where g.user_id = auth.uid() and g.status = 'active' and today between g.start_date and g.target_date
   order by g.created_at;
end;
$$;

revoke all on function stash.home_state() from public;
revoke all on function stash.home_state() from anon;
grant execute on function stash.home_state() to authenticated;
