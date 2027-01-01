-- Migration 0008: a payment he has made counts toward the streak now.
--
-- The first cut only counted periods whose end date had passed, so a weekly
-- payment made today did not show up in the streak until the week ended. A
-- payment that is no longer waiting is a payment he made: count it, and let the
-- newest one be the thing that breaks the run when it is unverified.

create or replace function stash.streak()
returns integer language sql stable security definer set search_path = stash, public as $$
  with mine as (
    select p.status, p.proof_status,
           row_number() over (order by p.period_end desc, p.generated_at desc) as rn
      from stash.periods p
     where p.user_id = auth.uid()
       and p.period_start <= stash.today_for(auth.uid())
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

revoke all on function stash.streak() from public;
revoke all on function stash.streak() from anon;
grant execute on function stash.streak() to authenticated;
