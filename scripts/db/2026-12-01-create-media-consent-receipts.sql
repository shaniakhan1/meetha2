-- Apply before shipping the matching app release. No backfilled or inferred consent.
begin;
create table if not exists public.media_consent_receipts (
  id bigint generated always as identity primary key,
  user_id bigint not null references public.users(id) on delete cascade,
  purpose text not null check (purpose in ('portrait_training', 'image_calibration')),
  consent_version text not null,
  accepted_at timestamptz not null default now()
);
alter table public.media_consent_receipts enable row level security;
revoke all on public.media_consent_receipts from public, anon, authenticated;
grant select, insert on public.media_consent_receipts to service_role;
grant usage on sequence public.media_consent_receipts_id_seq to service_role;
commit;
