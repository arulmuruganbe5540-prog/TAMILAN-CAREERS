#!/usr/bin/env python3
"""Build and validate a minimal encrypted Auth/Storage recovery snapshot."""

from __future__ import annotations

import argparse
import hashlib
import json
from datetime import datetime, timezone
from pathlib import Path

DATA_FILES = (
    "auth-users.json",
    "auth-identities.json",
    "storage-buckets.json",
    "storage-objects.json",
)
FORBIDDEN_AUTH_KEYS = {
    "confirmation_token", "recovery_token", "email_change_token_new",
    "email_change_token_current", "phone_change_token", "reauthentication_token",
    "refresh_token", "access_token", "provider_token", "provider_refresh_token",
    "session_token", "mfa_secret", "secret",
}


def read_array(path: Path) -> list:
    try:
        value = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        raise ValueError(f"Invalid JSON file: {path.name}") from exc
    if not isinstance(value, list):
        raise ValueError(f"{path.name} must contain a JSON array")
    return value


def reject_sensitive_keys(value, location="root") -> None:
    if isinstance(value, dict):
        for key, child in value.items():
            if key.lower() in FORBIDDEN_AUTH_KEYS:
                raise ValueError(f"Forbidden credential field in {location}: {key}")
            reject_sensitive_keys(child, f"{location}.{key}")
    elif isinstance(value, list):
        for index, child in enumerate(value):
            reject_sensitive_keys(child, f"{location}[{index}]")


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def build(directory: Path, project_ref: str) -> None:
    if not project_ref or not project_ref.replace("-", "").isalnum():
        raise ValueError("Invalid project reference")
    arrays = {name: read_array(directory / name) for name in DATA_FILES}
    for name, rows in arrays.items():
        reject_sensitive_keys(rows, name)
    if arrays["storage-objects.json"]:
        raise ValueError(
            "Storage objects exist; binary object export must be enabled before "
            "creating a complete Auth/Storage backup"
        )

    files = {name: sha256(directory / name) for name in DATA_FILES}
    manifest = {
        "format": "tamilan-careers-auth-storage-snapshot",
        "schema_version": 1,
        "project_ref": project_ref,
        "created_at": datetime.now(timezone.utc).isoformat(),
        "counts": {
            "auth_users": len(arrays["auth-users.json"]),
            "auth_identities": len(arrays["auth-identities.json"]),
            "storage_buckets": len(arrays["storage-buckets.json"]),
            "storage_objects": 0,
        },
        "files_sha256": files,
        "recovery_notes": [
            "Auth password hashes are included only in the encrypted payload.",
            "Sessions, refresh tokens, MFA secrets, OTPs, and provider tokens are excluded.",
            "Storage object inventory is empty; this snapshot does not contain object bytes.",
            "Restore/import into a hosted project is not performed by this workflow.",
        ],
    }
    (directory / "manifest.json").write_text(
        json.dumps(manifest, indent=2, sort_keys=True) + "\n", encoding="utf-8"
    )


def validate(directory: Path, expected_project_ref: str | None = None) -> dict:
    expected = set(DATA_FILES) | {"manifest.json"}
    actual = {path.name for path in directory.iterdir() if path.is_file()}
    if actual != expected:
        raise ValueError("Snapshot contains missing or unexpected files")
    manifest = json.loads((directory / "manifest.json").read_text(encoding="utf-8"))
    if manifest.get("format") != "tamilan-careers-auth-storage-snapshot":
        raise ValueError("Unknown snapshot format")
    if manifest.get("schema_version") != 1:
        raise ValueError("Unsupported snapshot schema version")
    if expected_project_ref and manifest.get("project_ref") != expected_project_ref:
        raise ValueError("Snapshot project reference mismatch")
    arrays = {name: read_array(directory / name) for name in DATA_FILES}
    for name, rows in arrays.items():
        reject_sensitive_keys(rows, name)
        if manifest.get("files_sha256", {}).get(name) != sha256(directory / name):
            raise ValueError(f"Checksum mismatch: {name}")
    if arrays["storage-objects.json"]:
        raise ValueError("Storage object bytes are absent but object inventory is not empty")
    counts = manifest.get("counts", {})
    expected_counts = {
        "auth_users": len(arrays["auth-users.json"]),
        "auth_identities": len(arrays["auth-identities.json"]),
        "storage_buckets": len(arrays["storage-buckets.json"]),
        "storage_objects": 0,
    }
    if counts != expected_counts:
        raise ValueError("Snapshot manifest counts do not match payload")
    return manifest


def main() -> None:
    parser = argparse.ArgumentParser()
    sub = parser.add_subparsers(dest="command", required=True)
    build_parser = sub.add_parser("build")
    build_parser.add_argument("directory", type=Path)
    build_parser.add_argument("project_ref")
    validate_parser = sub.add_parser("validate")
    validate_parser.add_argument("directory", type=Path)
    validate_parser.add_argument("--project-ref")
    args = parser.parse_args()
    if args.command == "build":
        build(args.directory, args.project_ref)
    else:
        manifest = validate(args.directory, args.project_ref)
        print(
            "Snapshot verified: "
            f"users={manifest['counts']['auth_users']}, "
            f"identities={manifest['counts']['auth_identities']}, "
            f"buckets={manifest['counts']['storage_buckets']}, objects=0"
        )


if __name__ == "__main__":
    main()
