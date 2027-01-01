create table public.pro_trial_codes (
 id uuid primary key default gen_random_uuid(),
 code_hash text unique not null,
 started_at timestamptz not null default clock_timestamp()
);
create index pro_trial_start on public.pro_trial_codes(started_at);
alter table public.pro_trial_codes enable row level security;
revoke all on public.pro_trial_codes from public,anon,authenticated;
grant select,insert,delete on public.pro_trial_codes to service_role;