-- A frequency change is structural, not a randomisation tweak.
--
-- The brief protects the current payment from min/max changes (those apply from
-- the next period). But when the schedule itself changes - daily to weekly, a new
-- payment day, new start or finish dates - the open payment no longer belongs to
-- any schedule the goal has. Leaving it there is how the card ended up saying
-- "Weekly payment" while still showing the amount that was drawn as a daily.
--
-- An unconfirmed payment is a suggestion, never history: nothing was confirmed,
-- no money moved. So on a structural change the open (due) payments are dropped
-- and the next read draws one that matches the new schedule. Confirmed and missed
-- payments are history and are never touched.
create or replace function stash.goals_structural_change()
returns trigger
language plpgsql
security definer
set search_path = stash, public
as $$
begin
  if new.frequency is distinct from old.frequency
     or new.pay_day is distinct from old.pay_day
     or new.start_date is distinct from old.start_date
     or new.target_date is distinct from old.target_date then
    delete from stash.periods
     where goal_id = new.id
       and status = 'due';
  end if;
  return new;
end;
$$;

revoke all on function stash.goals_structural_change() from public;
revoke all on function stash.goals_structural_change() from anon, authenticated;

drop trigger if exists goals_structural_change on stash.goals;
create trigger goals_structural_change
  after update on stash.goals
  for each row
  execute function stash.goals_structural_change();
