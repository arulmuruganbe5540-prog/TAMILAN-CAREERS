-- Keep Community settings accessible only to signed-in members through their own-row RLS policies.
-- Remove broad table privileges that are not needed by the browser client.
revoke all privileges on table public.tc_chat_settings from anon, authenticated;
grant select, insert, update on table public.tc_chat_settings to authenticated;
