import unittest

from prepare_restore_sql import filter_application_data, prepare_roles


class RestoreSqlPreparationTests(unittest.TestCase):
    def test_roles_are_created_idempotently_and_platform_role_is_skipped(self):
        source = (
            "CREATE ROLE anon;\\n"
            "ALTER ROLE anon WITH NOLOGIN;\\n"
            'CREATE ROLE "odd role";\\n'
            "CREATE ROLE supabase_realtime_admin;\\n"
            "GRANT anon TO postgres;\\n"
        )
        result = prepare_roles(source)
        self.assertIn("WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon')", result)
        self.assertIn(r"\\gexec", result)
        self.assertIn("ALTER ROLE anon WITH NOLOGIN;", result)
        self.assertIn("GRANT anon TO postgres;", result)
        self.assertIn("odd role", result)
        self.assertNotIn("CREATE ROLE supabase_realtime_admin", result)

    def test_data_filter_skips_only_platform_schemas_and_audit_log_entries(self):
        source = (
            "COPY public.jobs (id) FROM stdin;\\n1\\n\\.\\n"
            "COPY auth.users (id) FROM stdin;\\nsecret\\n\\.\\n"
            "COPY storage.objects (id) FROM stdin;\\nobject\\n\\.\\n"
            "COPY public.audit_log_entries (id) FROM stdin;\\nlog\\n\\.\\n"
            "COPY public.authentication_audit (id) FROM stdin;\\nkeep-auth-name\\n\\.\\n"
            "COPY public.storage_backup_events (id) FROM stdin;\\nkeep-storage-name\\n\\.\\n"
            "SELECT pg_catalog.setval('auth.users_id_seq'::regclass, 1, true);\\n"
            "SELECT pg_catalog.setval('storage.objects_id_seq'::regclass, 1, true);\\n"
            "SELECT pg_catalog.setval('public.jobs_id_seq'::regclass, 2, true);\\n"
        )
        result = filter_application_data(source)
        self.assertIn("COPY public.jobs", result)
        self.assertIn("COPY public.authentication_audit", result)
        self.assertIn("keep-auth-name", result)
        self.assertIn("COPY public.storage_backup_events", result)
        self.assertIn("keep-storage-name", result)
        self.assertIn("public.jobs_id_seq", result)
        self.assertNotIn("auth.users", result)
        self.assertNotIn("storage.objects", result)
        self.assertNotIn("audit_log_entries", result)

    def test_unterminated_skipped_copy_block_fails_closed(self):
        with self.assertRaisesRegex(ValueError, "terminator"):
            filter_application_data("COPY auth.users (id) FROM stdin;\\nrow\\n")


if __name__ == "__main__":
    unittest.main()
