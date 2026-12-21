-- Step 2: content review workflow.
--
-- Status moves draft -> in_review -> live (or back to draft). The database,
-- not the admin screen, enforces the rules from the brief:
--   * every row records who wrote it, who checked it and when
--   * nothing goes live until a second person, not the author, has checked it
--   * editing live or in-review content sends it back to draft for a fresh check

-- Who wrote it: the signed-in user, unless the service role sets it (imports).
create or replace function public.content_set_author() returns trigger
language plpgsql as $$
begin
  if auth.uid() is not null then
    new.author_id := auth.uid();
    new.checker_id := null;
    new.checked_at := null;
    if new.status not in ('draft', 'in_review') then
      new.status := 'draft';
    end if;
  end if;
  return new;
end $$;

create trigger content_items_author before insert on public.content_items
  for each row execute function public.content_set_author();
create trigger questions_author before insert on public.questions
  for each row execute function public.content_set_author();

-- Status changes and edits.
create or replace function public.content_workflow() returns trigger
language plpgsql as $$
declare
  v_changed boolean;
begin
  -- The service role (imports, scripts) may set any state the check constraints allow.
  if auth.uid() is null then
    return new;
  end if;

  if new.author_id is distinct from old.author_id then
    raise exception 'The author of a piece of content cannot be changed';
  end if;

  -- Did the teaching content itself change? Compare everything except workflow columns.
  v_changed := (to_jsonb(new) - array['status', 'checker_id', 'checked_at', 'updated_at'])
            is distinct from (to_jsonb(old) - array['status', 'checker_id', 'checked_at', 'updated_at']);

  if v_changed and new.status = old.status and old.status in ('in_review', 'live') then
    -- An edit to checked or waiting content needs checking again.
    new.status := 'draft';
  end if;

  if new.status is distinct from old.status then
    if new.status = 'live' then
      if old.status <> 'in_review' or v_changed then
        raise exception 'Content must be submitted for review, unchanged, before it can go live';
      end if;
      if auth.uid() = old.author_id then
        raise exception 'A second teacher must check this. You cannot approve your own content';
      end if;
      new.checker_id := auth.uid();
      new.checked_at := now();
      return new;
    end if;
    if new.status = 'in_review' and old.status <> 'draft' then
      raise exception 'Only drafts can be submitted for review';
    end if;
  end if;

  if new.status in ('draft', 'in_review') then
    new.checker_id := null;
    new.checked_at := null;
  else
    -- live or retired: keep the record of who checked it
    new.checker_id := old.checker_id;
    new.checked_at := old.checked_at;
  end if;
  return new;
end $$;

create trigger content_items_workflow before update on public.content_items
  for each row execute function public.content_workflow();
create trigger questions_workflow before update on public.questions
  for each row execute function public.content_workflow();

-- Prerequisites must not loop (A needs B needs A), and must be in the same course.
create or replace function public.check_prerequisite() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select course_id from public.topics where id = new.topic_id)
     is distinct from (select course_id from public.topics where id = new.prerequisite_id) then
    raise exception 'A prerequisite must be a topic in the same course';
  end if;
  if exists (
    with recursive chain(id) as (
      select new.prerequisite_id
      union
      select p.prerequisite_id from public.topic_prerequisites p join chain c on p.topic_id = c.id
    )
    select 1 from chain where id = new.topic_id
  ) then
    raise exception 'That would make the prerequisites go round in a circle';
  end if;
  return new;
end $$;
create trigger topic_prerequisites_check before insert or update on public.topic_prerequisites
  for each row execute function public.check_prerequisite();

-- Audit content changes too.
create trigger topics_audit        after insert or update or delete on public.topics        for each row execute function public.audit_row_change();
create trigger content_items_audit after insert or update or delete on public.content_items for each row execute function public.audit_row_change();
create trigger questions_audit     after insert or update or delete on public.questions     for each row execute function public.audit_row_change();
create trigger courses_audit       after insert or update or delete on public.courses       for each row execute function public.audit_row_change();

-- How complete each topic is against the brief's checklist:
-- both explanation levels, 2-3 worked examples, 15+ questions across all
-- difficulties, and common mistakes. Counts live content only.
create view public.topic_completeness
with (security_invoker = true) as
select
  t.id as topic_id,
  t.course_id,
  count(*) filter (where c.kind = 'explanation_first'    and c.status = 'live') as explanations_first,
  count(*) filter (where c.kind = 'explanation_revision' and c.status = 'live') as explanations_revision,
  count(*) filter (where c.kind = 'worked_example'       and c.status = 'live') as worked_examples,
  count(*) filter (where c.kind = 'common_mistake'       and c.status = 'live') as common_mistakes,
  (select count(*) from public.questions q where q.topic_id = t.id and q.status = 'live') as questions,
  (select count(*) from public.questions q where q.topic_id = t.id and q.status = 'live' and q.difficulty = 'easy') as questions_easy,
  (select count(*) from public.questions q where q.topic_id = t.id and q.status = 'live' and q.difficulty = 'medium') as questions_medium,
  (select count(*) from public.questions q where q.topic_id = t.id and q.status = 'live' and q.difficulty = 'exam') as questions_exam,
  (select count(*) from public.questions q where q.topic_id = t.id and q.status = 'in_review')
    + count(*) filter (where c.status = 'in_review') as awaiting_review
from public.topics t
left join public.content_items c on c.topic_id = t.id
group by t.id;

revoke all on public.topic_completeness from anon, authenticated;
grant select on public.topic_completeness to authenticated;  -- rows filtered by the admin-only RLS underneath

-- Names for the people who write and check content, shown in the admin screens.
alter table public.admins add column display_name text check (char_length(display_name) <= 80);
