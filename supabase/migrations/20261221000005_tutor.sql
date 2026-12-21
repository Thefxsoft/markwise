-- Step 3: text tutor.

-- Provider-specific replay data for each tutor turn (the raw messages, tool
-- calls and tool results the model saw). It can hold verified solutions, so the
-- browser never reads it: only the tutor server, with the service role.
alter table public.lesson_turns add column provider_state jsonb;

revoke select on public.lesson_turns from authenticated;
grant select (id, lesson_id, seq, speaker, text, created_at) on public.lesson_turns to authenticated;

-- Cost and usage, logged from day one so cost per learner is known.
alter table public.lessons
  add column model text,
  add column input_tokens integer not null default 0,
  add column output_tokens integer not null default 0,
  add column used_question_ids uuid[] not null default '{}';

-- A lesson stopped by a safeguarding concern.
alter table public.lessons drop constraint lessons_status_check;
alter table public.lessons add constraint lessons_status_check
  check (status in ('scheduled', 'in_progress', 'completed', 'missed', 'cancelled', 'rescheduled', 'stopped'));
