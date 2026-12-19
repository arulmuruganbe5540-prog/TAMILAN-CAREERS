import io
import tarfile
import tempfile
import unittest
from pathlib import Path

from prepare_restore_sql import filter_application_data, prepare_roles, validate_backup_archive


class RestoreSqlPreparationTests(unittest.TestCase):
    def test_roles_are_created_idempotently_and_platform_role_is_skipped(self):
        source = (
            "CREATE ROLE anon;\n"
            "ALTER ROLE anon WITH NOLOGIN;\n"
            'CREATE ROLE "odd role";\n'
            "CREATE ROLE supabase_realtime_admin;\n"
            'GRANT SET ON PARAMETER "log_min_messages" TO "supabase_realtime_admin";\n'
            "GRANT anon TO postgres;\n"
        )
        result = prepare_roles(source)
        self.assertIn("WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon')", result)
        self.assertIn(r"\gexec", result)
        self.assertIn("ALTER ROLE anon WITH NOLOGIN;", result)
        self.assertIn("GRANT anon TO postgres;", result)
        self.assertIn("odd role", result)
        self.assertNotIn("CREATE ROLE supabase_realtime_admin", result)
        self.assertNotIn("GRANT SET ON PARAMETER", result)

    def test_data_filter_skips_only_platform_schemas_and_audit_log_entries(self):
        source = (
            "COPY public.jobs (id) FROM stdin;\n1\n\\.\n"
            "COPY auth.users (id) FROM stdin;\nsecret\n\\.\n"
            "COPY storage.objects (id) FROM stdin;\nobject\n\\.\n"
            "COPY public.audit_log_entries (id) FROM stdin;\nlog\n\\.\n"
            "COPY public.authentication_audit (id) FROM stdin;\nkeep-auth-name\n\\.\n"
            "COPY public.storage_backup_events (id) FROM stdin;\nkeep-storage-name\n\\.\n"
            "SELECT pg_catalog.setval('auth.users_id_seq'::regclass, 1, true);\n"
            "SELECT pg_catalog.setval('storage.objects_id_seq'::regclass, 1, true);\n"
            "SELECT pg_catalog.setval('public.jobs_id_seq'::regclass, 2, true);\n"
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


    def test_archive_validator_accepts_expected_dump_set(self):
        with tempfile.TemporaryDirectory() as directory:
            archive_path = Path(directory) / "backup.tar.gz"
            with tarfile.open(archive_path, "w:gz") as archive:
                root = tarfile.TarInfo("secure-backup/")
                root.type = tarfile.DIRTYPE
                archive.addfile(root)
                for name in ("roles.sql", "schema.sql", "data.sql"):
                    payload = b"-- valid sql dump\n"
                    info = tarfile.TarInfo(f"secure-backup/{name}")
                    info.size = len(payload)
                    archive.addfile(info, io.BytesIO(payload))
            validate_backup_archive(archive_path)

    def test_archive_validator_rejects_path_traversal(self):
        with tempfile.TemporaryDirectory() as directory:
            archive_path = Path(directory) / "unsafe.tar.gz"
            with tarfile.open(archive_path, "w:gz") as archive:
                payload = b"malicious"
                info = tarfile.TarInfo("../outside.txt")
                info.size = len(payload)
                archive.addfile(info, io.BytesIO(payload))
            with self.assertRaisesRegex(ValueError, "Unsafe path"):
                validate_backup_archive(archive_path)

    def test_archive_validator_rejects_unexpected_files(self):
        with tempfile.TemporaryDirectory() as directory:
            archive_path = Path(directory) / "extra.tar.gz"
            with tarfile.open(archive_path, "w:gz") as archive:
                for name in ("secure-backup/roles.sql", "secure-backup/schema.sql", "secure-backup/data.sql", "secure-backup/other.txt"):
                    payload = b"sql"
                    info = tarfile.TarInfo(name)
                    info.size = len(payload)
                    archive.addfile(info, io.BytesIO(payload))
            with self.assertRaisesRegex(ValueError, "Unexpected path"):
                validate_backup_archive(archive_path)

    def test_archive_validator_rejects_non_directory_root_and_empty_dump(self):
        with tempfile.TemporaryDirectory() as directory:
            archive_path = Path(directory) / "wrong-root.tar.gz"
            with tarfile.open(archive_path, "w:gz") as archive:
                root_payload = b"not a directory"
                root = tarfile.TarInfo("secure-backup")
                root.size = len(root_payload)
                archive.addfile(root, io.BytesIO(root_payload))
                for name in ("roles.sql", "schema.sql", "data.sql"):
                    payload = b"sql"
                    info = tarfile.TarInfo(f"secure-backup/{name}")
                    info.size = len(payload)
                    archive.addfile(info, io.BytesIO(payload))
            with self.assertRaisesRegex(ValueError, "root entry must be a directory"):
                validate_backup_archive(archive_path)

    def test_archive_validator_rejects_empty_sql_dump(self):
        with tempfile.TemporaryDirectory() as directory:
            archive_path = Path(directory) / "empty-dump.tar.gz"
            with tarfile.open(archive_path, "w:gz") as archive:
                root = tarfile.TarInfo("secure-backup")
                root.type = tarfile.DIRTYPE
                archive.addfile(root)
                for name in ("roles.sql", "schema.sql", "data.sql"):
                    payload = b"" if name == "schema.sql" else b"sql"
                    info = tarfile.TarInfo(f"secure-backup/{name}")
                    info.size = len(payload)
                    archive.addfile(info, io.BytesIO(payload))
            with self.assertRaisesRegex(ValueError, "Empty SQL dump"):
                validate_backup_archive(archive_path)

    def test_archive_validator_rejects_symlinks(self):
        with tempfile.TemporaryDirectory() as directory:
            archive_path = Path(directory) / "symlink.tar.gz"
            with tarfile.open(archive_path, "w:gz") as archive:
                root = tarfile.TarInfo("secure-backup")
                root.type = tarfile.DIRTYPE
                archive.addfile(root)
                for name in ("roles.sql", "schema.sql", "data.sql"):
                    info = tarfile.TarInfo(f"secure-backup/{name}")
                    info.type = tarfile.SYMTYPE
                    info.linkname = "../outside.sql"
                    archive.addfile(info)
            with self.assertRaisesRegex(ValueError, "Unsupported file type"):
                validate_backup_archive(archive_path)

    def test_archive_validator_rejects_duplicate_entries(self):
        with tempfile.TemporaryDirectory() as directory:
            archive_path = Path(directory) / "duplicate.tar.gz"
            with tarfile.open(archive_path, "w:gz") as archive:
                root = tarfile.TarInfo("secure-backup")
                root.type = tarfile.DIRTYPE
                archive.addfile(root)
                for name in ("roles.sql", "schema.sql", "data.sql", "data.sql"):
                    payload = b"sql"
                    info = tarfile.TarInfo(f"secure-backup/{name}")
                    info.size = len(payload)
                    archive.addfile(info, io.BytesIO(payload))
            with self.assertRaisesRegex(ValueError, "Duplicate path"):
                validate_backup_archive(archive_path)

    def test_unterminated_skipped_copy_block_fails_closed(self):
        with self.assertRaisesRegex(ValueError, "terminator"):
            filter_application_data("COPY auth.users (id) FROM stdin;\nrow\n")


if __name__ == "__main__":
    unittest.main()
