-- Migration 0006: random spot checks and a streak.
--
-- The problem he raised: a payment he confirms himself can be a lie. The answer
-- is an unpredictable proof request, not a proof on every payment.
--
-- The draw happens inside the database, at the moment he confirms. The app
-- cannot see the odds, cannot see the next draw, and cannot ask the database
-- whether this payment will be checked without the check being created. That is
-- the whole point: if the app could predict it, it could skip it.
--
-- Nothing here changes today's behaviour. The gated confirm is a separate
-- function, and the app only starts calling it when the proof screen ships.

-- what a payment's proof came to: verified, unverified, or never asked
alter table stash.periods add column if not exists proof_status text;

create table if not exists stash.spot_checks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  period_id uuid not null references stash.periods(id) on delete cascade,
  requested_at timestamptz not null default now(),
  status text not null default 'pending',      -- pending | verified | unverified
  proof_path text,
  read_amount_cents bigint,
  read_date date,
  matched boolean,
  resolved_at timestamptz
);

create index if not exists spot_checks_period on stash.spot_checks (period_id);
create unique index if not exists spot_checks_one_per_period on stash.spot_checks (period_id);

alter table stash.spot_checks enable row level security;

drop policy if exists stash_spot_checks_own on stash.spot_checks;
create policy stash_spot_checks_own on stash.spot_checks for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());

grant select, insert, update on stash.spot_checks to authenticated;

-- ---------- the gate ----------
-- Confirms payments the way confirm_periods_raised does, except that any payment
-- can be stopped for proof. Returns one row per payment: needs_proof true means
-- it was NOT confirmed and a pending check now exists for it.
create or replace function stash.confirm_periods_gated(
  p_period_ids uuid[], p_amounts bigint[], p_chance numeric default 0.25
) returns table (period_id uuid, needs_proof boolean)
language plpgsql security definer set search_path = stash, public as $$
declare i int; pid uuid; amt bigint; stopped boolean;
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

    -- only his own, still-due payments, and never below the amount he was given
    if not exists (
      select 1 from stash.periods p
       where p.id = pid and p.user_id = auth.uid()
         and p.status = 'due' and amt >= p.amount_cents
    ) then
      continue;
    end if;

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

-- ---------- answering the check ----------
-- p_verified false is him saying he cannot show it: the payment stands as a
-- payment he made, but it is marked unverified and the streak breaks.
create or replace function stash.resolve_spot_check(
  p_check uuid, p_proof_path text, p_read_amount bigint, p_read_date date, p_matched boolean, p_verified boolean
) returns void language plpgsql security definer set search_path = stash, public as $$
declare c stash.spot_checks;
begin
  select * into c from stash.spot_checks where id = p_check and user_id = auth.uid() for update;
  if not found then raise exception 'not found'; end if;
  if c.status <> 'pending' then raise exception 'already answered'; end if;

  update stash.spot_checks
     set status = case when p_verified then 'verified' else 'unverified' end,
         proof_path = p_proof_path,
         read_amount_cents = p_read_amount,
         read_date = p_read_date,
         matched = p_matched,
         resolved_at = now()
   where id = p_check;

  update stash.periods p
     set status = 'transferred',
         confirmed_at = coalesce(p.confirmed_at, now()),
         confirmed_cents = coalesce(p.confirmed_cents, p.amount_cents),
         proof_status = case when p_verified then 'verified' else 'unverified' end
   where p.id = c.period_id;
end;
$$;

-- ---------- the streak ----------
-- Consecutive payments made, counted back from the most recent one that is no
-- longer waiting. A payment still due today is not a break: it just has not
-- happened yet. A missed payment or an unverified one is the break.
create or replace function stash.streak()
returns integer language sql stable security definer set search_path = stash, public as $$
  with mine as (
    select p.status, p.proof_status,
           row_number() over (order by p.period_end desc, p.generated_at desc) as rn
      from stash.periods p
     where p.user_id = auth.uid()
       and p.period_end <= stash.today_for(auth.uid())
       and p.status <> 'due'
  ), broken as (
    select min(rn) as first_break
      from mine
     where status <> 'transferred' or proof_status = 'unverified'
  )
  select coalesce(
    (select (first_break - 1)::int from broken where first_break is not null),
    (select count(*)::int from mine),
    0
  );
$$;

-- ---------- proof photos ----------
-- Private bucket, one folder per user, same shape as the receipts bucket.
insert into storage.buckets (id, name, public)
values ('stash-proofs', 'stash-proofs', false)
on conflict (id) do nothing;

drop policy if exists stash_proofs_own on storage.objects;
create policy stash_proofs_own on storage.objects for all to authenticated
  using (bucket_id = 'stash-proofs' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'stash-proofs' and (storage.foldername(name))[1] = auth.uid()::text);

revoke all on function stash.confirm_periods_gated(uuid[], bigint[], numeric) from public;
revoke all on function stash.confirm_periods_gated(uuid[], bigint[], numeric) from anon;
grant execute on function stash.confirm_periods_gated(uuid[], bigint[], numeric) to authenticated;
revoke all on function stash.resolve_spot_check(uuid, text, bigint, date, boolean, boolean) from public;
revoke all on function stash.resolve_spot_check(uuid, text, bigint, date, boolean, boolean) from anon;
grant execute on function stash.resolve_spot_check(uuid, text, bigint, date, boolean, boolean) to authenticated;
revoke all on function stash.streak() from public;
revoke all on function stash.streak() from anon;
grant execute on function stash.streak() to authenticated;
