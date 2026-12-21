-- Step 9: subscriptions through Apple and Google (via RevenueCat) instead of
-- Stripe. One row per account holds its current state, recomputed from
-- RevenueCat whenever anything changes. Only the server writes it.

alter table public.accounts drop column if exists stripe_customer_id;

delete from public.subscriptions;  -- nothing real has been stored yet
alter table public.subscriptions
  drop column stripe_subscription_id,
  drop column voice_minutes_used,
  add column store            text check (store in ('app_store', 'play_store', 'test')),
  add column product_id       text,
  add column extra_children   smallint not null default 0 check (extra_children between 0 and 3),
  add column synced_at        timestamptz not null default now(),
  add constraint subscriptions_one_per_account unique (account_id);

-- Voice minutes are counted per calendar month (UK time) from lessons.
-- Top-ups add to the month they are bought in.
create table public.voice_topups (
  id                    uuid primary key default gen_random_uuid(),
  account_id            uuid not null references public.accounts(id) on delete cascade,
  minutes               integer not null check (minutes > 0),
  store_transaction_id  text not null unique,
  purchased_at          timestamptz not null,
  created_at            timestamptz not null default now()
);
create index on public.voice_topups (account_id, purchased_at);

alter table public.voice_topups enable row level security;
alter table public.voice_topups force row level security;
revoke all on public.voice_topups from anon, authenticated;
grant select on public.voice_topups to authenticated;
create policy topups_read on public.voice_topups for select to authenticated using (account_id = auth.uid() or public.is_admin());

-- Seconds of voice used this month by every learner on an account.
create or replace function public.voice_seconds_this_month(p_account_id uuid) returns bigint
language sql stable security definer set search_path = '' as $$
  select coalesce(sum(l.voice_seconds), 0)
  from public.lessons l
  join public.learners le on le.id = l.learner_id
  where le.account_id = p_account_id
    and l.created_at >= (date_trunc('month', now() at time zone 'Europe/London') at time zone 'Europe/London');
$$;
revoke execute on function public.voice_seconds_this_month(uuid) from public, anon, authenticated;
