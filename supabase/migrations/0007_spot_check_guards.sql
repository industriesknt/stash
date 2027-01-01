-- Migration 0007: close the two ways round a spot check.
--
-- 1. A payment with a pending check must not confirm on the next try. The dice
--    are skipped once a check exists (so it cannot be re-rolled), but the
--    payment still cannot go through until the check is answered.
-- 2. Undo must not lift a checked payment back to due. Otherwise confirming,
--    seeing the check, and undoing would clear it.
--
-- home_state gains proof_status so Home can show what a payment came to.

create or replace function stash.confirm_periods_gated(
  p_period_ids uuid[], p_amounts bigint[], p_chance numeric default 0.25
) returns table (period_id uuid, needs_proof boolean)
language plpgsql security definer set search_path = stash, public as $$
declare i int; pid uuid; amt bigint; stopped boolean; waiting boolean;
begin
  if p_period_ids is null or p_amounts is null then
    raise exception 'periods and amounts are required';
  end if;
  if array_length(p_period_ids, 1) is distinct from array_length(p_amounts, 1) then
    raise exception 'one amount per period';
  end if;
  if p_chance < 0 or p_chance > 1 then
    raise exception 'chance must be between 0 and 1';
  end if;

  for i in 1 .. array_length(p_period_ids, 1) loop
    pid := p_period_ids[i];
    amt := p_amounts[i];

    if not exists (
      select 1 from stash.periods p
       where p.id = pid and p.user_id = auth.uid()
         and p.status = 'due' and amt >= p.amount_cents
    ) then
      continue;
    end if;

    -- an unanswered check still stands: the payment waits for it
    select exists (
      select 1 from stash.spot_checks s where s.period_id = pid and s.status = 'pending'
    ) into waiting;
    if waiting then
      period_id := pid; needs_proof := true; return next;
      continue;
    end if;

    -- one draw per payment, ever
    stopped := false;
    if not exists (select 1 from stash.spot_checks s where s.period_id = pid) then
      stopped := random() < p_chance;
    end if;

    if stopped then
      insert into stash.spot_checks (user_id, period_id) values (auth.uid(), pid);
      period_id := pid; needs_proof := true; return next;
    else
      update stash.periods p
         set status = 'transferred', confirmed_at = now(),
             confirmed_cents = greatest(p.amount_cents, amt)
       where p.id = pid;
      period_id := pid; needs_proof := false; return next;
    end if;
  end loop;
end;
$$;

-- Undo stays the same except that a checked payment cannot be lifted.
create or replace function stash.undo_confirm(p_period_ids uuid[])
returns integer language plpgsql security definer set search_path = stash, public as $$
declare n int;
begin
  update stash.periods p set status = 'due', confirmed_at = null, confirmed_cents = null
   where p.id = any(p_period_ids) and p.user_id = auth.uid()
     and p.status = 'transferred' and p.confirmed_at > now() - interval '10 minutes'
     and not exists (select 1 from stash.spot_checks s where s.period_id = p.id);
  get diagnostics n = row_count;
  return n;
end;
$$;

drop function if exists stash.home_state();
create function stash.home_state()
returns table (
  goal_id uuid, name text, icon text, frequency text,
  amount_cents bigint, due_today boolean, period_id uuid, period_status text,
  next_due date, proof_status text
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
         p.proof_status
    from stash.goals g
    left join stash.periods p on p.goal_id = g.id and p.period_start = today
   where g.user_id = auth.uid() and g.status = 'active' and today between g.start_date and g.target_date
   order by g.created_at;
end;
$$;

revoke all on function stash.home_state() from public;
revoke all on function stash.home_state() from anon;
grant execute on function stash.home_state() to authenticated;
