-- stash. core schema
-- Money is integer cents everywhere. No floats.
create schema if not exists stash;
grant usage on schema stash to authenticated;

-- ---------- settings ----------
create table if not exists stash.settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  currency text not null default 'AUD',
  haptics boolean not null default true,
  reminders_enabled boolean not null default true,
  reminder_time time not null default '19:00',
  timezone text not null default 'Australia/Brisbane',
  onboarded boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------- goals ----------
create table if not exists stash.goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 60),
  icon text not null default 'target',
  target_cents bigint not null check (target_cents > 0),
  start_date date not null,
  target_date date not null,
  frequency text not null check (frequency in ('daily','weekly')),
  pay_day smallint check (pay_day between 0 and 6),
  min_cents bigint not null check (min_cents > 0),
  max_cents bigint not null,
  status text not null default 'active' check (status in ('active','paused','completed','archived')),
  reveal_date date not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint stash_goals_range check (max_cents >= min_cents),
  constraint stash_goals_dates check (target_date >= start_date),
  constraint stash_goals_weekly_day check (frequency <> 'weekly' or pay_day is not null)
);
create index if not exists stash_goals_user_idx on stash.goals (user_id, status);

-- ---------- payment periods ----------
-- One row per goal per payment period. The unique constraint is what makes
-- generation idempotent: a period can only ever be created once, so the amount
-- cannot be rerolled by refreshing, reinstalling or reopening the app.
create table if not exists stash.periods (
  id uuid primary key default gen_random_uuid(),
  goal_id uuid not null references stash.goals(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  period_start date not null,
  period_end date not null,
  amount_cents bigint not null check (amount_cents > 0),
  status text not null default 'due' check (status in ('due','transferred','missed')),
  generated_at timestamptz not null default now(),
  confirmed_at timestamptz,
  unique (goal_id, period_start)
);
create index if not exists stash_periods_user_idx on stash.periods (user_id, period_start desc);

-- ---------- access rules ----------
alter table stash.settings enable row level security;
alter table stash.goals enable row level security;
alter table stash.periods enable row level security;

drop policy if exists stash_settings_own on stash.settings;
create policy stash_settings_own on stash.settings for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists stash_goals_own on stash.goals;
create policy stash_goals_own on stash.goals for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists stash_periods_read on stash.periods;
create policy stash_periods_read on stash.periods for select
  using (user_id = auth.uid());
-- periods are only ever written by the functions below, never by the client
revoke insert, update, delete on stash.periods from authenticated, anon;

-- Blind saving is enforced here, not in the interface: the client is allowed to
-- read a period's status and dates but not its amount. Today's amount reaches the
-- app through stash.due_today(), and a goal's total only through stash.reveal().
revoke select on stash.periods from authenticated, anon;
grant select (id, goal_id, user_id, period_start, period_end, status, generated_at, confirmed_at)
  on stash.periods to authenticated;

grant select, insert, update, delete on stash.goals to authenticated;
grant select, insert, update on stash.settings to authenticated;

-- ---------- helpers ----------
create or replace function stash.today_for(p_user uuid) returns date
language sql stable security definer set search_path = stash, public as $$
  select (now() at time zone coalesce((select timezone from stash.settings where user_id = p_user), 'Australia/Brisbane'))::date;
$$;

-- Number of scheduled payment opportunities between two dates, counted on the
-- goal's real schedule rather than assuming 52 weeks a year.
create or replace function stash.scheduled_payments(p_start date, p_end date, p_freq text, p_pay_day smallint)
returns integer language sql immutable as $$
  select case
    when p_end < p_start then 0
    when p_freq = 'daily' then (p_end - p_start + 1)
    else (
      select count(*)::int from generate_series(p_start, p_end, interval '1 day') d
      where extract(dow from d)::int = p_pay_day
    )
  end;
$$;

-- Marks any period whose window has closed without a confirmation as missed,
-- then generates the current period for an active goal if it does not exist yet.
create or replace function stash.ensure_periods(p_goal_id uuid)
returns void language plpgsql security definer set search_path = stash, public as $$
declare
  g stash.goals;
  tz text;
  today date;
  p_start date;
  p_end date;
  amt bigint;
begin
  select * into g from stash.goals where id = p_goal_id and user_id = auth.uid();
  if not found then raise exception 'not found'; end if;

  select timezone into tz from stash.settings where user_id = g.user_id;
  tz := coalesce(tz, 'Australia/Brisbane');
  today := (now() at time zone tz)::date;

  -- close out anything that ran out without a confirmation
  update stash.periods set status = 'missed'
   where goal_id = g.id and status = 'due' and period_end < today;

  if g.status <> 'active' or today < g.start_date or today > g.target_date then
    return;
  end if;

  if g.frequency = 'daily' then
    p_start := today; p_end := today;
  else
    if extract(dow from today)::int <> g.pay_day then
      return;  -- weekly goal, not its day
    end if;
    p_start := today; p_end := today + 6;
    if p_end > g.target_date then p_end := g.target_date; end if;
  end if;

  -- generated once, uniform, independent of every other payment
  amt := g.min_cents + floor(random() * (g.max_cents - g.min_cents + 1))::bigint;

  insert into stash.periods (goal_id, user_id, period_start, period_end, amount_cents)
  values (g.id, g.user_id, p_start, p_end, amt)
  on conflict (goal_id, period_start) do nothing;
end;
$$;

-- What the home page is allowed to see: today's due payments and, for goals not
-- due today, when they are next due. No totals, no history amounts.
create or replace function stash.home_state()
returns table (
  goal_id uuid, name text, icon text, frequency text,
  amount_cents bigint, due_today boolean, period_id uuid, period_status text,
  next_due date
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
         end
    from stash.goals g
    left join stash.periods p on p.goal_id = g.id and p.period_start = today
   where g.user_id = auth.uid() and g.status = 'active' and today between g.start_date and g.target_date
   order by g.created_at;
end;
$$;

-- Confirming is idempotent: only a period still marked due can be transferred.
create or replace function stash.confirm_periods(p_period_ids uuid[])
returns integer language plpgsql security definer set search_path = stash, public as $$
declare n int;
begin
  update stash.periods p set status = 'transferred', confirmed_at = now()
   where p.id = any(p_period_ids) and p.user_id = auth.uid() and p.status = 'due';
  get diagnostics n = row_count;
  return n;
end;
$$;

-- The undo window: put a just-confirmed payment back to due.
create or replace function stash.undo_confirm(p_period_ids uuid[])
returns integer language plpgsql security definer set search_path = stash, public as $$
declare n int;
begin
  update stash.periods p set status = 'due', confirmed_at = null
   where p.id = any(p_period_ids) and p.user_id = auth.uid()
     and p.status = 'transferred' and p.confirmed_at > now() - interval '10 minutes';
  get diagnostics n = row_count;
  return n;
end;
$$;

-- The only path to an accumulated total, and only once the reveal date has come.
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
         coalesce(sum(p.amount_cents) filter (where p.status = 'transferred'), 0)::bigint,
         (coalesce(sum(p.amount_cents) filter (where p.status = 'transferred'), 0) - g.target_cents)::bigint,
         count(p.id) filter (where p.status = 'transferred')::int,
         count(p.id) filter (where p.status = 'missed')::int,
         (g.target_date - g.start_date + 1)::int,
         g.reveal_date
    from stash.periods p
   where p.goal_id = g.id;
end;
$$;

revoke all on function stash.ensure_periods(uuid) from public;
revoke all on function stash.reveal(uuid) from public;
grant execute on function stash.ensure_periods(uuid) to authenticated;
grant execute on function stash.home_state() to authenticated;
grant execute on function stash.confirm_periods(uuid[]) to authenticated;
grant execute on function stash.undo_confirm(uuid[]) to authenticated;
grant execute on function stash.reveal(uuid) to authenticated;
grant execute on function stash.today_for(uuid) to authenticated;
grant execute on function stash.scheduled_payments(date, date, text, smallint) to authenticated;
