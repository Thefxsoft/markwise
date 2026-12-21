-- Step 10: privacy tools.
-- When a learner or account is deleted, safeguarding flags are kept as a
-- record, cut off from the learner and transcript. Other flags go with the data.

alter table public.flags drop constraint flags_learner_id_fkey;
alter table public.flags drop constraint flags_lesson_id_fkey;
alter table public.flags
  add constraint flags_learner_id_fkey foreign key (learner_id) references public.learners(id) on delete set null,
  add constraint flags_lesson_id_fkey  foreign key (lesson_id)  references public.lessons(id)  on delete set null;

create or replace function public.drop_flags_with_learner() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.flags where learner_id = old.id and kind <> 'safeguarding';
  return old;
end $$;
create trigger learners_drop_flags before delete on public.learners for each row execute function public.drop_flags_with_learner();
revoke execute on function public.drop_flags_with_learner() from public, anon, authenticated;

-- Accounts whose data is due for deletion: 12 months after the subscription
-- ended, or 12 months after sign-up for accounts that never subscribed.
create or replace function public.accounts_due_for_deletion(p_limit int default 10) returns setof uuid
language sql stable security definer set search_path = '' as $$
  select a.id
  from public.accounts a
  left join public.subscriptions s on s.account_id = a.id
  where (s.id is null and a.created_at < now() - interval '12 months')
     or (s.status = 'canceled' and s.current_period_end < now() - interval '12 months')
  limit p_limit;
$$;
revoke execute on function public.accounts_due_for_deletion(int) from public, anon, authenticated;
