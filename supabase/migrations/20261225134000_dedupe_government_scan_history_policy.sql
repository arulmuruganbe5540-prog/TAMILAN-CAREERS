-- These two authenticated SELECT policies were identical. Keep the
-- original Super Admin read policy and remove the duplicate.
DROP POLICY IF EXISTS government_notice_source_scan_history_super_admin_read
ON public.government_notice_source_scan_history;
