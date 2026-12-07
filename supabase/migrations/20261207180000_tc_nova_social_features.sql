create table if not exists public.tc_social_saved_posts (user_id uuid not null references auth.users(id) on delete cascade, post_id uuid not null references public.tc_social_posts(id) on delete cascade, created_at timestamptz not null default now(), primary key(user_id,post_id));
create table if not exists public.tc_social_pages (id uuid primary key default gen_random_uuid(), owner_id uuid not null references auth.users(id) on delete cascade, name text not null check(char_length(name) between 2 and 80), username text not null unique check(username ~ '^[a-z0-9][a-z0-9._-]{2,39}$'), category text not null default 'Community', about text not null default '' check(char_length(about)<=1000), website text, avatar_url text, cover_url text, created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create table if not exists public.tc_social_page_members (page_id uuid not null references public.tc_social_pages(id) on delete cascade, user_id uuid not null references auth.users(id) on delete cascade, role text not null default 'follower' check(role in ('owner','admin','editor','follower')), created_at timestamptz not null default now(), primary key(page_id,user_id));
create table if not exists public.tc_social_events (id uuid primary key default gen_random_uuid(), host_id uuid not null references auth.users(id) on delete cascade, page_id uuid references public.tc_social_pages(id) on delete set null, title text not null check(char_length(title) between 3 and 120), description text not null default '' check(char_length(description)<=3000), location text not null default '' check(char_length(location)<=240), starts_at timestamptz not null, ends_at timestamptz, visibility text not null default 'public' check(visibility in ('public','members','friends')), cover_url text, created_at timestamptz not null default now(), updated_at timestamptz not null default now(), check(ends_at is null or ends_at>=starts_at));
create table if not exists public.tc_social_event_responses (event_id uuid not null references public.tc_social_events(id) on delete cascade, user_id uuid not null references auth.users(id) on delete cascade, response text not null check(response in ('going','interested','not_going')), updated_at timestamptz not null default now(), primary key(event_id,user_id));
create table if not exists public.tc_social_stories (id uuid primary key default gen_random_uuid(), author_id uuid not null references auth.users(id) on delete cascade, media_url text not null, caption text not null default '' check(char_length(caption)<=300), visibility text not null default 'friends' check(visibility in ('public','members','friends')), expires_at timestamptz not null default(now()+interval '24 hours'), created_at timestamptz not null default now());
create index if not exists tc_social_saved_posts_user_created_idx on public.tc_social_saved_posts(user_id,created_at desc);
create index if not exists tc_social_pages_owner_idx on public.tc_social_pages(owner_id);
create index if not exists tc_social_page_members_user_idx on public.tc_social_page_members(user_id);
create index if not exists tc_social_events_starts_idx on public.tc_social_events(starts_at);
create index if not exists tc_social_event_responses_user_idx on public.tc_social_event_responses(user_id);
create index if not exists tc_social_stories_expiry_idx on public.tc_social_stories(expires_at);
alter table public.tc_social_saved_posts enable row level security;
alter table public.tc_social_pages enable row level security;
alter table public.tc_social_page_members enable row level security;
alter table public.tc_social_events enable row level security;
alter table public.tc_social_event_responses enable row level security;
alter table public.tc_social_stories enable row level security;
drop policy if exists tc_social_saved_posts_owner_select on public.tc_social_saved_posts;
create policy tc_social_saved_posts_owner_select on public.tc_social_saved_posts for select to authenticated using((select auth.uid())=user_id);
drop policy if exists tc_social_saved_posts_owner_insert on public.tc_social_saved_posts;
create policy tc_social_saved_posts_owner_insert on public.tc_social_saved_posts for insert to authenticated with check((select auth.uid())=user_id);
drop policy if exists tc_social_saved_posts_owner_delete on public.tc_social_saved_posts;
create policy tc_social_saved_posts_owner_delete on public.tc_social_saved_posts for delete to authenticated using((select auth.uid())=user_id);
drop policy if exists tc_social_pages_public_read on public.tc_social_pages;
create policy tc_social_pages_public_read on public.tc_social_pages for select to anon,authenticated using(true);
drop policy if exists tc_social_pages_owner_insert on public.tc_social_pages;
create policy tc_social_pages_owner_insert on public.tc_social_pages for insert to authenticated with check((select auth.uid())=owner_id);
drop policy if exists tc_social_pages_owner_update on public.tc_social_pages;
create policy tc_social_pages_owner_update on public.tc_social_pages for update to authenticated using((select auth.uid())=owner_id) with check((select auth.uid())=owner_id);
drop policy if exists tc_social_pages_owner_delete on public.tc_social_pages;
create policy tc_social_pages_owner_delete on public.tc_social_pages for delete to authenticated using((select auth.uid())=owner_id);
drop policy if exists tc_social_page_members_read on public.tc_social_page_members;
create policy tc_social_page_members_read on public.tc_social_page_members for select to authenticated using(user_id=(select auth.uid()) or exists(select 1 from public.tc_social_pages p where p.id=page_id and p.owner_id=(select auth.uid())));
drop policy if exists tc_social_page_members_self_insert on public.tc_social_page_members;
create policy tc_social_page_members_self_insert on public.tc_social_page_members for insert to authenticated with check(user_id=(select auth.uid()) and ((role='follower' and exists(select 1 from public.tc_social_pages p where p.id=page_id)) or (role='owner' and exists(select 1 from public.tc_social_pages p where p.id=page_id and p.owner_id=(select auth.uid())))));
drop policy if exists tc_social_page_members_self_delete on public.tc_social_page_members;
create policy tc_social_page_members_self_delete on public.tc_social_page_members for delete to authenticated using(user_id=(select auth.uid()) and role<>'owner');
drop policy if exists tc_social_events_read on public.tc_social_events;
create policy tc_social_events_read on public.tc_social_events for select to anon,authenticated using(visibility='public' or host_id=(select auth.uid()) or (visibility='members' and (select auth.uid()) is not null) or (visibility='friends' and (select auth.uid()) is not null and private.tc_chat_are_friends(host_id,(select auth.uid()))));
drop policy if exists tc_social_events_insert on public.tc_social_events;
create policy tc_social_events_insert on public.tc_social_events for insert to authenticated with check(host_id=(select auth.uid()));
drop policy if exists tc_social_events_update on public.tc_social_events;
create policy tc_social_events_update on public.tc_social_events for update to authenticated using(host_id=(select auth.uid())) with check(host_id=(select auth.uid()));
drop policy if exists tc_social_events_delete on public.tc_social_events;
create policy tc_social_events_delete on public.tc_social_events for delete to authenticated using(host_id=(select auth.uid()));
drop policy if exists tc_social_event_responses_read on public.tc_social_event_responses;
create policy tc_social_event_responses_read on public.tc_social_event_responses for select to authenticated using(user_id=(select auth.uid()) or exists(select 1 from public.tc_social_events e where e.id=event_id and e.host_id=(select auth.uid())));
drop policy if exists tc_social_event_responses_insert on public.tc_social_event_responses;
create policy tc_social_event_responses_insert on public.tc_social_event_responses for insert to authenticated with check(user_id=(select auth.uid()) and exists(select 1 from public.tc_social_events e where e.id=event_id));
drop policy if exists tc_social_event_responses_update on public.tc_social_event_responses;
create policy tc_social_event_responses_update on public.tc_social_event_responses for update to authenticated using(user_id=(select auth.uid())) with check(user_id=(select auth.uid()));
drop policy if exists tc_social_event_responses_delete on public.tc_social_event_responses;
create policy tc_social_event_responses_delete on public.tc_social_event_responses for delete to authenticated using(user_id=(select auth.uid()));
drop policy if exists tc_social_stories_public_read on public.tc_social_stories;
create policy tc_social_stories_public_read on public.tc_social_stories for select to anon,authenticated using(expires_at>now() and (visibility='public' or author_id=(select auth.uid()) or (visibility='members' and (select auth.uid()) is not null) or (visibility='friends' and (select auth.uid()) is not null and private.tc_chat_are_friends(author_id,(select auth.uid())))));
drop policy if exists tc_social_stories_owner_insert on public.tc_social_stories;
create policy tc_social_stories_owner_insert on public.tc_social_stories for insert to authenticated with check(author_id=(select auth.uid()) and expires_at<=now()+interval '25 hours' and expires_at>now());
drop policy if exists tc_social_stories_owner_delete on public.tc_social_stories;
create policy tc_social_stories_owner_delete on public.tc_social_stories for delete to authenticated using(author_id=(select auth.uid()));
grant select,insert,delete on public.tc_social_saved_posts to authenticated;
grant select,insert,update,delete on public.tc_social_pages to authenticated;
grant select,insert,delete on public.tc_social_page_members to authenticated;
grant select,insert,update,delete on public.tc_social_events to authenticated;
grant select,insert,update,delete on public.tc_social_event_responses to authenticated;
grant select,insert,delete on public.tc_social_stories to authenticated;
grant select on public.tc_social_pages,public.tc_social_events,public.tc_social_stories to anon;

-- Page posts are owned and moderated by Page administrators.
alter table public.tc_social_posts add column if not exists page_id uuid references public.tc_social_pages(id) on delete cascade;
create index if not exists tc_social_posts_page_created_idx on public.tc_social_posts(page_id,created_at desc) where page_id is not null;
drop policy if exists tc_social_posts_create on public.tc_social_posts;
create policy tc_social_posts_create on public.tc_social_posts for insert to authenticated with check (
  author_id=(select auth.uid()) and (
    (group_id is null and page_id is null) or
    (group_id is not null and private.tc_chat_is_group_member(group_id,(select auth.uid()))) or
    (page_id is not null and exists(select 1 from public.tc_social_page_members m where m.page_id=tc_social_posts.page_id and m.user_id=(select auth.uid()) and m.role in ('owner','admin','editor')))
  )
);
drop policy if exists tc_social_posts_update on public.tc_social_posts;
create policy tc_social_posts_update on public.tc_social_posts for update to authenticated using (
  author_id=(select auth.uid()) or
  (group_id is not null and private.tc_chat_is_group_admin(group_id,(select auth.uid()))) or
  (page_id is not null and exists(select 1 from public.tc_social_page_members m where m.page_id=tc_social_posts.page_id and m.user_id=(select auth.uid()) and m.role in ('owner','admin','editor')))
) with check (
  author_id=(select auth.uid()) or
  (group_id is not null and private.tc_chat_is_group_admin(group_id,(select auth.uid()))) or
  (page_id is not null and exists(select 1 from public.tc_social_page_members m where m.page_id=tc_social_posts.page_id and m.user_id=(select auth.uid()) and m.role in ('owner','admin','editor')))
);
drop policy if exists tc_social_posts_delete on public.tc_social_posts;
create policy tc_social_posts_delete on public.tc_social_posts for delete to authenticated using (
  author_id=(select auth.uid()) or
  (group_id is not null and private.tc_chat_is_group_admin(group_id,(select auth.uid()))) or
  (page_id is not null and exists(select 1 from public.tc_social_page_members m where m.page_id=tc_social_posts.page_id and m.user_id=(select auth.uid()) and m.role in ('owner','admin','editor')))
);


-- Apply member messaging and friend-request privacy preferences in RLS.
create or replace function private.tc_chat_can_access_thread(p_thread_id uuid, p_user_id uuid)
returns boolean language sql stable security definer set search_path = '' as $function$
  select auth.uid() = p_user_id and not private.tc_is_user_restricted(p_user_id)
  and exists (
    select 1 from public.tc_chat_threads t
    join public.tc_chat_members mine on mine.thread_id=t.id and mine.user_id=p_user_id
    where t.id=p_thread_id and (
      t.thread_type='group' or exists (
        select 1 from public.tc_chat_members peer
        where peer.thread_id=t.id and peer.user_id<>p_user_id
          and not exists(select 1 from public.tc_chat_blocks b where (b.blocker_id=p_user_id and b.blocked_id=peer.user_id) or (b.blocker_id=peer.user_id and b.blocked_id=p_user_id))
          and (private.tc_chat_are_friends(p_user_id,peer.user_id) or coalesce((select s.allow_messages from public.tc_chat_settings s where s.user_id=peer.user_id),'friends')='everyone')
      )
    )
  );
$function$;
drop policy if exists tc_chat_friend_requests_send_self on public.tc_chat_friend_requests;
create policy tc_chat_friend_requests_send_self on public.tc_chat_friend_requests for insert to authenticated with check (
  tc_chat_friend_requests.sender_id=(select auth.uid())
  and not exists(select 1 from public.tc_chat_blocks b where (b.blocker_id=tc_chat_friend_requests.sender_id and b.blocked_id=tc_chat_friend_requests.receiver_id) or (b.blocker_id=tc_chat_friend_requests.receiver_id and b.blocked_id=tc_chat_friend_requests.sender_id))
  and coalesce((select s.allow_friend_requests from public.tc_chat_settings s where s.user_id=tc_chat_friend_requests.receiver_id),'everyone') <> 'nobody'
  and (
    coalesce((select s.allow_friend_requests from public.tc_chat_settings s where s.user_id=tc_chat_friend_requests.receiver_id),'everyone') <> 'friends_of_friends'
    or exists(select 1 from public.tc_chat_friend_requests f join public.tc_chat_friend_requests mutual on mutual.status='accepted' and ((mutual.sender_id=tc_chat_friend_requests.receiver_id and mutual.receiver_id=case when f.sender_id=tc_chat_friend_requests.sender_id then f.receiver_id else f.sender_id end) or (mutual.receiver_id=tc_chat_friend_requests.receiver_id and mutual.sender_id=case when f.sender_id=tc_chat_friend_requests.sender_id then f.receiver_id else f.sender_id end)) where f.status='accepted' and ((f.sender_id=tc_chat_friend_requests.sender_id and f.receiver_id<>tc_chat_friend_requests.receiver_id) or (f.receiver_id=tc_chat_friend_requests.sender_id and f.sender_id<>tc_chat_friend_requests.receiver_id)))
  )
);


-- Moderated community Marketplace: only approved listings are public.
create table if not exists public.tc_social_marketplace_listings (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid not null references auth.users(id) on delete cascade,
  title text not null check(char_length(title) between 3 and 100),
  description text not null check(char_length(description) between 10 and 2000),
  category text not null check(category in ('Books','Electronics','Home and furniture','Clothing','Education','Services','Other')),
  price_inr numeric(12,2) not null check(price_inr >= 0 and price_inr <= 10000000),
  condition text not null check(condition in ('new','like_new','good','fair','service')),
  location text not null default '' check(char_length(location)<=160),
  image_url text,
  status text not null default 'pending_review' check(status in ('pending_review','active','sold','removed','rejected')),
  moderation_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists tc_social_marketplace_public_idx on public.tc_social_marketplace_listings(status,created_at desc);
create index if not exists tc_social_marketplace_seller_idx on public.tc_social_marketplace_listings(seller_id,created_at desc);
alter table public.tc_social_marketplace_listings enable row level security;
drop policy if exists tc_social_marketplace_read on public.tc_social_marketplace_listings;
create policy tc_social_marketplace_read on public.tc_social_marketplace_listings for select to anon,authenticated using(status='active' or seller_id=(select auth.uid()) or ((select auth.uid()) is not null and private.is_super_admin()));
drop policy if exists tc_social_marketplace_insert on public.tc_social_marketplace_listings;
create policy tc_social_marketplace_insert on public.tc_social_marketplace_listings for insert to authenticated with check(seller_id=(select auth.uid()) and status='pending_review');
drop policy if exists tc_social_marketplace_owner_update on public.tc_social_marketplace_listings;
create policy tc_social_marketplace_owner_update on public.tc_social_marketplace_listings for update to authenticated using(seller_id=(select auth.uid()) and status in ('pending_review','active')) with check(seller_id=(select auth.uid()) and status in ('pending_review','sold','removed'));
drop policy if exists tc_social_marketplace_admin_update on public.tc_social_marketplace_listings;
create policy tc_social_marketplace_admin_update on public.tc_social_marketplace_listings for update to authenticated using(private.is_super_admin()) with check(private.is_super_admin());
drop policy if exists tc_social_marketplace_owner_delete on public.tc_social_marketplace_listings;
create policy tc_social_marketplace_owner_delete on public.tc_social_marketplace_listings for delete to authenticated using(seller_id=(select auth.uid()) and status in ('pending_review','rejected','removed'));
grant select on public.tc_social_marketplace_listings to anon,authenticated;
grant insert,update,delete on public.tc_social_marketplace_listings to authenticated;
alter table public.tc_chat_reports drop constraint if exists tc_chat_reports_target_type_check;
alter table public.tc_chat_reports add constraint tc_chat_reports_target_type_check check(target_type = any(array['user','message','post','comment','group','marketplace_listing']::text[]));


-- The direct-chat creation RPC must honor the recipient's allow_messages setting.
create or replace function private.tc_chat_start_direct(p_other_user_id uuid)
returns uuid language plpgsql security definer set search_path = '' as $function$
declare
  v_uid uuid := auth.uid();
  v_thread_id uuid;
  v_message_policy text;
  v_are_friends boolean;
begin
  if v_uid is null then raise exception 'Authentication required'; end if;
  if p_other_user_id is null or p_other_user_id=v_uid then raise exception 'Choose another member'; end if;
  if private.tc_is_user_restricted(v_uid) then raise exception 'Community messaging is restricted for this account'; end if;
  if private.tc_is_user_restricted(p_other_user_id) then raise exception 'This member is unavailable for messaging'; end if;
  if exists(select 1 from public.tc_chat_blocks b where (b.blocker_id=v_uid and b.blocked_id=p_other_user_id) or (b.blocker_id=p_other_user_id and b.blocked_id=v_uid)) then raise exception 'Messaging is unavailable'; end if;
  select coalesce(s.allow_messages,'friends') into v_message_policy from public.tc_chat_settings s where s.user_id=p_other_user_id;
  if v_message_policy is null then v_message_policy:='friends'; end if;
  if v_message_policy='nobody' then raise exception 'This member does not accept messages'; end if;
  select exists(select 1 from public.tc_chat_friend_requests f where f.status='accepted' and ((f.sender_id=v_uid and f.receiver_id=p_other_user_id) or (f.sender_id=p_other_user_id and f.receiver_id=v_uid))) into v_are_friends;
  if not v_are_friends and v_message_policy<>'everyone' then raise exception 'You can message accepted friends only'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(least(v_uid::text,p_other_user_id::text)||':'||greatest(v_uid::text,p_other_user_id::text),0));
  select t.id into v_thread_id from public.tc_chat_threads t join public.tc_chat_members a on a.thread_id=t.id and a.user_id=v_uid join public.tc_chat_members b on b.thread_id=t.id and b.user_id=p_other_user_id where t.thread_type='direct' limit 1;
  if v_thread_id is null then
    insert into public.tc_chat_threads(thread_type,created_by) values('direct',v_uid) returning id into v_thread_id;
    insert into public.tc_chat_members(thread_id,user_id,member_role) values(v_thread_id,v_uid,'owner'),(v_thread_id,p_other_user_id,'member');
  end if;
  return v_thread_id;
end;
$function$;


-- A block must hide both members' public profiles and posts from one another.
drop policy if exists tc_social_posts_read on public.tc_social_posts;
create policy tc_social_posts_read on public.tc_social_posts for select to authenticated using (
  author_id=(select auth.uid()) or (
    not exists(select 1 from public.tc_chat_blocks b where (b.blocker_id=(select auth.uid()) and b.blocked_id=author_id) or (b.blocker_id=author_id and b.blocked_id=(select auth.uid())))
    and ((group_id is not null and private.tc_chat_is_group_member(group_id,(select auth.uid())))
      or (group_id is null and (post_visibility=any(array['public','members']::text[]) or (post_visibility='friends' and private.tc_chat_are_friends(author_id,(select auth.uid()))))))
  )
);
drop policy if exists tc_chat_profiles_read_privacy on public.tc_chat_profiles;
create policy tc_chat_profiles_read_privacy on public.tc_chat_profiles for select to authenticated using (
  user_id=(select auth.uid()) or (
    visible is true
    and not exists(select 1 from public.tc_chat_blocks b where (b.blocker_id=(select auth.uid()) and b.blocked_id=user_id) or (b.blocker_id=user_id and b.blocked_id=(select auth.uid())))
    and (profile_visibility=any(array['public','members']::text[]) or (profile_visibility='friends' and private.tc_chat_are_friends(user_id,(select auth.uid()))))
  )
);


-- Locked profiles also hide personal feed posts from non-friends and guests.
drop policy if exists tc_social_posts_public_guest_read on public.tc_social_posts;
create policy tc_social_posts_public_guest_read on public.tc_social_posts for select to anon using (
  group_id is null and post_visibility='public' and (page_id is not null or exists(select 1 from public.tc_chat_profiles p where p.user_id=author_id and p.visible is true and p.profile_visibility='public'))
);
drop policy if exists tc_social_posts_read on public.tc_social_posts;
create policy tc_social_posts_read on public.tc_social_posts for select to authenticated using (
  author_id=(select auth.uid()) or (
    not exists(select 1 from public.tc_chat_blocks b where (b.blocker_id=(select auth.uid()) and b.blocked_id=author_id) or (b.blocker_id=author_id and b.blocked_id=(select auth.uid())))
    and (
      (group_id is not null and private.tc_chat_is_group_member(group_id,(select auth.uid())))
      or (group_id is null and (page_id is not null or exists(select 1 from public.tc_chat_profiles p where p.user_id=author_id and p.visible is true and (p.profile_visibility='public' or (p.profile_visibility='members' and (select auth.uid()) is not null) or (p.profile_visibility='friends' and private.tc_chat_are_friends(author_id,(select auth.uid()))))))
        and (post_visibility='public' or (post_visibility='members' and (select auth.uid()) is not null) or (post_visibility='friends' and private.tc_chat_are_friends(author_id,(select auth.uid())))))
    )
  )
);
