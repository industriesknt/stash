## v0.4.0.2 - the calculator card's title is smaller

- The "How much could I save?" title on that card drops from 16px to 14px, and its line underneath to 11.5px, so the row reads as a quiet link rather than a heading. Same height, same tap target.

## v0.4.0.1 - the calculator card is a slim row

- The "How much could I save?" card on Goals was carrying too much height for a single link. Its padding is tighter, its second line is shorter and sits closer to the title, and the arrow stays on the right. It is about a third shorter and still a full-width tap target.

## v0.4.0.0 - open-ended goals

- A goal does not have to have a number and a date any more. The goal editor asks first: "A target and a date" or "Open-ended". An open goal keeps its rhythm and its minimum and maximum, and nothing else.
- An open goal has nothing to aim at, so its payments are a plain random amount inside his range. The aiming that a target goal uses does not apply, and no "this cannot reach it" warning appears, because there is nothing to reach.
- The goal list shows an open goal as "Open" with no target or finish date, and offers "See your total" on it at any time. A target goal still waits for its reveal date.
- The reveal on an open goal shows what he has put away so far, how many payments he confirmed and how many he missed, and how many days it has been running. There is no target row and no over/under line. "Close this goal" archives it from there.
- On Goals, the New goal button sits above the "How much could I save?" card now, so the two things he can do are in the order he asked for.
- The database holds the two kinds apart rather than treating an open goal as a target of zero: a check constraint requires a target goal to have its amount, finish date and reveal date, and requires an open goal to have none of them.

## v0.3.0.1 - the goal dates read day first too

- The Start and Finish boxes in the goal editor were the phone's own date pickers, so they could show 06/29/2027 - month first - the same problem the proof date had. Both are dd/mm/yyyy text now, converted to the stored date on the way in, and the editor says so plainly if a date cannot be read.

## v0.3.0.0 - goals that actually get there, and a warning when they can't

- Payments are aimed now. Each one is drawn around what is still needed divided by the payments left, staying random inside his own minimum and maximum. Early payments sit near the average, and as payments land the aim moves to pull the total back to the target, so an achievable goal finishes on target instead of drifting by luck.
- The blind rule is untouched: the aiming reads the running total inside the database and never shows it.
- A goal that cannot reach its target says so on Home, in plain words: "At $40.00 max a week this reaches $1,040.00 by Fri, 25 Jun - not $3,750.00."
- The goal editor checks as he types, on a new goal or when he changes an existing one: the same warning, plus a line when even the minimum would overshoot the target.
- Nothing is blocked - it is his goal - but he can no longer set one up that quietly cannot work.

## v0.2.1.1 - the slider is stash's colour

- The calculator's slider was the browser's default blue. It now uses the app's own accent, so it does not look borrowed.

## v0.2.1.0 - how much could I save

- Goals has a new card: "How much could I save?" One screen. Type what is left over each week, slide how much of it goes to stash, pick 3 months / 6 months / a year, and the number moves as you slide.
- It shows the middle of the range honestly and the low and high it could land between, with a line saying why: each payment is a random amount, so the total spreads, and the longer you go the tighter it gets.
- It is a projection and nothing else: it reads no goal, no payment and no total. His real blind total is not involved.

## v0.2.0.1 - the label caught up

- The version label inside the app had been showing 0.1.9.1 since that build, while the builds after it shipped their changes - the label file was not being bumped, so every later version was published under an old number. It is bumped properly from here and the label now reads 0.2.0.1. Nothing else changed in this build.

## v0.2.0.0 - accounts of your own

- stash. now has its own sign-up: "Create an account" on the sign-in screen, email and password, straight in.
- A forgotten password has a way back: "Forgot password" emails a link, and the link opens a screen to set a new one.
- Signing up for stash. creates a stash account only. It used to be that every account on this backend became a KNT member; that trigger is gone, and the KNT app now creates its members through its own add-member action. His account and any existing members are untouched.
- About says one more thing, because there are other people in the app now: "Your goals are yours. Only you can see them."

## v0.1.9.8 - the words match the one way in

- The proof sheet's line said "Snap the transaction", which described the button that is no longer there. It now says "Upload a screenshot of the transaction from your bank app - the amount and the date are enough."

## v0.1.9.7 - upload only

- "Take a photo" is gone. A proof is a bank screenshot, and that is already in the photo library, so the sheet has one way in: "Upload a photo".

## v0.1.9.6 - upload a photo, not just take one

- The proof sheet now offers both: "Take a photo" opens the camera, "Upload a photo" opens the photo library - which is where a bank screenshot already is. Same read, same confirm, either way.
- The chosen picture stays on the sheet so he can see what he is proving with.

## v0.1.9.5 - say which way the date is wrong

- A proof dated in the future now says so ("That date is in the future.") instead of being called old. Same recency rule, clearer words.

## v0.1.9.4 - a date the reader half-saw

- The reader reads 0 as O and 1 as l often enough that a date came back blank (a proof dated 03/01/2027 was read as 03/O1/2027 and thrown away). Inside a run of digits and slashes those letters are put back before the date is read. A date that is still not a real date stays blank.

## v0.1.9.3 - dates read day first

- The date on a proof is now shown and typed dd/mm/yyyy, always. The phone's own date picker follows the device locale and was rendering 01/12/2026 as 12/01/2026, which reads as the wrong day to anyone in Australia. The field is plain text in his order and converted to the stored date on the way in.
- A date that cannot be read as dd/mm/yyyy is called out rather than guessed.

## v0.1.9.2 - a proof has to be this payment

- The date on the proof now counts, not just the amount. A transfer dated more than a week before today fails the match, so an old screenshot cannot be reused, and a proof with no readable date does not verify either.
- When it does not line up, the sheet says why in plain words ("That transfer is more than a week old.") and sending it anyway marks the payment unverified rather than verified.
- The streak now shows on the Goals screen too, so it is visible without going back to Home.

## v0.1.9.1 - proof needs a picture

- "This is the transfer" stays disabled until a screenshot is picked, so a check cannot be marked verified with nothing behind it. Saying you cannot show it is still there, and that marks the payment unverified.

## v0.1.9.0 - proof, now and then

- Every so often a payment asks for proof instead of just a tap. The dice are rolled in the database when he confirms, so the app cannot see the odds, predict a check or skip one.
- The proof is a screenshot of the transaction in his bank app's history. The amount and date are read on the phone, and he sees both before they count - a blank field beats a guessed figure, same rule as the receipt reader.
- Matching amount means verified. Saying he cannot show it, or sending a figure that is not the payment, marks it unverified.
- A payment waiting on proof cannot be confirmed again, and it cannot be undone, so the check cannot be cleared by starting over.
- Home shows the streak: consecutive payments made, counting back from the newest finished one. A payment still due today is not a break; a missed or unverified one is.
- Proof photos go to his own folder in a private bucket; nobody else can list or read them.

## v0.1.8.2 - the name never clips

- Goal names now wrap to a second line instead of being cut off ("Annual savi..."). The row got 8px of padding back too. Long names stay readable next to the tappable amount.

## v0.1.8.1 - the name stays readable

- The tappable amount was squeezing the goal name ("Annual sa..."). It is a smaller chip now and the tick beside it is an indicator again rather than a second button, so the name has its room back. Tapping the row still selects the payment, tapping the amount still opens the raise sheet.
## v0.1.8.0 - put more on a payment

- The amount on a due payment is now tappable. Tap it and a sheet opens with today's payment and room to add more: +$5, +$10, +$20, or type any figure. Confirm and the higher amount is what goes through.
- The random amount is the floor. Extra goes on top, never instead - the app says so plainly if the figure is lower than the payment.
- The drawn amount stays on the record and what he actually transferred is stored beside it, so the reveal total is what he paid rather than what was suggested. Undo clears both, so an undone payment cannot be counted twice.
- Everything else about payments is unchanged: the same slide to confirm for the standard amount, the same undo window, and a frequency, payment day or date change still redraws the waiting payment once, as before.
- About copy: his edit applied. It now says only what stash. does, without the line about what it is not. The disclosure card further down the page is untouched.
## v0.1.7.2 - About says what it does, not what it does not

- His edit: the About no longer lists what stash. is not. The "no budgets, no charts, no advice, not a bank" line is gone, so it reads only as what it does. The disclosure card further down the page is untouched.
- Nothing else changed.
## v0.1.7.1 - About, without saying it twice

- The About card was repeating the disclosure card underneath it word for word. Its middle line now just says it is not a bank and that he makes every transfer himself; the full disclosure stays where it was.
- Nothing else changed.
## v0.1.7.0 - an About that says what this is

- Settings has an About at the top of the page: what stash. is for, in four short lines. Blind savings: a goal, a rhythm you set, a random amount moved out of sight, and the total revealed on the date you chose.
- It says plainly what it is not: no budgets, no charts, no advice, it does not hold or move your money, and the total is the sum of what you confirmed rather than a bank balance.
- Nothing else changed.
## v0.1.6.0 - changing the schedule redraws the current payment

- Changing a goal's frequency, payment day, start date or finish date now redraws the payment waiting on Home, once, at the moment of the change. Previously the card kept the amount that had been drawn for the old schedule and simply relabelled it, so a weekly goal could show the amount drawn as a daily one.
- What counts as structural: frequency, payment day, start date, finish date. Changing only the minimum or maximum amount keeps the old behaviour and applies from the next payment, because that is a range tweak and the brief protects the current amount from it.
- Confirmed and missed payments are history and are never touched. Only an unconfirmed payment is redrawn, and it was never money.
- Enforced in the database, not the interface: a trigger on the goal row drops the open payment on a structural change, so the next read draws one that matches the new schedule. The app cannot forget to do it.
## v0.1.5.0 - onboarding

- Three short steps before the app is used: set a goal, transfer a random amount, discover the total on the reveal date. Then the disclosures the brief asks for - stash. does not hold or move money, every transfer is one he makes and confirms himself, totals are what he confirmed rather than a bank balance, and random amounts make the target an expected outcome.
- It ends by sending him straight to create the first goal, and it can be skipped.
- The flag lives in his settings row, so it appears once.

## v0.1.4.0 - pause and resume, settings that matter

- A goal can be paused and resumed from its edit screen. Pausing stops new amounts being generated and leaves every confirmed payment exactly where it is; resuming starts again from the next payment period, never regenerating the current one.
- Settings now has the reminder time, the currency, the time zone, and a way to delete all data (two confirmations, and it is the goals that go, which takes their payments with them).
- Settings says plainly that reminders only appear while the app is open, because phone notifications would need a push service.

## v0.1.3.1 - reveal polish

- A long goal name was colliding with the Back link on the reveal screen. The name now shortens with an ellipsis instead of running into it.
- The disclosure line under the total read "in stash. - not a bank balance". Fixed to read as one sentence.
- Nothing else changed.

## v0.1.3.0 - the reveal

- When a goal reaches its reveal date, the Goals list offers "Reveal your total". The screen shows the goal, the target, what was actually confirmed, the difference, payments completed and missed, and the length of the goal.
- The total fades up rather than appearing, and the phone gives one short tap when it lands.
- Under target is written neutrally: random amounts do not always land on the number, and the money is real either way. It never calls a goal a failure.
- The total is labelled as the sum of transfers he confirmed, not a bank balance and not verified against his account.
- From there he can archive the goal, or start another one with the same settings.
- The reveal is refused by the database before the reveal date, not just hidden by the screen.

## v0.1.2.0 - Activity

- Activity lists every payment in order: the date, the goal, daily or weekly, and whether it was transferred, missed or is still pending. Subtle green ticks for transferred, muted markers for missed.
- No amounts anywhere in it, by design and by permission: the app asks only for the date, goal and status columns, and the database would refuse the amount column even if it asked.
- Current and longest streaks, counted only over payments that were actually scheduled, so a paused goal or a day before the start never breaks a streak.
- Nothing else changed.

## security pass - shared project isolation

- Every stash function is SECURITY DEFINER, and Postgres grants EXECUTE to PUBLIC by default. That meant a signed-out visitor could call them (they would only ever act on an empty session, but it is still the wrong shape). All grants are now explicit: signed-out has no usage on the schema and no execute on any function; `today_for`, which takes a user id, is callable by nobody but the functions that use it.
- Verified against the live REST endpoint with real tokens, not just in SQL: a second synthetic account cannot read, write, confirm, undo or reveal anything of the first account's; a signed-out request is refused at the schema; the owner cannot read payment amounts directly even for their own rows.
- `supabase/security_test.py` is the test that produced the evidence, so it can be re-run after any change.

## v0.1.1.1 - dates in his own time zone

- A new goal was defaulting to yesterday's date for anyone opening it between midnight and 10am, because the date was being taken from UTC. Dates are now the local ones.
- Nothing else changed.

## v0.1.1.0 - creating and editing goals

- Goals can be created, edited and deleted. Name, icon, target, start and finish dates, daily or weekly with a payment day, and a minimum and maximum random amount.
- Quick durations (30, 90, 180, 365 days) and the six starting suggestions from the brief.
- The payment count is worked out on the goal's real schedule - 365 daily payments for a year, 53 Fridays in 2027 - not by assuming 52 weeks.
- The expected average and a recommended random range are shown as the goal is set up, and the range can be applied with one tap. The screen says plainly that the target is an expected outcome, not a guarantee.
- Editing a goal never touches payments already confirmed, and never regenerates the current period's amount: the amount for a period is written once and the unique constraint refuses a second one.
- Pause, resume and the reveal experience come next.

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
