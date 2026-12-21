# Markwise

A UK AI tutor for learners of every age. First release: GCSE Maths, AQA, web first.
Built one step at a time from the product brief. **Done so far: step 1 (database schema and auth) and step 2 (content database and admin screens).**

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

## Tests

`supabase/tests/rls_test.sh` runs 87 checks of the rules above against plain Postgres, using `supabase/tests/auth_stub.sql` to stand in for Supabase's auth schema:

```sh
createdb mw_test
psql -d mw_test -f supabase/tests/auth_stub.sql
for f in supabase/migrations/*.sql; do psql -d mw_test -v ON_ERROR_STOP=1 -f "$f"; done
PSQL="psql -d mw_test" supabase/tests/rls_test.sh
```
