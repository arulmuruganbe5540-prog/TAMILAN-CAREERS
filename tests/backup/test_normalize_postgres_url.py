import unittest
from normalize_postgres_url import normalize_database_url


class NormalizePostgresUrlTests(unittest.TestCase):
    def test_encodes_raw_at_sign_in_password(self):
        value = "postgresql://postgres.project:pass@word@aws-0.pooler.supabase.com:6543/postgres?sslmode=require"
        result = normalize_database_url(value)
        self.assertEqual(
            result,
            "postgresql://postgres.project:pass%40word@aws-0.pooler.supabase.com:6543/postgres?sslmode=require",
        )

    def test_preserves_already_encoded_password(self):
        value = "postgresql://postgres.project:pass%40word@aws-0.pooler.supabase.com:6543/postgres"
        self.assertEqual(
            normalize_database_url(value),
            "postgresql://postgres.project:pass%40word@aws-0.pooler.supabase.com:6543/postgres",
        )

    def test_encodes_reserved_password_characters(self):
        value = "postgresql://postgres.project:p@ss:#?/word@db.example.com:5432/postgres"
        result = normalize_database_url(value)
        self.assertIn("p%40ss%3A%23%3F%2Fword@", result)
        self.assertEqual(result.split("@", 1)[1], "db.example.com:5432/postgres")

    def test_rejects_missing_password_or_host(self):
        for value in (
            "postgresql://postgres@db.example.com/postgres",
            "postgresql://postgres:password@/postgres",
            "https://user:password@db.example.com/postgres",
        ):
            with self.subTest(value=value), self.assertRaises(ValueError):
                normalize_database_url(value)


    def test_encodes_reserved_username_characters(self):
        value = "postgresql://post:gres.project:password@aws-0.pooler.supabase.com:6543/postgres"
        self.assertEqual(
            normalize_database_url(value),
            "postgresql://post%3Agres.project:password@aws-0.pooler.supabase.com:6543/postgres",
        )

    def test_rejects_invalid_port_and_fragment(self):
        for value in (
            "postgresql://postgres:password@db.example.com:70000/postgres",
            "postgresql://postgres:password@db.example.com/postgres#unexpected",
        ):
            with self.subTest(value=value), self.assertRaises(ValueError):
                normalize_database_url(value)

    def test_rejects_missing_database_path(self):
        with self.assertRaises(ValueError):
            normalize_database_url("postgresql://postgres:password@db.example.com")


if __name__ == "__main__":
    unittest.main()

    def test_encodes_reserved_username_characters(self):
        value = "postgresql://post:gres.project:password@aws-0.pooler.supabase.com:6543/postgres"
        self.assertEqual(
            normalize_database_url(value),
            "postgresql://post%3Agres.project:password@aws-0.pooler.supabase.com:6543/postgres",
        )

    def test_rejects_invalid_port_and_fragment(self):
        for value in (
            "postgresql://postgres:password@db.example.com:70000/postgres",
            "postgresql://postgres:password@db.example.com/postgres#unexpected",
        ):
            with self.subTest(value=value), self.assertRaises(ValueError):
                normalize_database_url(value)

    def test_rejects_missing_database_path(self):
        with self.assertRaises(ValueError):
            normalize_database_url("postgresql://postgres:password@db.example.com")

