-- Security hardening after review.
-- Postgres grants EXECUTE on new functions to PUBLIC by default, which means a
-- signed-out visitor could call them. Every stash function is SECURITY DEFINER,
-- so each one needs its own grant decision - table RLS does not cover them.

revoke all on schema stash from anon;
revoke all on all tables in schema stash from anon;
revoke all on all functions in schema stash from anon;

-- functions the app calls while signed in
revoke all on function stash.home_state() from public;
revoke all on function stash.confirm_periods(uuid[]) from public;
revoke all on function stash.undo_confirm(uuid[]) from public;
revoke all on function stash.ensure_periods(uuid) from public;
revoke all on function stash.reveal(uuid) from public;
revoke all on function stash.scheduled_payments(date, date, text, int) from public;
revoke all on function stash.today_for(uuid) from public;

grant execute on function stash.home_state() to authenticated;
grant execute on function stash.confirm_periods(uuid[]) to authenticated;
grant execute on function stash.undo_confirm(uuid[]) to authenticated;
grant execute on function stash.ensure_periods(uuid) to authenticated;
grant execute on function stash.reveal(uuid) to authenticated;
grant execute on function stash.scheduled_payments(date, date, text, int) to authenticated;

-- today_for is internal: home_state and reveal call it as the owner, so no
-- caller needs it, and it names a user id, so it stays closed.
revoke all on function stash.today_for(uuid) from authenticated;

-- settings rows are created by the app, never deleted from it
revoke delete on stash.settings from authenticated;
