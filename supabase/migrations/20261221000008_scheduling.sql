-- Step 6: booked lessons, reminders and push notifications.

-- One row per phone that can receive notifications (Expo push tokens).
create table public.push_tokens (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users(id) on delete cascade,
  token         text not null unique check (char_length(token) <= 200),
  platform      text not null check (platform in ('ios', 'android')),
  created_at    timestamptz not null default now(),
  last_seen_at  timestamptz not null default now()
);
create index on public.push_tokens (user_id);

alter table public.push_tokens enable row level security;
alter table public.push_tokens force row level security;
revoke all on public.push_tokens from anon, authenticated;
grant select, insert, update, delete on public.push_tokens to authenticated;
create policy push_tokens_own on public.push_tokens for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Booked lessons come from the schedule; the scheduler fills the next 7 days.
alter table public.lessons
  add column reminder_sent_at  timestamptz,
  add column parent_alerted_at timestamptz,
  add column duration_minutes  smallint check (duration_minutes between 10 and 90);
create unique index lessons_one_per_slot on public.lessons (schedule_id, scheduled_for)
  where schedule_id is not null and scheduled_for is not null;
create index lessons_due on public.lessons (scheduled_for) where status = 'scheduled';

-- A missed lesson can be moved once, to a later time in the same week
-- (Monday to Sunday, UK time), between 6am and 10pm.
create or replace function public.check_lesson_move() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  orig public.lessons;
  local_start timestamp;
  week_of timestamp;
begin
  if new.rescheduled_from is null then return new; end if;
  select * into orig from public.lessons where id = new.rescheduled_from;
  if orig.id is null or orig.learner_id <> new.learner_id then
    raise exception 'Lesson to move not found';
  end if;
  if orig.status <> 'missed' then
    raise exception 'Only a missed lesson can be moved';
  end if;
  if orig.rescheduled_from is not null then
    raise exception 'A lesson can only be moved once';
  end if;
  if exists (select 1 from public.lessons where rescheduled_from = orig.id and id <> new.id) then
    raise exception 'This lesson has already been moved';
  end if;
  if new.scheduled_for is null or new.scheduled_for <= now() then
    raise exception 'Pick a time in the future';
  end if;
  local_start := new.scheduled_for at time zone 'Europe/London';
  week_of := orig.scheduled_for at time zone 'Europe/London';
  if date_trunc('week', local_start) <> date_trunc('week', week_of) then
    raise exception 'A missed lesson can only be moved within the same week';
  end if;
  if local_start::time < time '06:00'
     or (local_start + make_interval(mins => coalesce(new.duration_minutes, orig.duration_minutes, 25)))::time > time '22:00'
     or (local_start + make_interval(mins => coalesce(new.duration_minutes, orig.duration_minutes, 25)))::date <> local_start::date then
    raise exception 'Lessons run between 6am and 10pm';
  end if;
  return new;
end $$;

create trigger lessons_check_move before insert on public.lessons
  for each row execute function public.check_lesson_move();
revoke execute on function public.check_lesson_move() from anon, authenticated, public;
