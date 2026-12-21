-- Step 7: weekly reports. Each answered question records the topic's score
-- afterwards, so a report can show each topic's score before and after the week.
alter table public.question_attempts add column score_after smallint check (score_after between 0 and 100);
grant select (score_after) on public.question_attempts to authenticated;

create index weekly_reports_recipient on public.weekly_reports (recipient_account_id, week_start desc);
