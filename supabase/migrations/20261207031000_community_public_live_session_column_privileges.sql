revoke select on table public.tc_social_live_rooms from anon;
grant select (id, title, topic, status, room_visibility, created_at)
  on table public.tc_social_live_rooms to anon;
