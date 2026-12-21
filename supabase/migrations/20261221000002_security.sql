-- Markwise access rules.
-- Start from nothing: revoke Supabase's default table grants, then grant only
-- what the browser needs. Row-level security is on for every table. Anything
-- else (Stripe, the tutor, child logins) runs on the server with the service role.

revoke all on all tables    in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke execute on all functions in schema public from anon, authenticated, public;

do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- Helpers (security definer so policies don't recurse through RLS)
-- ---------------------------------------------------------------------------

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;

-- The account holder (parent, or adult learner) of a learner.
create or replace function public.owns_learner(p_learner_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.learners
     where id = p_learner_id and account_id = auth.uid() and deleted_at is null);
$$;

-- The learner themself (a child signed in with their PIN, or an adult).
create or replace function public.is_learner(p_learner_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.learners
     where id = p_learner_id and auth_user_id = auth.uid() and deleted_at is null);
$$;

create or replace function public.can_see_learner(p_learner_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.owns_learner(p_learner_id) or public.is_learner(p_learner_id);
$$;

create or replace function public.can_see_lesson(p_lesson_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.lessons l
                  where l.id = p_lesson_id and public.can_see_learner(l.learner_id));
$$;

-- What kind of user is signed in: admin, parent, adult, student or none.
create or replace function public.my_role() returns text
language sql stable security definer set search_path = '' as $$
  select case
    when exists (select 1 from public.admins where user_id = auth.uid()) then 'admin'
    when exists (select 1 from public.accounts where id = auth.uid() and deleted_at is null)
      then (select kind from public.accounts where id = auth.uid())
    when exists (select 1 from public.learners where auth_user_id = auth.uid() and deleted_at is null)
      then 'student'
    else 'none'
  end;
$$;

grant execute on function public.is_admin(), public.owns_learner(uuid), public.is_learner(uuid),
  public.can_see_learner(uuid), public.can_see_lesson(uuid), public.my_role() to authenticated;

-- ---------------------------------------------------------------------------
-- Reference data: anyone can read live rows; admins manage them.
-- ---------------------------------------------------------------------------

grant select on public.stages, public.subjects, public.exam_boards, public.courses to anon, authenticated;
grant insert, update, delete on public.stages, public.subjects, public.exam_boards, public.courses to authenticated;

create policy stages_read      on public.stages      for select using (is_live or public.is_admin());
create policy subjects_read    on public.subjects    for select using (true);
create policy boards_read      on public.exam_boards for select using (true);
create policy courses_read     on public.courses     for select using (is_live or public.is_admin());

create policy stages_admin   on public.stages      for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy subjects_admin on public.subjects    for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy boards_admin   on public.exam_boards for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy courses_admin  on public.courses     for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- ---------------------------------------------------------------------------
-- Accounts and consents
-- ---------------------------------------------------------------------------

grant select on public.accounts to authenticated;
grant update (display_name) on public.accounts to authenticated;
create policy accounts_own_read   on public.accounts for select to authenticated using (id = auth.uid() or public.is_admin());
create policy accounts_own_update on public.accounts for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

grant select on public.consents to authenticated;
create policy consents_own_read on public.consents for select to authenticated using (account_id = auth.uid());

grant select on public.admins to authenticated;
create policy admins_read on public.admins for select to authenticated using (public.is_admin());

-- Create the signed-in user's account, recording every declaration in one go.
create or replace function public.create_account(
  p_kind text,
  p_first_name text,
  p_legal_version text
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Not signed in';
  end if;
  if exists (select 1 from public.learners where auth_user_id = v_uid and not is_account_holder) then
    raise exception 'Student logins cannot create accounts';
  end if;
  if exists (select 1 from public.accounts where id = v_uid) then
    raise exception 'Account already exists';
  end if;
  if p_kind not in ('parent', 'adult') then
    raise exception 'Unknown account kind';
  end if;

  insert into public.accounts (id, kind, display_name) values (v_uid, p_kind, nullif(trim(p_first_name), ''));

  insert into public.consents (account_id, kind, version) values
    (v_uid, case p_kind when 'parent' then 'guardian_declaration' else 'adult_declaration' end, p_legal_version),
    (v_uid, 'terms', p_legal_version),
    (v_uid, 'privacy_notice', p_legal_version);
  if p_kind = 'parent' then
    insert into public.consents (account_id, kind, version) values (v_uid, 'child_privacy_notice_shown', p_legal_version);
  else
    insert into public.learners (account_id, auth_user_id, is_account_holder, first_name, stage_code)
    values (v_uid, v_uid, true, trim(p_first_name), 'adult');
  end if;
end $$;
grant execute on function public.create_account(text, text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Learners. Created on the server (child logins need the service role).
-- Parents and adults may edit names and tutor choices; a child may edit only
-- their tutor choice. Username, PIN and stage are server-only.
-- ---------------------------------------------------------------------------

grant select (id, account_id, auth_user_id, is_account_holder, first_name, stage_code, year_group,
              username, tutor_character, tutor_voice, tutor_name, lesson_minutes, created_at)
  on public.learners to authenticated;
grant update (first_name, year_group, tutor_character, tutor_voice, tutor_name, lesson_minutes)
  on public.learners to authenticated;

create policy learners_read on public.learners for select to authenticated
  using (deleted_at is null and (account_id = auth.uid() or auth_user_id = auth.uid() or public.is_admin()));
create policy learners_owner_update on public.learners for update to authenticated
  using (deleted_at is null and account_id = auth.uid()) with check (account_id = auth.uid());
create policy learners_self_update on public.learners for update to authenticated
  using (deleted_at is null and auth_user_id = auth.uid()) with check (auth_user_id = auth.uid());

create or replace function public.guard_child_learner_update() returns trigger
language plpgsql as $$
begin
  if current_user = 'authenticated'
     and old.auth_user_id = auth.uid() and not old.is_account_holder
     and (new.first_name is distinct from old.first_name
          or new.year_group is distinct from old.year_group
          or new.lesson_minutes is distinct from old.lesson_minutes) then
    raise exception 'Only a parent can change this';
  end if;
  return new;
end $$;
create trigger learners_child_guard before update on public.learners
  for each row execute function public.guard_child_learner_update();

-- ---------------------------------------------------------------------------
-- Enrolments, subscriptions, schedules: the account holder manages them.
-- ---------------------------------------------------------------------------

grant select, insert on public.enrolments to authenticated;
grant update (tier, current_grade, target_grade, goal, is_active) on public.enrolments to authenticated;
create policy enrolments_read   on public.enrolments for select to authenticated using (public.can_see_learner(learner_id) or public.is_admin());
create policy enrolments_insert on public.enrolments for insert to authenticated with check (public.owns_learner(learner_id));
create policy enrolments_update on public.enrolments for update to authenticated
  using (public.owns_learner(learner_id)) with check (public.owns_learner(learner_id));

-- Written only by the Stripe webhook (service role).
grant select on public.subscriptions to authenticated;
create policy subscriptions_read on public.subscriptions for select to authenticated using (account_id = auth.uid() or public.is_admin());

grant select, insert, update, delete on public.schedules to authenticated;
create policy schedules_read  on public.schedules for select to authenticated using (public.can_see_learner(learner_id));
create policy schedules_write on public.schedules for all to authenticated
  using (public.owns_learner(learner_id)) with check (public.owns_learner(learner_id));

-- ---------------------------------------------------------------------------
-- Content: admins manage it. Learners never read questions, solutions or
-- explanations directly; the tutor serves them from the server.
-- Topic titles are readable so progress screens can name them.
-- ---------------------------------------------------------------------------

grant select on public.topics, public.topic_prerequisites to authenticated;
grant select, insert, update, delete on public.content_items, public.questions to authenticated;
grant insert, update, delete on public.topics, public.topic_prerequisites to authenticated;

create policy topics_read  on public.topics for select to authenticated using (status = 'live' or public.is_admin());
create policy topics_admin on public.topics for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy prereqs_read  on public.topic_prerequisites for select to authenticated using (true);
create policy prereqs_admin on public.topic_prerequisites for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy content_admin   on public.content_items for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy questions_admin on public.questions     for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- ---------------------------------------------------------------------------
-- Lessons, transcripts, progress, reports: the learner and their account
-- holder can read them. The tutor server writes them.
-- ---------------------------------------------------------------------------

grant select on public.lessons, public.lesson_turns, public.mastery, public.learner_profiles, public.weekly_reports to authenticated;
create policy lessons_read  on public.lessons      for select to authenticated using (public.can_see_learner(learner_id) or public.is_admin());
create policy turns_read    on public.lesson_turns for select to authenticated using (public.can_see_lesson(lesson_id) or public.is_admin());
create policy mastery_read  on public.mastery      for select to authenticated using (public.can_see_learner(learner_id));
create policy profiles_read on public.learner_profiles for select to authenticated using (public.can_see_learner(learner_id));
create policy reports_read  on public.weekly_reports   for select to authenticated using (recipient_account_id = auth.uid());

-- Parent or learner can mark a topic "not covered yet".
grant update (not_covered_yet) on public.mastery to authenticated;
create policy mastery_not_covered on public.mastery for update to authenticated
  using (public.can_see_learner(learner_id)) with check (public.can_see_learner(learner_id));

-- ---------------------------------------------------------------------------
-- Flags: learners and parents can report a mistake in their own lesson.
-- Only admins see or review flags (a safeguarding flag may concern home).
-- ---------------------------------------------------------------------------

grant insert (kind, learner_id, lesson_id, turn_id, question_id, raised_by, reason) on public.flags to authenticated;
grant select, update on public.flags to authenticated;
create policy flags_report_mistake on public.flags for insert to authenticated
  with check (
    kind = 'mistake'
    and raised_by in ('learner', 'parent')
    and learner_id is not null and public.can_see_learner(learner_id)
    and (lesson_id is null or exists (select 1 from public.lessons l where l.id = lesson_id and l.learner_id = flags.learner_id)));
create policy flags_admin_read   on public.flags for select to authenticated using (public.is_admin());
create policy flags_admin_update on public.flags for update to authenticated using (public.is_admin()) with check (public.is_admin());

-- ---------------------------------------------------------------------------
-- Audit log: admins read it; anyone signed in can append an entry as themself.
-- ---------------------------------------------------------------------------

grant select on public.audit_log to authenticated;
create policy audit_admin_read on public.audit_log for select to authenticated using (public.is_admin());

create or replace function public.log_audit(p_action text, p_table text, p_row_id text, p_details jsonb default '{}')
returns void language sql security definer set search_path = '' as $$
  insert into public.audit_log (actor_id, action, table_name, row_id, details)
  values (auth.uid(), p_action, p_table, p_row_id, coalesce(p_details, '{}'));
$$;
grant execute on function public.log_audit(text, text, text, jsonb) to authenticated;

-- Record every change to learners, enrolments, schedules and flags.
create or replace function public.audit_row_change() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.audit_log (actor_id, action, table_name, row_id)
  values (auth.uid(), lower(tg_op), tg_table_name,
          coalesce((case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end) ->> 'id', ''));
  return null;
end $$;
create trigger learners_audit   after insert or update or delete on public.learners   for each row execute function public.audit_row_change();
create trigger enrolments_audit after insert or update or delete on public.enrolments for each row execute function public.audit_row_change();
create trigger schedules_audit  after insert or update or delete on public.schedules  for each row execute function public.audit_row_change();
create trigger flags_audit      after insert or update or delete on public.flags      for each row execute function public.audit_row_change();
create trigger accounts_audit   after insert or update or delete on public.accounts   for each row execute function public.audit_row_change();

-- New functions get execute for PUBLIC by default. Lock them down again and
-- grant back only what the browser calls (is_admin is used in anon-readable policies).
revoke execute on all functions in schema public from anon, authenticated, public;
grant execute on function public.is_admin() to anon, authenticated;
grant execute on function public.owns_learner(uuid), public.is_learner(uuid), public.can_see_learner(uuid),
  public.can_see_lesson(uuid), public.my_role(), public.create_account(text, text, text),
  public.log_audit(text, text, text, jsonb) to authenticated;
