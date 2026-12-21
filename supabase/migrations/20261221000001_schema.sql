-- Markwise schema, step 1.
-- Design rules from the brief:
--   * Every learner and every content row carries a stage.
--   * Stages, subjects, exam boards and courses are rows, not code, so a new
--     stage or subject needs new content only.
--   * Under-18 learners always sit under a parent account. Adults own their account.
--   * Collect the least data possible about a child: first name, year group, learning data.

create schema if not exists extensions;
create extension if not exists citext with schema extensions;

-- ---------------------------------------------------------------------------
-- Reference data
-- ---------------------------------------------------------------------------

create table public.stages (
  code                    text primary key check (code ~ '^[a-z_]+$'),
  name                    text not null,
  min_year                smallint,            -- null for adult
  max_year                smallint,
  min_age                 smallint not null,
  max_age                 smallint,            -- null = no upper limit
  lesson_minutes          smallint,            -- null = learner chooses (adult)
  max_turn_seconds        smallint not null,
  break_after_minutes     smallint not null,
  account_model           text not null check (account_model in ('parent_holds', 'self')),
  parent_starts_session   boolean not null default false,
  allowed_course_stages   text[] not null,     -- which course stages a learner here may enrol on
  tutor_style             text not null,       -- short description fed to the tutor prompt
  character_set           text not null,       -- which set of tutor characters to show
  sort_order              smallint not null,
  is_live                 boolean not null default false,
  created_at              timestamptz not null default now()
);

create table public.subjects (
  id         uuid primary key default gen_random_uuid(),
  code       text not null unique check (code ~ '^[a-z0-9_]+$'),
  name       text not null,
  created_at timestamptz not null default now()
);

create table public.exam_boards (
  id         uuid primary key default gen_random_uuid(),
  code       text not null unique check (code ~ '^[a-z0-9_]+$'),
  name       text not null,
  created_at timestamptz not null default now()
);

-- A course is one stage + subject + exam board offering, e.g. GCSE Maths AQA.
create table public.courses (
  id             uuid primary key default gen_random_uuid(),
  stage_code     text not null references public.stages(code),
  subject_id     uuid not null references public.subjects(id),
  exam_board_id  uuid references public.exam_boards(id),   -- null for courses with no board
  name           text not null,
  tiers          text[] not null default '{}',            -- e.g. {foundation,higher}
  grades         text[] not null default '{}',            -- allowed grade values, low to high
  is_live        boolean not null default false,
  created_at     timestamptz not null default now(),
  unique (stage_code, subject_id, exam_board_id)
);

-- ---------------------------------------------------------------------------
-- People
-- ---------------------------------------------------------------------------

-- The person who signs up and pays: a parent (for under-18s) or an adult learner.
create table public.accounts (
  id                  uuid primary key references auth.users(id) on delete cascade,
  kind                text not null check (kind in ('parent', 'adult')),
  display_name        text check (char_length(display_name) <= 80),
  stripe_customer_id  text unique,
  created_at          timestamptz not null default now(),
  deleted_at          timestamptz
);

-- Append-only record of every declaration and acceptance.
create table public.consents (
  id           uuid primary key default gen_random_uuid(),
  account_id   uuid not null references public.accounts(id) on delete cascade,
  kind         text not null check (kind in (
                 'guardian_declaration',   -- I am the parent or legal guardian and 18+
                 'adult_declaration',      -- I am 18 or over and studying for myself
                 'terms',
                 'privacy_notice',
                 'child_privacy_notice_shown')),
  version      text not null,
  accepted_at  timestamptz not null default now()
);
create index on public.consents (account_id);

-- Staff who manage content and review flags. Never written from the browser.
create table public.admins (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

-- A learner: a child profile under a parent, or the adult account holder themself.
create table public.learners (
  id                   uuid primary key default gen_random_uuid(),
  account_id           uuid not null references public.accounts(id) on delete cascade,
  auth_user_id         uuid unique references auth.users(id) on delete set null,
  is_account_holder    boolean not null default false,
  first_name           text not null check (char_length(first_name) between 1 and 40),
  stage_code           text not null references public.stages(code),
  year_group           smallint check (year_group between 1 and 13),
  -- child login (username + 6-digit PIN). PIN is only ever stored hashed.
  username             extensions.citext unique check (username ~ '^[a-z0-9_.-]{3,24}$'),
  pin_hash             text,
  failed_pin_attempts  smallint not null default 0,
  locked_until         timestamptz,
  -- tutor choice, made by the learner on first login
  tutor_character      text,
  tutor_voice          text,
  tutor_name           text,
  lesson_minutes       smallint check (lesson_minutes between 10 and 90), -- adults only
  created_at           timestamptz not null default now(),
  deleted_at           timestamptz
);
create index on public.learners (account_id);

create table public.enrolments (
  id             uuid primary key default gen_random_uuid(),
  learner_id     uuid not null references public.learners(id) on delete cascade,
  course_id      uuid not null references public.courses(id),
  tier           text,
  current_grade  text,
  target_grade   text,
  goal           text check (char_length(goal) <= 200),  -- adults: what they are studying for
  is_active      boolean not null default true,
  created_at     timestamptz not null default now(),
  unique (learner_id, course_id)
);

create table public.subscriptions (
  id                      uuid primary key default gen_random_uuid(),
  account_id              uuid not null references public.accounts(id) on delete cascade,
  plan                    text not null check (plan in ('standard', 'premium')),
  billing_interval        text not null check (billing_interval in ('month', 'year', 'exam_pass')),
  status                  text not null check (status in ('trialing', 'active', 'past_due', 'canceled', 'incomplete')),
  stripe_subscription_id  text unique,
  trial_ends_at           timestamptz,
  current_period_end      timestamptz,
  cancel_at_period_end    boolean not null default false,
  voice_minutes_allowed   integer not null default 0,
  voice_minutes_used      integer not null default 0,
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now()
);
create index on public.subscriptions (account_id);

-- ---------------------------------------------------------------------------
-- Content (teacher written, second-teacher checked)
-- ---------------------------------------------------------------------------

create table public.topics (
  id          uuid primary key default gen_random_uuid(),
  course_id   uuid not null references public.courses(id) on delete cascade,
  stage_code  text not null references public.stages(code),
  spec_ref    text not null,
  title       text not null,
  tiers       text[] not null default '{}',
  sort_order  integer not null default 0,
  status      text not null default 'draft' check (status in ('draft', 'in_review', 'live', 'retired')),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (course_id, spec_ref)
);

create table public.topic_prerequisites (
  topic_id         uuid not null references public.topics(id) on delete cascade,
  prerequisite_id  uuid not null references public.topics(id) on delete cascade,
  primary key (topic_id, prerequisite_id),
  check (topic_id <> prerequisite_id)
);

create table public.content_items (
  id          uuid primary key default gen_random_uuid(),
  topic_id    uuid not null references public.topics(id) on delete cascade,
  stage_code  text not null references public.stages(code),
  kind        text not null check (kind in ('explanation_first', 'explanation_revision', 'worked_example', 'common_mistake')),
  title       text,
  body        text not null,
  correction  text,          -- common_mistake only: how to put it right
  sort_order  integer not null default 0,
  status      text not null default 'draft' check (status in ('draft', 'in_review', 'live', 'retired')),
  author_id   uuid references auth.users(id),
  checker_id  uuid references auth.users(id),
  checked_at  timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint content_live_needs_second_checker
    check (status <> 'live' or (checker_id is not null and checked_at is not null and checker_id is distinct from author_id))
);
create index on public.content_items (topic_id);

create table public.questions (
  id          uuid primary key default gen_random_uuid(),
  topic_id    uuid not null references public.topics(id) on delete cascade,
  stage_code  text not null references public.stages(code),
  tier        text,
  difficulty  text not null check (difficulty in ('easy', 'medium', 'exam')),
  body        text not null,
  answer      text not null,            -- final answer, for check_answer
  solution    text not null,            -- verified worked solution
  hints       text[] not null default '{}' check (cardinality(hints) <= 2),
  marks       smallint not null check (marks between 1 and 20),
  mark_scheme jsonb not null default '[]',
  status      text not null default 'draft' check (status in ('draft', 'in_review', 'live', 'retired')),
  author_id   uuid references auth.users(id),
  checker_id  uuid references auth.users(id),
  checked_at  timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint question_live_needs_second_checker
    check (status <> 'live' or (checker_id is not null and checked_at is not null and checker_id is distinct from author_id))
);
create index on public.questions (topic_id, difficulty);

-- ---------------------------------------------------------------------------
-- Lessons, progress and reports
-- ---------------------------------------------------------------------------

create table public.schedules (
  id                uuid primary key default gen_random_uuid(),
  learner_id        uuid not null references public.learners(id) on delete cascade,
  day_of_week       smallint not null check (day_of_week between 0 and 6),  -- 0 = Sunday
  start_time        time not null,
  duration_minutes  smallint not null check (duration_minutes between 10 and 90),
  timezone          text not null default 'Europe/London',
  is_active         boolean not null default true,
  created_at        timestamptz not null default now(),
  -- No lessons between 10pm and 6am.
  constraint schedule_daytime_only
    check (start_time >= time '06:00' and start_time + make_interval(mins => duration_minutes) <= time '22:00'
           and start_time + make_interval(mins => duration_minutes) > start_time)
);
create index on public.schedules (learner_id);

create table public.lessons (
  id                 uuid primary key default gen_random_uuid(),
  learner_id         uuid not null references public.learners(id) on delete cascade,
  enrolment_id       uuid references public.enrolments(id) on delete set null,
  schedule_id        uuid references public.schedules(id) on delete set null,
  stage_code         text not null references public.stages(code),
  scheduled_for      timestamptz,
  started_at         timestamptz,
  ended_at           timestamptz,
  status             text not null default 'scheduled'
                     check (status in ('scheduled', 'in_progress', 'completed', 'missed', 'cancelled', 'rescheduled')),
  mode               text not null default 'voice' check (mode in ('voice', 'text')),
  planned_topic_ids  uuid[] not null default '{}',
  summary            text,
  confidence         smallint check (confidence between 1 and 5),
  voice_seconds      integer not null default 0,
  cost_pence         numeric(10, 2) not null default 0,  -- running cost, logged from day one
  rescheduled_from   uuid references public.lessons(id),
  created_at         timestamptz not null default now()
);
create index on public.lessons (learner_id, scheduled_for desc);

-- Transcript. Text only: raw audio is never stored.
create table public.lesson_turns (
  id          bigint generated always as identity primary key,
  lesson_id   uuid not null references public.lessons(id) on delete cascade,
  seq         integer not null,
  speaker     text not null check (speaker in ('learner', 'tutor', 'system')),
  text        text not null,
  tool_calls  jsonb not null default '[]',
  moderation  jsonb not null default '{}',
  created_at  timestamptz not null default now(),
  unique (lesson_id, seq)
);

create table public.mastery (
  learner_id               uuid not null references public.learners(id) on delete cascade,
  topic_id                 uuid not null references public.topics(id) on delete cascade,
  score                    smallint not null default 0 check (score between 0 and 100),
  not_covered_yet          boolean not null default false,
  last_practised_at        timestamptz,
  recurring_mistake_ids    uuid[] not null default '{}',  -- content_items of kind common_mistake
  updated_at               timestamptz not null default now(),
  primary key (learner_id, topic_id)
);

-- Learning data only: no personality labels, mood or health guesses.
create table public.learner_profiles (
  learner_id                uuid primary key references public.learners(id) on delete cascade,
  avg_seconds_per_question  numeric(8, 2),
  avg_hints_per_question    numeric(5, 2),
  explanation_style         text check (explanation_style in ('visual', 'step_by_step', 'real_life')),
  updated_at                timestamptz not null default now()
);

create table public.weekly_reports (
  id                    uuid primary key default gen_random_uuid(),
  learner_id            uuid not null references public.learners(id) on delete cascade,
  recipient_account_id  uuid not null references public.accounts(id) on delete cascade,
  week_start            date not null,
  content               jsonb not null,
  sent_at               timestamptz,
  created_at            timestamptz not null default now(),
  unique (learner_id, week_start)
);

create table public.flags (
  id           uuid primary key default gen_random_uuid(),
  kind         text not null check (kind in ('safeguarding', 'mistake', 'teacher_review')),
  status       text not null default 'open' check (status in ('open', 'in_review', 'resolved', 'dismissed')),
  learner_id   uuid references public.learners(id) on delete cascade,
  lesson_id    uuid references public.lessons(id) on delete cascade,
  turn_id      bigint references public.lesson_turns(id) on delete set null,
  question_id  uuid references public.questions(id) on delete set null,
  raised_by    text not null check (raised_by in ('tutor', 'moderation', 'learner', 'parent', 'admin')),
  reason       text check (char_length(reason) <= 1000),
  reviewer_id  uuid references auth.users(id),
  notes        text,
  -- false when the concern is about home, so the parent is not emailed.
  notify_parent boolean not null default true,
  created_at   timestamptz not null default now(),
  resolved_at  timestamptz
);
create index on public.flags (kind, status, created_at);

create table public.audit_log (
  id          bigint generated always as identity primary key,
  actor_id    uuid,
  action      text not null,
  table_name  text,
  row_id      text,
  details     jsonb not null default '{}',
  at          timestamptz not null default now()
);
create index on public.audit_log (at desc);

-- ---------------------------------------------------------------------------
-- Integrity triggers
-- ---------------------------------------------------------------------------

create or replace function public.touch_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

create trigger topics_touch        before update on public.topics        for each row execute function public.touch_updated_at();
create trigger content_items_touch before update on public.content_items for each row execute function public.touch_updated_at();
create trigger questions_touch     before update on public.questions     for each row execute function public.touch_updated_at();
create trigger subscriptions_touch before update on public.subscriptions for each row execute function public.touch_updated_at();
create trigger mastery_touch       before update on public.mastery       for each row execute function public.touch_updated_at();
create trigger profiles_touch      before update on public.learner_profiles for each row execute function public.touch_updated_at();

-- Content rows inherit their stage from the course, so the tag can never be wrong.
create or replace function public.set_topic_stage() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  select c.stage_code into new.stage_code from public.courses c where c.id = new.course_id;
  return new;
end $$;
create trigger topics_stage before insert or update of course_id, stage_code on public.topics
  for each row execute function public.set_topic_stage();

create or replace function public.set_content_stage() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  select t.stage_code into new.stage_code from public.topics t where t.id = new.topic_id;
  return new;
end $$;
create trigger content_items_stage before insert or update of topic_id, stage_code on public.content_items
  for each row execute function public.set_content_stage();
create trigger questions_stage before insert or update of topic_id, stage_code on public.questions
  for each row execute function public.set_content_stage();

-- Learner rules:
--   * under-18 stages sit under a parent account, never as the account holder
--   * the adult stage is the account holder of an adult account
--   * year group must fit the stage
--   * a parent can add at most 4 children
create or replace function public.check_learner() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_kind  text;
  v_stage public.stages;
  v_count integer;
begin
  select kind into v_kind from public.accounts where id = new.account_id;
  select * into v_stage from public.stages where code = new.stage_code;

  if v_stage.account_model = 'parent_holds' then
    if v_kind <> 'parent' or new.is_account_holder then
      raise exception 'Learners at stage % must be a child profile under a parent account', new.stage_code;
    end if;
    if new.year_group is null
       or new.year_group < v_stage.min_year or new.year_group > v_stage.max_year then
      raise exception 'Year % does not fit stage %', new.year_group, new.stage_code;
    end if;
  else
    if v_kind <> 'adult' or not new.is_account_holder then
      raise exception 'Adult learners hold their own account';
    end if;
    new.year_group := null;
  end if;

  if new.lesson_minutes is not null and v_stage.lesson_minutes is not null then
    raise exception 'Lesson length is fixed for stage %', new.stage_code;
  end if;

  if tg_op = 'INSERT' and v_kind = 'parent' then
    select count(*) into v_count from public.learners
     where account_id = new.account_id and deleted_at is null;
    if v_count >= 4 then
      raise exception 'A parent account can have at most 4 children';
    end if;
  end if;

  return new;
end $$;
create trigger learners_check before insert or update on public.learners
  for each row execute function public.check_learner();

-- An enrolment must be on a live course the learner's stage may take, with valid tier and grades.
create or replace function public.check_enrolment() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_course public.courses;
  v_allowed text[];
begin
  select * into v_course from public.courses where id = new.course_id;
  select s.allowed_course_stages into v_allowed
    from public.learners l join public.stages s on s.code = l.stage_code
   where l.id = new.learner_id;

  if not (v_course.stage_code = any (v_allowed)) then
    raise exception 'This course is not available for the learner''s stage';
  end if;
  if new.tier is not null and not (new.tier = any (v_course.tiers)) then
    raise exception 'Unknown tier %', new.tier;
  end if;
  if cardinality(v_course.tiers) > 0 and new.tier is null then
    raise exception 'Pick a tier for this course';
  end if;
  if new.current_grade is not null and cardinality(v_course.grades) > 0
     and not (new.current_grade = any (v_course.grades)) then
    raise exception 'Unknown grade %', new.current_grade;
  end if;
  if new.target_grade is not null and cardinality(v_course.grades) > 0
     and not (new.target_grade = any (v_course.grades)) then
    raise exception 'Unknown grade %', new.target_grade;
  end if;
  return new;
end $$;
create trigger enrolments_check before insert or update on public.enrolments
  for each row execute function public.check_enrolment();

-- Consents and the audit log are never edited.
create or replace function public.forbid_change() returns trigger
language plpgsql as $$
begin
  raise exception '% is append-only', tg_table_name;
end $$;
-- Deletes are still possible for the service role (delete-my-data, retention); clients get no delete grant.
create trigger consents_append_only  before update on public.consents  for each row execute function public.forbid_change();
create trigger audit_log_append_only before update on public.audit_log for each row execute function public.forbid_change();
