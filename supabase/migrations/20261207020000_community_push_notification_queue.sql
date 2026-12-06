-- Private queue for community browser push delivery.
-- No notification text or personal content is copied into this queue.
create table if not exists public.tc_push_notification_queue (
  id uuid primary key default gen_random_uuid(),
  notification_id uuid not null unique references public.tc_notifications(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  delivery_status text not null default 'pending'
    check (delivery_status in ('pending','processing','sent','failed','skipped')),
  attempt_count integer not null default 0 check (attempt_count >= 0 and attempt_count <= 12),
  next_attempt_at timestamptz not null default now(),
  locked_at timestamptz,
  sent_at timestamptz,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists tc_push_notification_queue_pending_idx
  on public.tc_push_notification_queue (next_attempt_at, created_at)
  where delivery_status in ('pending','failed');

alter table public.tc_push_notification_queue enable row level security;
revoke all on table public.tc_push_notification_queue from anon, authenticated;
grant select, insert, update, delete on table public.tc_push_notification_queue to service_role;

create or replace function private.tc_enqueue_push_notification()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if coalesce((select s.push_notifications
               from public.tc_chat_settings s
               where s.user_id = new.user_id), false) is not true then
    return new;
  end if;

  if private.tc_is_user_restricted(new.user_id) then
    return new;
  end if;

  if not exists (
    select 1 from public.tc_push_subscriptions ps
    where ps.user_id = new.user_id
  ) then
    return new;
  end if;

  insert into public.tc_push_notification_queue (notification_id, user_id)
  values (new.id, new.user_id)
  on conflict (notification_id) do nothing;

  return new;
end;
$$;

revoke all on function private.tc_enqueue_push_notification() from public, anon, authenticated;

drop trigger if exists tc_notifications_enqueue_push on public.tc_notifications;
create trigger tc_notifications_enqueue_push
after insert on public.tc_notifications
for each row execute function private.tc_enqueue_push_notification();

comment on table public.tc_push_notification_queue is
  'Private service-role queue for browser push dispatch. Contains no notification text or personal content; delivery remains inactive until a verified sender is deployed.';
