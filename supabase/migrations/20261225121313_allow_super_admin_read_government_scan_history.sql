-- Expose scan diagnostics only to the authenticated Super Admin.
CREATE POLICY government_notice_source_scan_history_super_admin_read
ON public.government_notice_source_scan_history
FOR SELECT TO authenticated
USING (public.tc_is_super_admin());
