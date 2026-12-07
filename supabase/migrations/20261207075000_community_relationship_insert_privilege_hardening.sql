-- Prevent clients from forging accepted friendships or pre-approved group requests.
-- Direct-message threads and membership rows are created only by the guarded RPC.
begin;

revoke insert on table public.tc_chat_friend_requests from authenticated;
grant insert (sender_id, receiver_id) on table public.tc_chat_friend_requests to authenticated;

revoke insert on table public.tc_social_group_join_requests from authenticated;
grant insert (group_id, user_id) on table public.tc_social_group_join_requests to authenticated;

revoke insert on table public.tc_chat_threads from authenticated;
revoke insert on table public.tc_chat_members from authenticated;

commit;
