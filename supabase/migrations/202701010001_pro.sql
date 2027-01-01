begin;
create table public.pro_accounts (
 user_id uuid primary key references auth.users(id) on delete cascade,
 started_at timestamptz not null default now(),
 stripe_customer text unique,
 checkout_id text
);
alter table public.pro_accounts enable row level security;
revoke all on table public.pro_accounts from public, anon, authenticated;
grant select, insert, update on public.pro_accounts to service_role;
commit;
