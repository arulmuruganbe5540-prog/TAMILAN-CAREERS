alter table public.tc_social_live_rooms
  drop constraint if exists tc_social_live_rooms_room_visibility_check;
alter table public.tc_social_live_rooms
  add constraint tc_social_live_rooms_room_visibility_check
  check (room_visibility = any (array['public'::text, 'members'::text, 'friends'::text, 'private'::text]));

drop policy if exists tc_social_live_rooms_read on public.tc_social_live_rooms;
create policy tc_social_live_rooms_read
  on public.tc_social_live_rooms
  for select
  to authenticated
  using (
    host_id = (select auth.uid())
    or room_visibility = 'public'
    or room_visibility = 'members'
    or (
      room_visibility = 'friends'
      and tc_chat_are_friends(host_id, (select auth.uid()))
    )
  );

grant select on table public.tc_social_live_rooms to anon;
drop policy if exists tc_social_live_rooms_public_guest_read on public.tc_social_live_rooms;
create policy tc_social_live_rooms_public_guest_read
  on public.tc_social_live_rooms
  for select
  to anon
  using (
    room_visibility = 'public'
    and status in ('scheduled', 'live')
  );
