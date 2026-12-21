# Markwise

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

## Tests

`npm test` runs the unit tests (maths, mastery, safeguarding rules, prompt, Claude adapter with a fake client).

`supabase/tests/rls_test.sh` runs 91 checks of the rules above against plain Postgres, using `supabase/tests/auth_stub.sql` to stand in for Supabase's auth schema:

```sh
createdb mw_test
psql -d mw_test -f supabase/tests/auth_stub.sql
for f in supabase/migrations/*.sql; do psql -d mw_test -v ON_ERROR_STOP=1 -f "$f"; done
PSQL="psql -d mw_test" supabase/tests/rls_test.sh
```
