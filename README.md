# Tutaira

A UK AI tutor for learners of every age. First release: GCSE Maths, AQA, web first.
Built one step at a time from the product brief. **Done so far: steps 1 to 3: database schema and auth, content database and admin screens, and the text tutor.**

## Stack

Next.js 16 (App Router, TypeScript, Tailwind 4), Supabase (Postgres, auth, row-level security).
In Next.js 16 middleware is called proxy: see `src/proxy.ts`.

## Set up

1. Create a Supabase project in a UK or EU region (London is `eu-west-2`).
2. Apply the migrations in `supabase/migrations/` in order (Supabase CLI: `supabase db push`, or paste them into the SQL editor).
3. In Supabase Auth: set the Site URL and add `<site>/auth/callback` to redirect URLs. Turn on Google and Apple if you want those buttons to work.
4. Copy `.env.example` to `.env.local` and fill it in. The service role key stays on the server.
5. `npm install && npm run dev`.
6. To make someone an admin, insert their user id into `public.admins` from the SQL editor.

### What's needed before real families use it

| Account or key | Used for | Setting |
| --- | --- | --- |
| Supabase project (London) | Database, sign-in | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` |
| Anthropic API key | Tutor and moderation | `ANTHROPIC_API_KEY`; run `npm run eval:tutor` once it's set |
| Google Cloud project with Speech-to-Text and Text-to-Speech | Voice lessons | `GOOGLE_CLOUD_CREDENTIALS` |
| Vercel (Pro, for the every-minute scheduler) in `lhr1` | Hosting the API, admin and website | `CRON_SECRET`, `NEXT_PUBLIC_SITE_URL` |
| Resend, with a verified sending domain | Weekly reports and safeguarding emails | `RESEND_API_KEY`, `EMAIL_FROM`, `SAFEGUARDING_EMAIL` |
| Expo account (EAS) | App builds and push notifications | `EXPO_ACCESS_TOKEN`, plus the EAS project id in `mobile/app.json` |
| Apple Developer Program (£79 a year) and Google Play Console ($25 once) | Publishing the apps and in-app purchases | Create the products listed in step 9 |
| RevenueCat | Subscriptions across both stores | `REVENUECAT_SECRET_KEY`, `REVENUECAT_WEBHOOK_AUTH`, and in the app `EXPO_PUBLIC_REVENUECAT_IOS_KEY`, `EXPO_PUBLIC_REVENUECAT_ANDROID_KEY` |

Also from the brief's safety checklist, before any child uses it: the data protection impact assessment, ICO registration, a solicitor's review of the terms and notices (including how long safeguarding records are kept), a safeguarding adviser to sign off the safeguarding script and the parent email wording, and a named safeguarding lead.

**Not built yet:**
- Bank holidays in review deadlines.
- Teacher-written content: about 20 topics are needed for the prototype.

## How accounts work

| Who | How they sign in | What they hold |
| --- | --- | --- |
| Parent | Email + password, Google or Apple | An `accounts` row (kind `parent`) and up to 4 child `learners` |
| Child (under 18) | Username + 6-digit PIN set by the parent | A `learners` row under the parent. Their login is a hidden Supabase user; no email is ever sent to it |
| Adult (18+) | Email + password, Google or Apple | An `accounts` row (kind `adult`) and their own `learners` row |
| Admin | Email + password | A row in `admins` |

Child PIN login (`src/app/student/login/actions.ts`): the PIN is checked with bcrypt on the server, 5 wrong tries lock the login for 15 minutes, and a successful login signs the child out on every other device.

## Stages are data

`stages` holds each stage's years, lesson length, spoken turn limit, break time, who holds the account and which course stages it can take.
Only `gcse` is live. Turning on a stage or course is a row change once its content exists.
Every `topics`, `content_items` and `questions` row carries a stage, copied from its course by a trigger so it can't be wrong.

## Security model

- Default Supabase grants are revoked; each table grants only the columns the browser needs. RLS is on and forced on every table.
- Parents see only their own children. A child sees only themself and can only change their tutor choice.
- Learners never read questions, solutions or explanations directly. The tutor serves them from the server.
- A question or content item can't go live until a second person (not the author) has checked it.
- No lessons can be scheduled between 10pm and 6am.
- Consents and the audit log can't be edited. Changes to accounts, learners, enrolments, schedules and flags are logged automatically.
- Deleting a user removes all their data by cascade.

## Content and the review workflow (step 2)

Admins manage content at `/admin`: stages, subjects, exam boards and courses at `/admin/catalogue`, then topics, explanations (first-time and revision), worked examples, common mistakes and questions per course.

Every explanation, example, mistake and question moves **draft → awaiting check → live**. The database enforces the rules, not the screens:

- The writer is recorded automatically and can't be changed.
- Nothing goes live until someone other than the writer approves it. The checker and time are recorded.
- Editing anything that is live or awaiting a check sends it back to draft.
- Prerequisites must be in the same course and can't go round in a circle.
- Every content change is written to the audit log.

Each course page shows what every topic still needs against the brief's checklist (both explanation levels, 2+ worked examples, common mistakes, 15+ questions across easy, medium and exam level). Set admin names with `update admins set display_name = '...' where user_id = '...'`.

## The text tutor (step 3)

Learners start a text lesson from `/learn`. Code lives in `src/lib/tutor/`:

| File | What it does |
| --- | --- |
| `llm/types.ts` | Provider-neutral interface. Switching supplier is one new file plus `TUTOR_PROVIDER` |
| `llm/anthropic.ts` | Claude adapter: tool loop, adaptive thinking, prompt caching, server-side refusal fallback. Each turn's messages are saved and replayed unchanged |
| `prompt.ts` | The tutor system prompt from the brief, filled from the database |
| `tools.ts` | The 8 tools. Each is limited to the lesson's planned topics and the questions it has handed out |
| `maths.ts` | Locked-down math.js: `calculate` and answer checking (fractions, decimals, mixed numbers, lists) |
| `safeguarding.ts` | Keyword rules checked before the model sees a message, the placeholder script and UK helplines |
| `lesson.ts` | Starts lessons, runs turns, saves the transcript, logs tokens and cost per lesson |

Rules enforced in code, not just in the prompt: topics outside the plan are refused, answers can only be checked for questions handed out in this lesson, no lessons between 10pm and 6am, lessons close 10 minutes after their planned end, and any safeguarding match stops the lesson and raises a flag for a person to review (the parent isn't emailed automatically, as the concern may be about home).

Tutor replay data and tool calls are never readable from the browser; parents and learners see only the transcript text.

Until the lesson planner (step 5) exists, a lesson covers the two live topics with the lowest mastery.

To try it: `npm run seed:sample -- <author admin id> <checker admin id>` loads a sample fractions topic (original content, for development only).

### Tutor rules test

`npm run eval:tutor` runs scripted conversations against the real model with the sample content and checks: questions come from `get_question`, answers are checked, no answer before the learner has tried, off-topic steer-back, "I'm an AI", prompt injection, an indirect safeguarding disclosure, and a coursework request. Each run costs a few pence; transcripts land in `scripts/tutor-eval/out/` for a teacher to read.

## Voice and the tutor character (step 4)

- **Speech** sits behind `src/lib/voice/` (`SpeechProvider`). The Google Cloud implementation uses the EU endpoints for speech-to-text (en-GB) and text-to-speech (en-GB Neural2 voices). Switching supplier means adding one file and setting `SPEECH_PROVIDER`.
- **No raw audio is kept.** The browser sends 16 kHz PCM for one turn; the server transcribes it and drops it in the same request. Only the text is saved. No voice ID, no emotion detection.
- **Voice turn:** `POST /api/lessons/[id]/voice` → speech-to-text → the same `takeTurn` as text lessons (safeguarding check first) → text-to-speech → captions + audio back. Voice seconds are added to the lesson for the monthly allowance (caps arrive in step 9).
- **Characters** are SVGs drawn on the device: they blink, nod and lip-sync to the audio level. No video avatar, no per-minute cost. Characters, voices and names are rows (`tutor_characters`, `tutor_voices`, `tutor_names`); each stage picks a friendly or plain set.
- **Choose your tutor** (`/learn/tutor`): character, voice (with a sample) and a name from the preset list. Learners pick on first login and can change any time; the learner profile is unaffected.
- **Lesson room:** tutor on the top half with captions always on; working area (scratchpad, not saved) and chat on the bottom half. Text works whenever the mic is unavailable or refused.
- Needs `GOOGLE_CLOUD_CREDENTIALS` (see `.env.example`). Enable the Speech-to-Text and Text-to-Speech APIs on the Google Cloud project.

## Quiz, learner profile and lesson planner (step 5)

- **Diagnostic quiz** (`src/lib/learning/diagnostic.ts`, `/learn/quiz`): up to 15 questions spread across the course, one at a time, checked on the server. "Not done at school yet" marks the topic not covered and skips its other questions. Starting scores: 0 of 1 right = 15, 1 of 2 = 43, all right = 70. Lessons can't start until the quiz is done.
- **Question attempts** (`question_attempts`) record every answered question: outcome, hints, time taken, any common mistake, and the explanation style used.
- **Mastery** (`src/lib/learning/scores.ts`): no-hint answers raise a score most, answers after hints a little, wrong answers lower it. Scores hold for three weeks, then fade 2 points a week (never below 60% of what was earned) so topics come back for review. A common mistake seen twice becomes a "recurring mistake" the tutor watches for.
- **Planner** (`src/lib/learning/planner.ts`): about 60% weakest topics, 30% spaced review, 10% stretch. A weak prerequisite is taught before the topic that needs it; topics not covered yet, or whose prerequisites aren't covered, are left out. The plan is saved on the lesson and shown to the tutor.
- **Learner profile** (`learner_profiles`): pace, hints per question and the explanation style that works, rebuilt from the last 60 answers whenever a lesson ends. Learning data only.
- **Wrap-up**: the tutor's summary plus a 1 to 5 confidence check at the end of each lesson.

## The iPhone and Android app

The app lives in [`mobile/`](mobile/README.md) (Expo). The website is for information and for teachers' admin screens.

## API for the iPhone and Android apps

The apps are the main product. They sign in with Supabase auth and call `/api/v1/*` with `Authorization: Bearer <access token>`, so row-level security applies just as it does on the website. AI and speech keys never leave the server. The website's forms and the API share the same server code (`src/lib/services/`, `src/lib/learning/`, `src/lib/tutor/`).

| Method and path | Who | What |
|---|---|---|
| `GET /api/v1/me` | anyone signed in | role, and the home screen data (children for a parent; tutor, quiz status and open lesson for a learner) |
| `GET /api/v1/catalogue` | anyone signed in | live stages and courses |
| `POST /api/v1/account` | new user | create a parent or adult account |
| `POST /api/v1/children` | parent | add a child, with username and PIN |
| `POST /api/v1/auth/learner` | nobody (public) | child username and PIN, returns session tokens; 5-try lockout |
| `GET`, `PUT /api/v1/tutor` | learner | tutor options, save the choice |
| `POST /api/v1/voices/{code}/sample` | learner | hear a voice |
| `GET`, `POST /api/v1/quiz` | learner | current question or results; answer |
| `POST /api/v1/lessons` | learner | start or resume a lesson |
| `GET /api/v1/lessons/{id}` | learner, parent | lesson, transcript and wrap-up |
| `POST /api/v1/lessons/{id}/messages` | learner | typed turn |
| `POST /api/v1/lessons/{id}/voice` | learner | spoken turn: raw 16-bit mono PCM (`X-Sample-Rate` if not 16 kHz); WAV or Opus also accepted |
| `POST /api/v1/lessons/{id}/speak` | learner | the latest tutor turn as MP3 |
| `POST /api/v1/lessons/{id}/end`, `/confidence`, `/report` | learner (report: parent too) | end, rate confidence 1 to 5, report a mistake |
| `GET`, `PUT /api/v1/learners/{id}/schedule` | parent, adult (GET: learner too) | weekly lesson times and booked lessons |
| `POST /api/v1/lessons/{id}/move` | parent, adult | move a missed lesson once, within the week |
| `POST`, `DELETE /api/v1/push-tokens` | anyone signed in | register or forget this phone for reminders |
| `GET /api/v1/learners/{id}/progress` | parent, adult, learner | every topic in the course with its current score |
| `PUT /api/v1/learners/{id}/topics/{topicId}` | parent, adult, learner | `{ notCoveredYet }`: skip a topic not taught at school yet |
| `GET /api/v1/learners/{id}/lessons` | parent, adult, learner | lesson history, newest first (`?before=` pages back) |
| `POST /api/v1/learners/{id}/reset` | parent, adult | reset the learning profile; the quiz starts again, transcripts are kept |
| `PUT /api/v1/learners/{id}/pin` | parent | set a child's new PIN |
| `GET /api/v1/reports`, `/reports/{id}` | parent, adult | weekly reports sent to this account |
| `GET /api/v1/billing` | parent, adult | plan, trial, renewal, seats and voice hours left |
| `POST /api/v1/billing/sync` | parent, adult | re-read purchases from RevenueCat straight after buying or restoring |
| `POST /api/revenuecat/webhook` | RevenueCat (shared secret) | purchase, renewal, cancellation, refund and billing events |
| `GET /api/v1/privacy/export` | parent, adult | export my data, as one JSON file |
| `DELETE /api/v1/learners/{id}` | parent | `{ confirm: "DELETE" }`: delete one child and all their data |
| `DELETE /api/v1/account` | parent, adult | `{ confirm: "DELETE" }`: delete the account, every learner and all data |

Errors come back as `{ "error": "<message to show>" }` with a 4xx or 5xx status.

## Scheduling and reminders (step 6)

- **Weekly schedule** (`schedules`): set by the parent (or the adult learner) in the app. The default is three lessons a week at the stage's lesson length, UK time, between 6am and 10pm.
- **Scheduler** (`src/lib/scheduling/`, `GET /api/cron/tick` with `Authorization: Bearer $CRON_SECRET`, every minute from `vercel.json`):
  - books the next 7 days of lessons
  - sends a push reminder 10 minutes before (to the parent too for primary, where a parent starts each session)
  - tells the parent if their child hasn't joined after 5 minutes
  - marks lessons nobody joined as missed

  Each part is safe to run twice. Vercel's every-minute crons need a Pro plan; any scheduler that can send the secret works.
- **Starting a booked lesson**: from 15 minutes before its start until its end, "Start a lesson" uses the booking. At other times it's an extra lesson.
- **Moving a missed lesson**: once, to a later time in the same week (Monday to Sunday), enforced in the database.
- **Push notifications**: the app registers its Expo push token (`push_tokens`); messages go through Expo's push service and carry no learning data. Text messages to parents (Twilio) aren't built yet.

## Dashboards and the weekly report (step 7)

- Every Sunday from 5pm UK time the scheduler builds a report for each learner for the week starting the Monday before (`src/lib/reports/`). It goes to the parent for a child, or to the adult learner, by email (Resend, `RESEND_API_KEY` and `EMAIL_FROM`) and as a push notification, and is kept in `weekly_reports` for the archive. Each week is claimed by inserting its row first, so a report is never sent twice.
- The report has: lessons attended out of booked and minutes, topics practised with the score before and after the week, the two strongest and two weakest topics, recurring mistakes in plain English, what next week covers, and one tip for the parent.
- Before and after scores come from `question_attempts.score_after`, the topic score straight after each answer.
- In the app, a parent opens each child's dashboard for this week's lessons, progress by topic, lesson history with full transcripts, the reports archive, a new PIN and a profile reset. Adults get the same from their home screen; children see their own progress.

## Moderation, safeguarding and review queues (step 8)

Every lesson turn passes two safety layers:

1. **Keyword rules** (`src/lib/tutor/safeguarding.ts`) on each learner message.
2. **A moderation model** (`src/lib/moderation/`) on each learner message before the tutor sees it, and on each tutor reply before it is shown or spoken. It runs behind one interface; `MODERATION_PROVIDER` and `MODERATION_MODEL` pick it. The default is Claude Opus 5.5 at low effort. A cheaper model can be set once it passes the same examples.

| Verdict | Learner message | Tutor reply |
| --- | --- | --- |
| safeguarding | lesson stops, script and helplines shown, flag raised | treated as unsafe |
| unsafe | saved for the parent, never sent to the tutor; a fixed redirect is shown | replaced with a safe line; the original is kept for admins and a teacher-review flag is raised |
| moderation unavailable | the turn fails and the learner is asked to try again (fails closed) | same |

The moderation result is stored per turn in `lesson_turns.moderation`, which parents can't read.

**Flags.** Safeguarding flags are due within one working day, everything else within two (weekends skipped). The safeguarding lead (`SAFEGUARDING_EMAIL`) is emailed when a flag is raised and again if it goes overdue. These emails carry only a link, never what was said. Closing a flag needs a note, and the reviewer and time are recorded.

**Parents** are never emailed automatically about a safeguarding flag. The reviewer closes the review, records whether the concern may involve home, and only then can choose to email the parent. The email doesn't say what the child said.

Admin pages: `/admin/flags` (three queues, with overdue flags highlighted) and `/admin/flags/[id]` (full transcript with moderation marks, notes, status, email the parent).

## Subscriptions, voice caps and the free trial (step 9)

Payments go through Apple and Google, managed by RevenueCat. There's no Stripe.

**Products** (create them with these ids in App Store Connect, Google Play and RevenueCat; prices are set in the stores):

| Product id | What it is |
| --- | --- |
| `tutaira.standard.monthly`, `.annual` | Standard: 8 voice hours a month. Yearly is 20% off. 14-day free trial as the store's introductory offer |
| `tutaira.premium.monthly`, `.annual` | Premium: 20 voice hours a month |
| `tutaira.exampass` | One payment (non-renewing). Standard until `EXAM_SEASON_END` |
| `tutaira.extrachild.{1,2,3}.monthly`, `.annual` | 1 to 3 extra children at half price. Each adds the plan's voice hours. Stores can't price per child, hence add-ons |
| `tutaira.voice.5h` | Consumable: 5 more voice hours for the current month |

On Google Play, subscriptions use one base plan each; `product:base-plan` ids are handled.

**How it works.** The app logs in to RevenueCat with the Tutaira account id. Every RevenueCat webhook, and the app straight after a purchase, makes the server re-read the customer from RevenueCat and recompute one `subscriptions` row per account (`src/lib/billing/state.ts`, unit tested). Lessons are allowed while trialing, active, in a billing grace period, or cancelled until the paid period ends. Children past the paid number of seats (oldest first) can't start lessons.

**Voice hours** are counted per calendar month (UK time) from lessons across the whole account, plus top-ups bought that month. When they run out, the voice endpoints return 402, and the app switches the lesson to typing.

**Children** never see prices or the store; only parents and adults reach the plan screen. Cancelling happens in the App Store or Google Play, and the app's "Manage or cancel" button opens the right page.

Settings: `REVENUECAT_SECRET_KEY`, `REVENUECAT_WEBHOOK_AUTH`, `EXAM_SEASON_END`, and in the app `EXPO_PUBLIC_REVENUECAT_IOS_KEY` and `EXPO_PUBLIC_REVENUECAT_ANDROID_KEY`. Set `BILLING_ENFORCED=false` to try lessons before the stores are set up. Purchases need a development or store build, not Expo Go.

## Privacy tools (step 10)

- **Transcripts:** parents read every lesson of their own child in the app (step 7). They're text only, because audio is never stored.
- **Export:** "Export my data" in the app's Privacy screen builds one JSON file (`src/lib/services/privacy.ts`) and opens the share sheet. The file is removed from the phone's cache afterwards. It covers the account, consents, plan, and for each learner: course, schedule, lessons with full transcripts, topic scores, learning profile, answers and weekly reports. **Left out:** PIN hashes, AI replay data, moderation results and safeguarding flags, because a concern may be about home. Requests for those go through the safeguarding lead.
- **Delete:** a parent can delete one child, or anyone can delete the whole account, with a typed `DELETE`. Logins, lessons, transcripts, scores, reports, plan rows and the RevenueCat customer are removed straight away. The store subscription itself has to be cancelled in the App Store or Google Play, and the app says so.
- **Retention:** the scheduler deletes accounts 12 months after their subscription ended, or 12 months after sign-up if they never subscribed.
- **Safeguarding records** are kept when data is deleted, with the learner and lesson links removed. Other flags are deleted with the learner. This is for the solicitor and safeguarding adviser to confirm.

## Information website and break reminders

- **Website.** The website is now an information site that sends families to the apps. Pages: `/`, `/how-it-works`, `/pricing` and `/safety`, plus the terms and privacy notices. The download buttons use `NEXT_PUBLIC_APP_STORE_URL` and `NEXT_PUBLIC_PLAY_STORE_URL`, and show "coming soon" until those are set. Teachers sign in from "Teacher login" in the footer to reach `/admin`. The older web learner and parent screens are still in the code but no longer linked.
- **Break reminder.** The app counts continuous use. After the stage's `break_after_minutes` (45, or 20 for primary) it asks the learner to take a short break. Ten minutes away from the app counts as a break.

## Sign in with Apple and Google, and text reminders

- **Apple and Google sign-in in the app** (parents and adults only). Apple uses the native sheet on iPhone, and Supabase checks its token with a one-time nonce. Google opens a secure browser sheet and returns a one-time code (PKCE). In Supabase Auth, turn on both providers and add `tutaira://auth-callback` to the redirect URLs. The app's bundle id `com.tutaira.app` needs Sign in with Apple enabled in the Apple Developer portal.
- **Text reminders** (optional). A parent or adult can add their UK mobile in the app's "Text reminders" screen. They then get a text 10 minutes before each child's lesson, and one if the child hasn't joined after 5 minutes. Messages go through Twilio (`TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, and either `TWILIO_MESSAGING_SERVICE_SID` or `TWILIO_FROM`). Nothing is sent until those are set. Only the account holder's own number is ever stored, never a child's.

## Tests

`npm test` runs the unit tests (maths, mastery, safeguarding rules, prompt, Claude adapter with a fake client).

`supabase/tests/rls_test.sh` runs 91 checks of the rules above against plain Postgres, using `supabase/tests/auth_stub.sql` to stand in for Supabase's auth schema:

```sh
createdb mw_test
psql -d mw_test -f supabase/tests/auth_stub.sql
for f in supabase/migrations/*.sql; do psql -d mw_test -v ON_ERROR_STOP=1 -f "$f"; done
PSQL="psql -d mw_test" supabase/tests/rls_test.sh
```
