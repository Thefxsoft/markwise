-- Step 5: diagnostic quiz, question attempts and the learner profile.
-- Learning data only. No personality labels, mood tracking or guesses about
-- health or home life.

-- One row per question a learner answers, in a lesson or the diagnostic quiz.
-- The planner and profile are worked out from these.
create table public.question_attempts (
  id                 uuid primary key default gen_random_uuid(),
  learner_id         uuid not null references public.learners(id) on delete cascade,
  topic_id           uuid not null references public.topics(id) on delete cascade,
  question_id        uuid references public.questions(id) on delete set null,
  lesson_id          uuid references public.lessons(id) on delete cascade,
  diagnostic_id      uuid,
  source             text not null check (source in ('lesson', 'diagnostic', 'practice')),
  outcome            text not null check (outcome in ('correct_no_hints', 'correct_with_hints', 'incorrect', 'not_covered')),
  hints_used         smallint not null default 0 check (hints_used between 0 and 3),
  seconds            integer check (seconds between 0 and 3600),
  mistake_item_id    uuid references public.content_items(id) on delete set null,
  explanation_style  text check (explanation_style in ('visual', 'step_by_step', 'real_life')),
  created_at         timestamptz not null default now()
);
create index on public.question_attempts (learner_id, created_at desc);
create index on public.question_attempts (learner_id, mistake_item_id) where mistake_item_id is not null;

-- The diagnostic quiz on first login. One per enrolment; a parent reset
-- (dashboard, step 7) deletes it so the quiz can be taken again.
create table public.diagnostics (
  id            uuid primary key default gen_random_uuid(),
  learner_id    uuid not null references public.learners(id) on delete cascade,
  enrolment_id  uuid not null references public.enrolments(id) on delete cascade,
  question_ids  uuid[] not null,
  answered      integer not null default 0,
  skipped_topic_ids uuid[] not null default '{}',
  status        text not null default 'in_progress' check (status in ('in_progress', 'completed')),
  started_at    timestamptz not null default now(),
  completed_at  timestamptz,
  unique (enrolment_id)
);
alter table public.question_attempts
  add constraint question_attempts_diagnostic_fk foreign key (diagnostic_id) references public.diagnostics(id) on delete cascade;

-- When each question was handed out in a lesson, to measure pace.
alter table public.lessons add column question_handed_at jsonb not null default '{}';

-- The planner's choice for each lesson: [{topicId, role, share}].
alter table public.lessons add column plan jsonb not null default '[]';

-- Number of questions behind the profile's figures.
alter table public.learner_profiles add column attempts_counted integer not null default 0;

alter table public.question_attempts enable row level security;
alter table public.diagnostics       enable row level security;
alter table public.question_attempts force row level security;
alter table public.diagnostics       force row level security;

revoke all on public.question_attempts, public.diagnostics from anon, authenticated;

-- The learner and their parent can read progress. Writes come only from the
-- server, after it has checked the answer itself.
grant select (id, learner_id, topic_id, lesson_id, source, outcome, hints_used, seconds, created_at)
  on public.question_attempts to authenticated;
grant select (id, learner_id, enrolment_id, answered, status, started_at, completed_at)
  on public.diagnostics to authenticated;
create policy attempts_read    on public.question_attempts for select to authenticated using (public.can_see_learner(learner_id));
create policy diagnostics_read on public.diagnostics       for select to authenticated using (public.can_see_learner(learner_id));
-- Hidden from authenticated: which questions are in the quiz (question_ids)
-- and which common mistake an attempt showed (admin and server only).
