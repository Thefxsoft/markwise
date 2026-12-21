-- Text-message reminders to the parent's phone (optional, off by default).
-- Only the account holder's own number; never a child's.
alter table public.accounts
  add column sms_phone     text check (sms_phone ~ '^\+44[0-9]{10}$'),
  add column sms_reminders boolean not null default false;
alter table public.accounts add constraint sms_needs_phone check (not sms_reminders or sms_phone is not null);
grant update (sms_phone, sms_reminders) on public.accounts to authenticated;
