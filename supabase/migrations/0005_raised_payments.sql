-- Migration 0005: extra contributions.
--
-- He can raise a payment before confirming it: tap the amount, put more on top
-- of the random draw, confirm that. The drawn amount stays on the row for the
-- audit trail, and what he actually paid is recorded separately, so the reveal
-- total is what he transferred rather than what was suggested.
--
-- A raise can only go up. The random amount is the floor: it is the number he
-- was given, and lowering it would be a different feature with a different
-- conversation about whether the goal still gets there.

alter table stash.periods add column if not exists confirmed_cents bigint;

create or replace function stash.confirm_periods_raised(p_period_ids uuid[], p_amounts bigint[])
returns integer language plpgsql security definer set search_path = stash, public as $$
declare n int;
begin
  if p_period_ids is null or p_amounts is null then
    raise exception 'periods and amounts are required';
  end if;
  if array_length(p_period_ids, 1) is distinct from array_length(p_amounts, 1) then
    raise exception 'one amount per period';
  end if;

  update stash.periods p
     set status = 'transferred',
         confirmed_at = now(),
         confirmed_cents = greatest(p.amount_cents, a.amt)
    from (select unnest(p_period_ids) as pid, unnest(p_amounts) as amt) a
   where p.id = a.pid
     and p.user_id = auth.uid()
     and p.status = 'due'
     and a.amt >= p.amount_cents;

  get diagnostics n = row_count;
  return n;
end;
$$;

-- The plain confirm records the drawn amount as what was paid, so the reveal
-- has one column to sum either way.
create or replace function stash.confirm_periods(p_period_ids uuid[])
returns integer language plpgsql security definer set search_path = stash, public as $$
declare n int;
begin
  update stash.periods p
     set status = 'transferred', confirmed_at = now(),
         confirmed_cents = coalesce(p.confirmed_cents, p.amount_cents)
   where p.id = any(p_period_ids) and p.user_id = auth.uid() and p.status = 'due';
  get diagnostics n = row_count;
  return n;
end;
$$;

-- Undo clears the paid figure with the status, so an undone payment cannot be
-- counted twice.
create or replace function stash.undo_confirm(p_period_ids uuid[])
returns integer language plpgsql security definer set search_path = stash, public as $$
declare n int;
begin
  update stash.periods p set status = 'due', confirmed_at = null, confirmed_cents = null
   where p.id = any(p_period_ids) and p.user_id = auth.uid()
     and p.status = 'transferred' and p.confirmed_at > now() - interval '10 minutes';
  get diagnostics n = row_count;
  return n;
end;
$$;

-- The reveal sums what he actually transferred, not what was suggested.
create or replace function stash.reveal(p_goal_id uuid)
returns table (
  name text, target_cents bigint, saved_cents bigint, difference_cents bigint,
  payments_completed int, payments_missed int, duration_days int, reveal_date date
) language plpgsql security definer set search_path = stash, public as $$
declare g stash.goals; tz text; today date;
begin
  select * into g from stash.goals where id = p_goal_id and user_id = auth.uid();
  if not found then raise exception 'not found'; end if;
  select timezone into tz from stash.settings where user_id = auth.uid();
  tz := coalesce(tz, 'Australia/Brisbane');
  today := (now() at time zone tz)::date;
  if today < g.reveal_date then raise exception 'not revealed yet'; end if;

  return query
  select g.name, g.target_cents,
         coalesce(sum(coalesce(p.confirmed_cents, p.amount_cents)) filter (where p.status = 'transferred'), 0)::bigint,
         (coalesce(sum(coalesce(p.confirmed_cents, p.amount_cents)) filter (where p.status = 'transferred'), 0) - g.target_cents)::bigint,
         count(p.id) filter (where p.status = 'transferred')::int,
         count(p.id) filter (where p.status = 'missed')::int,
         (g.target_date - g.start_date + 1)::int,
         g.reveal_date
    from stash.periods p
   where p.goal_id = g.id;
end;
$$;

revoke all on function stash.confirm_periods_raised(uuid[], bigint[]) from public;
revoke all on function stash.confirm_periods_raised(uuid[], bigint[]) from anon;
grant execute on function stash.confirm_periods_raised(uuid[], bigint[]) to authenticated;
revoke all on function stash.confirm_periods(uuid[]) from public;
revoke all on function stash.confirm_periods(uuid[]) from anon;
grant execute on function stash.confirm_periods(uuid[]) to authenticated;
revoke all on function stash.undo_confirm(uuid[]) from public;
revoke all on function stash.undo_confirm(uuid[]) from anon;
grant execute on function stash.undo_confirm(uuid[]) to authenticated;
revoke all on function stash.reveal(uuid) from public;
revoke all on function stash.reveal(uuid) from anon;
grant execute on function stash.reveal(uuid) to authenticated;
