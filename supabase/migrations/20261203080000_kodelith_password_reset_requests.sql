-- Kodelith Operator-issued password reset requests.
-- The table is service-role only; browser clients cannot read or modify reset PINs.
create table if not exists public.kodelith_password_reset_requests (
  id uuid primary key default gen_random_uuid(),
  username_key text not null,
  status text not null default 'pending'
    check (status in ('pending','pin_issued','completed','expired')),
  pin_hash text,
  expires_at timestamptz,
  attempts integer not null default 0 check (attempts between 0 and 5),
  created_at timestamptz not null default now(),
  issued_at timestamptz,
  used_at timestamptz
);

create index if not exists kodelith_password_reset_requests_status_created_idx
  on public.kodelith_password_reset_requests(status, created_at desc);

create index if not exists kodelith_password_reset_requests_username_idx
  on public.kodelith_password_reset_requests(username_key, created_at desc);

alter table public.kodelith_password_reset_requests enable row level security;
revoke all on public.kodelith_password_reset_requests from anon, authenticated;
grant all on public.kodelith_password_reset_requests to service_role;
