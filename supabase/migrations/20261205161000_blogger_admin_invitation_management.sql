create table if not exists public.blogger_admin_invitations (
 id uuid primary key default gen_random_uuid(),
 email text not null,
 invited_role text not null check (invited_role in ('admin','moderator')),
 invited_by uuid not null references auth.users(id) on delete restrict,
 invited_user_id uuid references auth.users(id) on delete set null,
 status text not null default 'pending' check (status in ('pending','accepted','cancelled')),
 expires_at timestamptz not null default (now()+interval '7 days'),
 accepted_at timestamptz,
 revoked_at timestamptz,
 updated_by uuid references auth.users(id) on delete set null,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index if not exists blogger_admin_invitations_status_created_idx on public.blogger_admin_invitations(status,created_at desc);
create index if not exists blogger_admin_invitations_user_role_idx on public.blogger_admin_invitations(invited_user_id,invited_role);
create unique index if not exists blogger_admin_invitations_pending_email_role_uidx on public.blogger_admin_invitations(lower(email),invited_role) where status='pending';
alter table public.blogger_admin_invitations enable row level security;
revoke all on table public.blogger_admin_invitations from public,anon,authenticated;
grant all on table public.blogger_admin_invitations to service_role;