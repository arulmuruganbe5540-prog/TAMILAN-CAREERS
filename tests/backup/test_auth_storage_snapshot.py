import json
import tempfile
import unittest
from pathlib import Path

from auth_storage_snapshot import build, validate


class SnapshotTests(unittest.TestCase):
    def make_snapshot(self, root: Path, objects=None):
        values = {
            "auth-users.json": [{"id": "u1", "email": "private@example.test", "encrypted_password": "hash"}],
            "auth-identities.json": [{"id": "i1", "provider": "email", "provider_id": "u1"}],
            "storage-buckets.json": [{"id": "private-files", "public": False}],
            "storage-objects.json": objects or [],
        }
        for name, value in values.items():
            (root / name).write_text(json.dumps(value), encoding="utf-8")

    def test_build_and_validate_snapshot(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            self.make_snapshot(root)
            build(root, "qkmljuuusfjowexvybvy")
            manifest = validate(root, "qkmljuuusfjowexvybvy")
            self.assertEqual(manifest["counts"]["auth_users"], 1)
            self.assertEqual(manifest["counts"]["storage_buckets"], 1)

    def test_rejects_nonempty_storage_object_inventory(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            self.make_snapshot(root, [{"bucket_id": "private-files", "name": "a.pdf"}])
            with self.assertRaisesRegex(ValueError, "binary object export"):
                build(root, "qkmljuuusfjowexvybvy")

    def test_rejects_token_fields(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            self.make_snapshot(root)
            (root / "auth-identities.json").write_text(
                json.dumps([{"provider": "google", "provider_token": "must-not-export"}]),
                encoding="utf-8",
            )
            with self.assertRaisesRegex(ValueError, "Forbidden credential field"):
                build(root, "qkmljuuusfjowexvybvy")

    def test_detects_payload_tampering(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            self.make_snapshot(root)
            build(root, "qkmljuuusfjowexvybvy")
            (root / "storage-buckets.json").write_text("[]", encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "Checksum mismatch"):
                validate(root, "qkmljuuusfjowexvybvy")

    def test_rejects_project_mismatch(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            self.make_snapshot(root)
            build(root, "qkmljuuusfjowexvybvy")
            with self.assertRaisesRegex(ValueError, "reference mismatch"):
                validate(root, "another-project")


if __name__ == "__main__":
    unittest.main()
