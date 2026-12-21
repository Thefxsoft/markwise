-- Step 8: review queues for safeguarding flags, reported mistakes and
-- teacher-review flags.

alter table public.flags
  add column due_at             timestamptz,
  add column reviewed_at        timestamptz,
  add column escalated_at       timestamptz,  -- safeguarding lead reminded that a flag is overdue
  add column parent_notified_at timestamptz;

create index flags_queue on public.flags (kind, status, due_at);

-- Working-day deadline: safeguarding within 1 working day, everything else
-- within 2 (reported mistakes are fixed within 2 working days). Weekends are
-- skipped; bank holidays are not (yet).
create or replace function public.add_working_days(p_from timestamptz, p_days int) returns timestamptz
language plpgsql immutable set search_path = '' as $$
declare
  t timestamptz := p_from;
  n int := 0;
begin
  while n < p_days loop
    t := t + interval '1 day';
    if extract(isodow from t at time zone 'Europe/London') < 6 then
      n := n + 1;
    end if;
  end loop;
  return t;
end $$;

create or replace function public.set_flag_due() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.due_at := public.add_working_days(coalesce(new.created_at, now()), case when new.kind = 'safeguarding' then 1 else 2 end);
  return new;
end $$;

create trigger flags_due before insert on public.flags for each row execute function public.set_flag_due();

-- Reviewing stamps the time; reopening clears it.
create or replace function public.stamp_flag_review() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.status in ('resolved', 'dismissed') and old.status not in ('resolved', 'dismissed') then
    new.reviewed_at := now();
    new.reviewer_id := coalesce(new.reviewer_id, auth.uid());
  elsif new.status in ('open', 'in_review') then
    new.reviewed_at := null;
  end if;
  -- Closing a flag needs a note, so the record says what was done.
  if new.status in ('resolved', 'dismissed') and coalesce(trim(new.notes), '') = '' then
    raise exception 'Add a note saying what was done before closing this flag.';
  end if;
  return new;
end $$;

create trigger flags_review before update on public.flags for each row execute function public.stamp_flag_review();

revoke execute on function public.set_flag_due(), public.stamp_flag_review() from public, anon, authenticated;
