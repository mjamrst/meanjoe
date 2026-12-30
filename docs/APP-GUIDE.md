# Mean Joe: How the App Is Put Together

_Last updated: 2026-12-29 (holiday graphics)_

A plain-English map of the app, for knowing where things live and where to point Claude.

---

## 1. The big picture

Mean Joe has six pieces:

- **The app itself** is the screens and logic. It's built with **Next.js**, a popular toolkit for building websites.
- **GitHub** (github.com/mjamrst/meanjoe) keeps the code and a history of every change, like Google Docs version history. It's connected to Vercel, so every change saved to GitHub goes live automatically.
- **Vercel** runs the app on the internet at meanjoe.vercel.app.
- **Supabase** does three jobs:
  - **The database**, where every log lives. Think of it as a set of spreadsheets, one per kind of thing: days, workouts, meals, water and so on.
  - **Photo storage**, a private bucket of photos (`meanjoe-photos`).
  - **Login**, which handles email, password and password resets.
- **Anthropic** (platform.claude.com) makes the calorie estimates, using the AI model Claude Opus 5.5. It's only contacted when someone taps Estimate calories.

When you open the app on your phone, Vercel sends you the screens, and the screens talk directly to Supabase to read and save your data. Supabase checks who you are on every request, so each person only ever sees their own data.

The one exception is calorie estimates. Those go through a small piece of the app that runs on Vercel, because it holds the Anthropic key, which must never reach a phone. It sends only that meal or snack's photo and notes. It can't send progress photos: it looks up the photo itself and refuses anything not saved from a meal or snack slot.

**Shared project:** this Supabase project is also used by your two other apps, **Margins** and **Big Board** (your budgeting app). Mean Joe keeps all its data in its own section, called the `meanjoe` schema (a schema is like a separate folder inside the database). Margins has its own section too, called `margins`. Big Board's tables are in the general `public` section, and their names start with `bb_`. Login, however, is shared by all three apps.

---

## 2. How the folders are organized

| Folder or file | What it's for |
|---|---|
| `src/app/` | One folder per screen. The folder name is the web address (for example `week/` is meanjoe.vercel.app/week). These files are mostly thin wrappers that point to the real screen in `src/components/`. |
| `src/app/(auth)/` | The login, sign-up and forgot-password screens. A folder name in parentheses doesn't appear in the web address. |
| `src/app/(app)/join/` | The "Show your ticket" invite-code screen. |
| `src/app/(app)/onboarding/` | First-time setup: start date and diet plan. |
| `src/components/` | The building blocks of each screen. ("Component" just means a reusable piece of a screen.) |
| `src/components/day/` | The Today screen: one file per category card (workouts, diet, water, reading, photo), plus the missed-day prompt. Inside the Diet card: `diet-summary.tsx` (calories, protein, targets), `snacks.tsx`, and `nutrition-panel.tsx` (estimate, edit, favorites). The weigh-in box lives in `photo-card.tsx`. |
| `src/components/routines/` | The Routines screen (opened from Playbook): the list, the routine editor, the exercise progress chart, and `routine-checklist.tsx`, the set boxes you tap while logging. |
| `src/components/workout/` | Workout Mode, the full-screen guided timer: `workout-setup.tsx` (start screen), `workout-runner.tsx` (the timer itself), `workout-summary.tsx` (the finish) and `workout-host.tsx` (keeps it open and offers Resume). |
| `src/components/progress/` | The Week, Month and Season views. `nutrition-week.tsx` is the 7-day averages and weight trend on Week. |
| `src/components/photos/`, `passages/` | Film room and Passages. `photos/compare-viewer.tsx` is the full-screen before-and-after view. |
| `src/components/settings-screen.tsx` | Playbook (settings). |
| `src/components/photo-viewer.tsx` | The full-screen photo viewer that opens when you tap a meal or progress photo (also used in Film room). |
| `src/components/celebration.tsx` | The full-screen "Day won" and milestone celebrations. |
| `src/components/ui.tsx` | Shared buttons, inputs, cards and icons. |
| `src/lib/` | The brains, with no screens. Rules, badges, dates, stats and saving data. |
| `src/lib/rules.ts` | **What counts as "complete"** for each category. |
| `src/lib/badges.ts` | Badges, milestones and streak trophies. |
| `src/lib/nutrition.ts` | Calorie math: daily totals, calories left, 7-day averages, weight trend. Kept apart from the rules and badges on purpose. |
| `src/app/api/estimate/`, `src/lib/estimate-server.ts` | The estimate service that runs on Vercel, including which AI model is used and its instructions. |
| `src/lib/routines.ts` | Routine logic: building the checklist, saving a copy of what you did, and exercise history. Kept apart from the rules and badges on purpose. |
| `src/lib/workout-mode.ts` | Workout Mode's timing rules: step order, rests, holds, pausing and defaults. `workout-audio.ts` has the tones, `keep-awake.ts` keeps the screen on, `workout-store.ts` saves your place. |
| `src/lib/outbox.ts` | The save queue that holds logs made offline until they're sent. |
| `src/app/globals.css` | Colors, theme and animations. |
| `src/proxy.ts` | The doorman: sends signed-out visitors to the login screen. |
| `supabase/migrations/` | The database blueprint. A "migration" is a recorded, step-by-step change to the database's structure. |
| `supabase/seeds/` | One-off data loaders that never run on their own. `kettlebell_routines.sql` loads the four kettlebell routines into one account and `kettlebell_timing.sql` adds their timer settings; whoever runs them fills in the email at that moment. |
| `public/sw.js` | The service worker, a helper that lets the app open offline. |
| `scripts/` | One-off tools: the privacy test (`rls-test`) and the app-icon maker. |
| `*.test.ts` files | Automatic checks that the rules, badges and stats still work. |
| Everything else at the top level | Setup and configuration. You won't need to touch it. |

---

## 3. "If I want to change X, look here"

| Change | Where |
|---|---|
| Wording, labels, button text | In the file for that screen or card (see section 2). Just name the screen and quote the text. Celebration lines like "Ball game." are in `celebration.tsx`. |
| Colors, fonts, overall look | `src/app/globals.css` for colors (light and dark). Fonts are set in `src/app/layout.tsx`. |
| Daily rules (45-minute workouts, 3 hours apart, 128 oz water, 10 pages, diet checked off or 3 meals logged (a breakfast fast counts as breakfast), plus no alcohol, front and side photo) | `src/lib/rules.ts`. Some of the on-screen wording repeats the numbers, in `workouts-card.tsx` and `rules.ts`. |
| Workout types (Walk, Run, Bike, Weights, Hybrid) | The list is in `src/lib/types.ts` and the labels in `workouts-card.tsx`, but the database also has its own list of allowed types. Adding or renaming a type needs a database change too, so ask Claude for the whole thing. Kettlebell routines are a switch inside Weights. |
| Your workout routines | In the app: **Playbook → Workout routines**. Add, edit, reorder, duplicate, archive or delete them there; no code needed. See section 8. |
| How routines look or work | `src/components/routines/` for the screens, `src/lib/routines.ts` for the logic. |
| Rest times, holds and groups in Workout Mode | In the app: open a routine and tap **Timer** under an exercise. The defaults for blank settings are at the top of `src/lib/workout-mode.ts`. See section 9. |
| Workout Mode's sounds and flash colors | Tones in `src/lib/workout-audio.ts`, flash words and colors in `workout-runner.tsx`. |
| Default routine ("Original circuit") and water containers for new people | These are set inside the database when someone joins, in the setup function in `supabase/migrations/`. Changing them only affects new people. Existing users edit their own in Playbook. |
| Badges, milestones, streak trophies | `src/lib/badges.ts` |
| Celebration animations | `celebration.tsx` for the content, `globals.css` for the motion, `components/day/category-card.tsx` for the glow when a card is finished |
| Daily view (Today or a past day) | `src/components/day/` |
| Week, Month, Season views | `src/components/progress/`. The stats math is in `src/lib/stats.ts`. |
| Holiday graphics on the Month and Season squares | 19 holidays through the year, each with its own small drawing (full list in section 10). Which days count is in `src/lib/holidays.ts`; the drawings are in `src/components/progress/holiday-mark.tsx`. |
| Login, sign-up, password reset | `src/app/(auth)/` and `src/app/auth/` |
| Invite codes | Codes live in the database, stored scrambled so they can't be read back. There's no screen for making codes. Ask Claude to create one. |
| What data gets saved and its structure | `supabase/migrations/` (the structure) and `src/lib/types.ts` (the app's description of it). Saving happens in `src/lib/day-actions.ts`. |
| Weigh-in (daily weight) | Entered on the Progress photo card (`photo-card.tsx`) and saved on each day as `weight_lb` (pounds). It's optional and doesn't affect whether a day is won. The Week and Month screens show the latest weigh-in in that week or month (`lastWeight` in `src/lib/stats.ts`). |
| Calorie and protein targets | Each person sets their own in Playbook → Food targets. New people are asked the first time they open the Diet card. |
| Diet card: Quick and Detailed | The switch at the top of the Diet card (`diet-card.tsx`). **Quick** is one checkmark, "Stuck to the plan today", plus no alcohol. **Detailed** is the full meal, calorie and snack logging. Either way completes Diet, as long as no alcohol is checked. The checkmark is saved on each day as `diet_followed`. Which view you see is remembered on each phone separately, and starts on Quick. |
| Breakfast fasting | The "Fasted through breakfast" check on the Diet card, in both views (`diet-card.tsx`). It counts as breakfast, so in Detailed you only need lunch and dinner. In Quick it moves Diet partway, and "Stuck to the plan today" still finishes it. The check disappears once you log a breakfast. Saved on each day as `breakfast_fasted`. |
| Snacks | `snacks.tsx`. Optional, any number a day. They count toward calories but never toward a complete day, streaks or badges. |
| AI model or its instructions | `src/lib/estimate-server.ts` (`MODEL` and `SYSTEM`). A different model changes the cost per estimate. |
| The limit of 15 estimates a day | Lives in the database (`claim_estimate`), so nobody can get around it. Changing it needs a database change, plus the number in `nutrition.ts`. |
| Active calories | Typed on the Diet card from Apple Health. Shown for reference and never added to the calorie budget. |
| Tapping a photo | Empty photo slot: tap to add. Filled slot: tap to open full screen (double-tap to zoom in and out; works on iPhone); the small camera button replaces it. See `photo-picker.tsx` and `photo-viewer.tsx`. |
| Comparing progress photos | In Film room, **Compare** on a Timeline day opens that day full screen next to your earliest photo day (your earliest day opens next to your newest). To pick any two days, use the Compare tab, then **View full comparison**. The earlier day is always Before. Double-tap zooms both photos together. **Save image** makes one picture on the phone and never uploads it. Screen: `compare-viewer.tsx`. Saved picture: `compare-image.ts`. Which days get paired and the "42 days · −8.4 lb" line: `compare.ts`. |
| Bottom navigation bar | `src/components/app-shell.tsx` |
| App icon and home-screen name | `scripts/make-icons.mjs` and `src/app/manifest.ts` |

---

## 4. "If something breaks, look here"

| Symptom | Likely cause | Check first |
|---|---|---|
| Can't log in | Wrong password, or the login settings changed | **App:** try "Forgot password". **Supabase** → Authentication → Users: does the account exist? Authentication → Sign In / Providers: is email login still on? |
| Stuck on the invite-code screen | The account exists but never redeemed a code, or the code ran out of uses | **Supabase** → Table Editor → `meanjoe` schema → `members` and `invite_codes`. Or ask Claude. |
| Data not saving | Offline, or the server rejected a save | **App:** look for a banner at the top saying something didn't save, which has Retry. **Supabase** → Logs → API (look for errors) |
| Photos not uploading or not showing | Bad connection, a file over 10 MB, or a storage permission problem | **App:** retry on wifi. **Supabase** → Storage → `meanjoe-photos`: is there a folder for that user with files in it? |
| Calorie estimates not working | The key is missing or wrong, Anthropic credits ran out or hit the spend limit, or the person used all 15 for the day | **App:** read the message under the meal. "Aren't set up yet" means the key is missing. **Vercel** → Settings → Environment Variables: is `ANTHROPIC_API_KEY` there? (After adding it, redeploy.) **platform.claude.com** → Billing: any credits left? **Vercel** → Logs: search "estimate". |
| Wrong day or date showing | The phone's clock or timezone is off ("today" follows the phone) | **The phone's** Settings → Date & Time. Then check the challenge start date in Playbook. |
| Badge or completion not triggering | A rule isn't actually met (for example, workouts less than 3 hours apart, or no alcohol not checked) | **App:** the card lists what's still missing. If it looks wrong, give Claude the day and point at `rules.ts` or `badges.ts`. |
| Site didn't update after a change | It wasn't pushed to GitHub, the build failed, or the phone is showing a saved copy | **Vercel** → meanjoe → Deployments: is the newest one "Ready" with the right time? On the phone, pull to refresh or reopen the app. |
| Site is down | A Vercel or Supabase outage, or a broken deploy | **Vercel** → Deployments: is the latest marked "Error"? **Supabase** → project home: is the project paused or unhealthy? Also check status.vercel.com and status.supabase.com. |

---

## 5. How a change gets from my laptop to my phone

1. You ask Claude for a change. Claude edits the files on your laptop.
2. Claude runs the checks (tests, type check and a practice build) to catch mistakes before they go live.
3. Claude **commits** (saves a labeled snapshot) and **pushes** it to GitHub's `main` branch. (A branch is a separate line of work; `main` is the official one.)
4. Vercel notices the push on its own, builds the app (about 20 seconds), and meanjoe.vercel.app switches over. Nothing else is needed. If the build fails, the live site stays on the previous version.

**To confirm a change went live:**
- In **Vercel** → meanjoe → Deployments, the top entry should say "Ready", "Production" and a recent time.
- On your phone, reopen the app or refresh. While you're online it always fetches the newest screens.

---

## 6. Things to be careful with

Ask Claude before doing any of these:

- **Anything in Supabase you didn't create for Mean Joe.** The project is shared with Margins and Big Board. Never delete or edit tables, buckets or functions outside the `meanjoe` schema and the `meanjoe-photos` bucket.
- **Supabase login settings** (Authentication → URL configuration, email settings, providers). These are shared with Margins and Big Board, so a change can lock people out of *all three* apps.
- **Deleting a user** in Supabase Authentication. It permanently erases all their Mean Joe logs and photos, and removes them and their data from Margins and Big Board too.
- **The photo bucket's "Public" switch.** It must stay off. Turning it on would make anyone's progress photos viewable by link.
- **Row Level Security (RLS)** settings on `meanjoe` tables. RLS is the rule that each person sees only their own rows. Turning it off exposes everyone's data.
- **Editing rows by hand** in the Table Editor. It's easy to break the links between a day and its workouts or meals.
- **Keys and environment variables** in Vercel → Settings → Environment Variables (environment variables are the app's private settings). The Supabase secret key must never go into Vercel or GitHub. `ANTHROPIC_API_KEY` does belong in Vercel, but never in GitHub, and never with `NEXT_PUBLIC_` in front of its name, which would expose it to everyone.
- **Clearing Safari or website data on a phone** while it's offline with logs that haven't synced yet. Those queued logs would be lost.

---

## 7. Useful phrases for working with Claude

- "Change the water goal from 128 oz to 100 oz."
- "On the Workouts card, change the text 'Started 3+ hours apart' to 'Three hours between sessions'."
- "Make the gold color a little darker in light mode."
- "Add a new badge called 'Iron Man' for days with 120+ workout minutes."
- "Add a milestone at Day 40."
- "Create a new single-use invite code for a coworker."
- "My Day 12 shows reading as incomplete but I logged 15 pages. Find out why."
- "Photos aren't showing in Film room on my phone. Check Supabase and the app."
- "The site didn't update after the last change. Check the Vercel deploy."
- "Add a 32 oz bottle to the default water containers for new users."

---

## 8. Workout routines

**Where they live.** Playbook → Workout routines. In the database they're in the `routines` table of the `meanjoe` schema, one row per routine.

**What a routine holds.** A name, an optional note, rest time, an optional usual day, and an ordered list of exercises. Each exercise has sets, a target ("6–8 per side"), a weight ("two 35s") and an optional cue. A routine is either **straight sets** (finish one exercise, then the next) or a **circuit** (every exercise once per round).

**Logging one.** Today → Workouts → Log workout → Weights. If a routine's usual day matches, it opens by itself; otherwise turn on "Kettlebell routine" and pick one. Tap a box for each set. The weight starts at what you used last time. A half-finished checklist is kept on that phone until you log it, even if the app closes.

**Past logs never change.** Logging saves a separate copy of what you did (`routine_log` on the workout). Editing, archiving or deleting a routine can't touch it. Workouts logged before routines existed keep their original format (`kb_snapshot`) and still open.

**Progress.** Routines → Progress shows weight and reps over time for one exercise. It matches exercises by name, so "Single-arm row" in two routines shares one chart, and renaming an exercise starts a new one.

**Privacy.** Every routine belongs to the person who made it. The database itself refuses to show or change anyone else's (Row Level Security), so it doesn't depend on the screens. There's no sharing feature.

**Rules.** Routines don't affect what counts as a workout or a day. That's still start time, minutes and outdoors.

---

## 9. Workout Mode (the guided timer)

**Starting it.** Today → Workouts → Log workout → Weights → pick a routine → **Start workout**. It's only offered on today, since it times what you're doing now. The checklist is still there underneath for ticking boxes by hand.

**What it does.** It shows one thing at a time and runs every rest, hold and minute for you. You can pause, go back a step, skip, or end early. **Leave** pauses it and takes you back to the app.

**Timer settings, per exercise** (Playbook → Workout routines → open one → **Timer**):

- **Rest after each set.** Blank means 60 seconds, or none between moves in a circuit.
- **Timed hold**, with a minimum and maximum. Blank is worked out from the target, so "30–45 seconds" is already a timed hold.
- **Per side** runs the hold twice, with 5 seconds to switch. The shorter side is what gets logged.
- **Every minute on the minute** starts one set at the top of each minute. The number of sets is the number of minutes.
- **Group** (A to D). Exercises with the same letter are done back to back as rounds, and the rest comes after the round.
- **Rest between rounds**, for circuits, is on the routine itself. Blank means 80 seconds.

**Finishing.** The summary fills in your real workout time, and you can change the minutes before logging. **Under 45 minutes doesn't count toward the day**, so add your ride's minutes if you're counting them together. It saves the same kind of copy the checklist does. The confetti is just for fun and isn't connected to badges.

**If the phone locks, reloads or closes the app.** The timer goes by the real clock, so it's still right when you come back. Reopen the app and tap **Resume workout**. If you were gone more than two minutes after a reload, that time counts as a pause. The workout is kept only on that phone until you log it.

**Sound on iPhone.** By default the tones follow the silent switch, so **on silent you won't hear them**, but your music should keep playing. "Play even on silent" on the start screen gets past the switch, but may pause music from other apps. Every sound also flashes the whole screen. iPhones don't allow vibration from web apps.

**Keeping the screen on.** This works in Safari, and from the Home Screen icon on iOS 18.4 or newer. If the phone refuses (Low Power Mode can cause that), a backup is used and a note appears at the top of the timer.

**Privacy.** Timer settings are part of the routine, so the same rule applies: only you can see or change them.

---

## 10. Holiday graphics

A small drawing appears in the top left corner of a holiday's square on Month and Season. It only shows on days inside a challenge, so each challenge shows just the holidays it covers. They're decoration and don't affect wins, streaks or badges. The app works out the dates itself every year, including the ones that move.

| Holiday | When | Graphic |
|---|---|---|
| New Year's Day | Jan 1 | Firework |
| MLK Day | 3rd Monday of January | Dove with an olive branch |
| Valentine's Day | Feb 14 | Heart |
| Presidents' Day | 3rd Monday of February | Lincoln's top hat |
| St. Patrick's Day | Mar 17 | Shamrock |
| Easter | Moves each year | Painted egg |
| Mother's Day | 2nd Sunday of May | Tulip |
| Memorial Day | Last Monday of May | Red poppy |
| Juneteenth | Jun 19 | Star from the Juneteenth flag |
| Father's Day | 3rd Sunday of June | Necktie |
| Independence Day | Jul 4 | American flag |
| Labor Day | 1st Monday of September | Hard hat |
| Columbus Day / Indigenous Peoples' Day | 2nd Monday of October | Fall leaf |
| Halloween | Oct 31 | Jack-o'-lantern |
| Veterans Day | Nov 11 | Service medal |
| Thanksgiving | 4th Thursday of November | Turkey |
| Christmas Eve | Dec 24 | Santa hat |
| Christmas | Dec 25 | Decorated tree |
| New Year's Eve | Dec 31 | Clock striking midnight |

If Juneteenth and Father's Day land on the same day (next in 2033), Juneteenth's graphic shows.

---

## Worth knowing

- **Every push to `main` goes live.** That includes edits made directly on github.com, so treat `main` as the live site. Changes pushed to any other branch get a private preview link instead of going live. Previews still use the real database, so anything you log there is real data.
- **Rule numbers and wording are separate.** The rule numbers in `rules.ts` and some of the on-screen wording ("Read 10 pages", "Two 45-minute workouts") are written separately. Changing a rule means updating both, so ask Claude for the whole change, not one number.
- **The old single-routine table (`kb_routines`) is still in the database** as a backup. The app no longer uses it.
- **A pair of bells is charted as the total.** "Two 35s" shows as 70 lb. For a range like "20–25 lb", the chart uses the higher number.
- **Default routine and containers only apply to new members.** Changing them won't touch existing accounts.
- **Calorie numbers are estimates.** They're a guide, not a measurement. Portion size and hidden oil are the usual misses.
- **Failed estimates count toward the 15.** The limit resets at midnight in the challenge's saved home zone. Re-logging a favorite never counts.
- **Favorites save the text and numbers, not the photo.** Re-logging one as a meal fills in its notes, so that meal counts as logged.
- **Quick days have no calorie numbers.** Days checked off in Quick view show as blank in the 7-day averages, and the "all three meal photos" badge only comes from Detailed days. A day you fast through breakfast can't earn that badge, since there's no breakfast photo.
- **7-day averages skip blank days** and leave out today, since it isn't over. The weight trend does include today's weigh-in.
- **Making invite codes needs Claude.** There's no admin screen for creating them or seeing how many uses are left.
- **Not tested on a real iPhone yet:** Workout Mode's sound, silent switch and screen-stays-on, the camera and photo-library picker, HEIC photos, Add to Home Screen, and the reduced-motion setting.
- **Tested on a real iPhone:** opening a photo full screen and double-tap zoom (checked 2026-12-15), and saving a comparison image from Film room (checked 2026-12-29).
- **Days you haven't opened on a phone aren't available offline** (you'll see a "Rain delay" page). Today always works.
- **A saved timezone that's barely used.** The challenge stores a "home zone", but "today" always follows the phone's current timezone. That's intended. The saved zone is used only to decide when the daily estimate limit resets.
- **Vercel's own settings say "Other"** for the framework, but a file in the code (`vercel.json`) overrides that to Next.js. This is harmless, but don't change the framework setting in the dashboard.
- **The Vercel command-line tool** on this laptop is out of date (64 → 68). It works, but updating it is worthwhile: `npm i -g vercel@latest`.
