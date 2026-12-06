-- Keep the email preference API least-privilege while allowing the delivery worker to read opted-in recipients.
begin;
revoke all privileges on table public.tc_email_notification_preferences from anon, authenticated, service_role;
grant select, insert, update on table public.tc_email_notification_preferences to authenticated;
grant select on table public.tc_email_notification_preferences to service_role;
commit;
