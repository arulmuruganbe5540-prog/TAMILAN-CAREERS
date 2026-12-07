-- Prevent clients from forging accepted friendships or pre-approved group requests.
-- Group join requests and direct-message threads/memberships are created only by guarded RPCs.
begin;

revoke insert on table public.tc_chat_friend_requests from authenticated;
grant insert (sender_id, receiver_id) on table public.tc_chat_friend_requests to authenticated;

revoke insert on table public.tc_social_group_join_requests from authenticated;
revoke insert (group_id, user_id) on table public.tc_social_group_join_requests from authenticated;

revoke insert on table public.tc_chat_threads from authenticated;
revoke insert on table public.tc_chat_members from authenticated;

commit;
