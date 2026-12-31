## v0.1.0.1 - first look on a phone viewport

- The goal name and its frequency were running together on one line ("HolidayDaily payment"). Each now sits on its own line.
- The slide to confirm needed a drag right to the last pixel of the track before it counted. It now confirms at 90% of the track, which is what the gesture should feel like.
- Nothing else changed.

# stash. build notes

## v0.1.0.0 - foundation

- The app shell: the four tabs from the brief (Home, Goals, Activity, Settings), the exact palette from section 2, safe areas for iPhone and Android, and the version label on Settings.
- Home reads today's payments from the database. Total due today, one card per goal with its frequency and today's amount, tap to select (nothing selected on open, select all and clear), the selected count and combined amount, and the slide to confirm control with the behaviours the brief asks for: tapping the track does nothing, releasing early resets, the amount on the label follows the selection, and a confirmed payment becomes a muted card with a tick and drops out of the total. There is a 10 second undo after confirming.
- The database side is the part that matters. Each goal gets one payment row per period behind a unique constraint, so the random amount is generated once and cannot be rerolled by refreshing, reinstalling or reopening. The amount is generated in Postgres, never by the app.
- Blind saving is enforced in the database: the app is not permitted to read a payment amount column at all. It can see dates and statuses, today's due amounts through a function, and a goal's total only through a reveal call that refuses before the reveal date. A mistake in the interface cannot leak a balance.
- Goals list, Activity and Settings are stubs in this build. Creating and editing goals, the activity history, the reveal experience and onboarding come next.
