-- Migration 0012: open-ended goals.
--
-- Not every goal has a number and a date. Sometimes he just wants to put money
-- away on a rhythm and look when he feels like it. Those goals have no target,
-- no finish date and no reveal date: the rhythm and the range are the whole
-- goal, and the reveal happens when he asks for it.
--
-- Two rules follow from that, and they are the reason this is a kind and not a
-- zero target:
--   - there is nothing to aim at, so an open goal's payments stay a flat random
--     draw inside his range (aiming only applies to goals with a target);
--   - there is no "can this reach it" question, so no feasibility warning.

alter table stash.goals add column if not exists kind text not null default 'target';
alter table stash.goals drop constraint if exists stash_goals_kind_check;
alter table stash.goals add constraint stash_goals_kind_check check (kind in ('target','open'));

-- a target goal keeps everything it had; an open goal carries none of it
alter table stash.goals alter column target_cents drop not null;
alter table stash.goals alter column target_date drop not null;
alter table stash.goals alter column reveal_date drop not null;

alter table stash.goals drop constraint if exists stash_goals_target_fields;
alter table stash.goals add constraint stash_goals_target_fields check (
  (kind = 'target' and target_cents is not null and target_cents > 0
     and target_date is not null and reveal_date is not null)
  or (kind = 'open' and target_cents is null and target_date is null and reveal_date is null)
);

-- ---------- payments ----------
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

  if g.status <> 'active' or today < g.start_date then
    return;
  end if;
  if g.target_date is not null and today > g.target_date then
    return;
  end if;

  if g.frequency = 'daily' then
    p_start := today; p_end := today;
  else
    if extract(dow from today)::int <> g.pay_day then
      return;
    end if;
    p_start := today; p_end := today + 6;
    if g.target_date is not null and p_end > g.target_date then p_end := g.target_date; end if;
  end if;

  if g.kind = 'open' then
    -- nothing to aim at: the plain random draw he asked for
    amt := g.min_cents + floor(random() * (g.max_cents - g.min_cents + 1))::bigint;
  else
    select coalesce(sum(coalesce(confirmed_cents, amount_cents)), 0)
      into paid
      from stash.periods
     where goal_id = g.id and status = 'transferred';

    needed := greatest(g.target_cents - paid, 0);
    v_left := stash.scheduled_payments(p_start, g.target_date, g.frequency, g.pay_day);
    if v_left < 1 then v_left := 1; end if;

    centre := needed::numeric / v_left;
    spread := least(centre - g.min_cents, g.max_cents - centre);
    if spread is null or spread < 0 then spread := 0; end if;

    amt := round(centre + (random() * 2 - 1) * spread);
    amt := greatest(g.min_cents, least(g.max_cents, amt));
  end if;

  insert into stash.periods (goal_id, user_id, period_start, period_end, amount_cents)
  values (g.id, g.user_id, p_start, p_end, amt)
  on conflict (goal_id, period_start) do nothing;
end;
$$;

-- ---------- home ----------
drop function if exists stash.home_state();
create function stash.home_state()
returns table (
  goal_id uuid, name text, icon text, frequency text,
  amount_cents bigint, due_today boolean, period_id uuid, period_status text,
  next_due date, proof_status text,
  payments_left int, reach_at_max bigint, reachable boolean,
  target_cents bigint, target_date date, max_cents bigint,
  kind text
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
         case when g.kind = 'open' then null::int else l.remaining end,
         case when g.kind = 'open' then null::bigint else (paid.paid + l.remaining * g.max_cents)::bigint end,
         case when g.kind = 'open' then null::boolean else (paid.paid + l.remaining * g.max_cents) >= g.target_cents end,
         g.target_cents, g.target_date, g.max_cents,
         g.kind
    from stash.goals g
    left join stash.periods p on p.goal_id = g.id and p.period_start = today
    cross join lateral (
      select greatest(
        case when g.target_date is null then 0
             else stash.scheduled_payments(greatest(today, g.start_date), g.target_date, g.frequency, g.pay_day)
        end, 0) as remaining
    ) l
    cross join lateral (
      select coalesce(sum(coalesce(q.confirmed_cents, q.amount_cents)), 0)::bigint as paid
        from stash.periods q where q.goal_id = g.id and q.status = 'transferred'
    ) paid
   where g.user_id = auth.uid() and g.status = 'active'
     and today >= g.start_date
     and (g.target_date is null or today <= g.target_date)
   order by g.created_at;
end;
$$;

revoke all on function stash.home_state() from public;
revoke all on function stash.home_state() from anon;
grant execute on function stash.home_state() to authenticated;

-- ---------- reveal ----------
-- A target goal still waits for its date. An open goal reveals whenever he asks.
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
  if g.reveal_date is not null and today < g.reveal_date then
    raise exception 'not revealed yet';
  end if;

  return query
  select g.name, g.target_cents,
         coalesce(sum(coalesce(p.confirmed_cents, p.amount_cents)) filter (where p.status = 'transferred'), 0)::bigint,
         case when g.target_cents is null then null::bigint
              else (coalesce(sum(coalesce(p.confirmed_cents, p.amount_cents)) filter (where p.status = 'transferred'), 0) - g.target_cents)::bigint
         end,
         count(p.id) filter (where p.status = 'transferred')::int,
         count(p.id) filter (where p.status = 'missed')::int,
         (coalesce(g.target_date, today) - g.start_date + 1)::int,
         g.reveal_date
    from stash.periods p
   where p.goal_id = g.id;
end;
$$;

revoke all on function stash.reveal(uuid) from public;
revoke all on function stash.reveal(uuid) from anon;
grant execute on function stash.reveal(uuid) to authenticated;
