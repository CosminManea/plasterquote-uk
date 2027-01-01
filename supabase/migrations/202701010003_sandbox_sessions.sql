create table public.pro_sandbox_sessions (
 session_id text primary key check (session_id like 'cs_test_%'),
 trial_id uuid not null references public.pro_trial_codes(id) on delete cascade,
 created_at timestamptz not null default now()
);
create index pro_sandbox_sessions_trial on public.pro_sandbox_sessions(trial_id,created_at desc);
alter table public.pro_sandbox_sessions enable row level security;
revoke all on public.pro_sandbox_sessions from public,anon,authenticated;
grant select,insert on public.pro_sandbox_sessions to service_role;