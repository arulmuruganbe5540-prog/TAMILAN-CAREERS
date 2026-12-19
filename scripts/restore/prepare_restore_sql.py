#!/usr/bin/env python3
"""Prepare Supabase SQL dumps for an isolated application-schema restore rehearsal."""
from __future__ import annotations

import argparse
import re
import tarfile
from pathlib import Path, PurePosixPath

ROLE_CREATE = re.compile(r'^CREATE ROLE ("(?:[^"]|"")*"|[^;\s]+);\s*$')
COPY_HEADER = re.compile(
    r'^COPY\s+(?P<name>(?:"(?:[^"]|"")*"|[A-Za-z_][A-Za-z0-9_$]*)'
    r'(?:\.(?:"(?:[^"]|"")*"|[A-Za-z_][A-Za-z0-9_$]*))?)\s+\(',
    re.IGNORECASE,
)
SETVAL = re.compile(
    r"^SELECT\s+pg_catalog\.setval\('((?:[^']|'')*)'::regclass",
    re.IGNORECASE,
)


def unquote_identifier(value: str) -> str:
    if value.startswith('"') and value.endswith('"'):
        return value[1:-1].replace('""', '"')
    return value


def split_qualified_name(value: str) -> tuple[str, str]:
    parts = re.findall(r'"(?:[^"]|"")*"|[^.]+', value)
    if len(parts) == 1:
        return "public", unquote_identifier(parts[0])
    if len(parts) == 2:
        return unquote_identifier(parts[0]), unquote_identifier(parts[1])
    raise ValueError(f"Unsupported qualified SQL identifier: {value!r}")


def prepare_roles(source: str) -> str:
    output: list[str] = []
    for line in source.splitlines(keepends=True):
        # This grant targets a Supabase-managed role that is intentionally
        # absent from the isolated restore image. It is platform configuration,
        # not required to restore the application's schema or data.
        if re.match(
            r'^GRANT\s+SET\s+ON\s+PARAMETER\s+"log_min_messages"\s+TO\s+"supabase_realtime_admin";\s*$',
            line.strip(),
            re.IGNORECASE,
        ):
            continue
        match = ROLE_CREATE.match(line.rstrip("\r\n"))
        if not match:
            output.append(line)
            continue
        role_name = unquote_identifier(match.group(1))
        if role_name == "supabase_realtime_admin":
            continue
        literal = role_name.replace("'", "''")
        output.append(
            "SELECT format('CREATE ROLE %I', "
            f"'{literal}') WHERE NOT EXISTS "
            f"(SELECT 1 FROM pg_roles WHERE rolname = '{literal}')\n"
            + r"\gexec" + "\n"
        )
    return "".join(output)


def should_skip_copy(header: str) -> bool:
    match = COPY_HEADER.match(header)
    if not match:
        return False
    schema, table = split_qualified_name(match.group("name"))
    return schema in {"auth", "storage"} or table == "audit_log_entries"


def should_skip_setval(line: str) -> bool:
    match = SETVAL.match(line)
    if not match:
        return False
    sequence_name = match.group(1).replace("''", "'")
    schema, _sequence = split_qualified_name(sequence_name)
    return schema in {"auth", "storage"}


def filter_application_data(source: str) -> str:
    output: list[str] = []
    skipping_copy = False
    for line in source.splitlines(keepends=True):
        if not skipping_copy and line.startswith("COPY "):
            skipping_copy = should_skip_copy(line)
            if skipping_copy:
                continue
        if skipping_copy:
            if line.rstrip("\r\n") == r"\.":
                skipping_copy = False
            continue
        if should_skip_setval(line):
            continue
        output.append(line)
    if skipping_copy:
        raise ValueError("SQL dump ended before a skipped COPY block terminator (\\.).")
    return "".join(output)


def validate_backup_archive(archive_path: Path) -> None:
    expected = {
        "secure-backup",
        "secure-backup/roles.sql",
        "secure-backup/schema.sql",
        "secure-backup/data.sql",
    }
    seen: set[str] = set()
    with tarfile.open(archive_path, "r:gz") as archive:
        for member in archive.getmembers():
            path = PurePosixPath(member.name)
            if path.is_absolute() or ".." in path.parts:
                raise ValueError(f"Unsafe path in backup archive: {member.name!r}")
            if member.issym() or member.islnk() or not (member.isdir() or member.isfile()):
                raise ValueError(f"Unsupported file type in backup archive: {member.name!r}")
            if member.name not in expected:
                raise ValueError(f"Unexpected path in backup archive: {member.name!r}")
            if member.name in seen:
                raise ValueError(f"Duplicate path in backup archive: {member.name!r}")
            if member.name == "secure-backup":
                if not member.isdir():
                    raise ValueError("Backup root entry must be a directory.")
            elif not member.isfile():
                raise ValueError(f"SQL dump entry must be a regular file: {member.name!r}")
            seen.add(member.name)
            if member.isfile() and member.size <= 0:
                raise ValueError(f"Empty SQL dump in backup archive: {member.name!r}")
    if seen != expected:
        raise ValueError(f"Backup archive contents differ from expected files: {sorted(seen)}")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("mode", choices=("roles", "data", "archive"))
    parser.add_argument("source", type=Path)
    parser.add_argument("target", type=Path)
    args = parser.parse_args()
    if args.mode == "archive":
        validate_backup_archive(args.source)
        return
    source = args.source.read_text(encoding="utf-8")
    result = prepare_roles(source) if args.mode == "roles" else filter_application_data(source)
    args.target.write_text(result, encoding="utf-8")


if __name__ == "__main__":
    main()
,
            line.strip(),
            re.IGNORECASE,
        ):
            continue
        match = ROLE_CREATE.match(line.rstrip("\\r\\n"))
        if not match:
            output.append(line)
            continue
        role_name = unquote_identifier(match.group(1))
        if role_name == "supabase_realtime_admin":
            continue
        literal = role_name.replace("'", "''")
        output.append(
            "SELECT format('CREATE ROLE %I', "
            f"'{literal}') WHERE NOT EXISTS "
            f"(SELECT 1 FROM pg_roles WHERE rolname = '{literal}')\n"
            + r"\gexec" + "\n"
        )
    return "".join(output)


def should_skip_copy(header: str) -> bool:
    match = COPY_HEADER.match(header)
    if not match:
        return False
    schema, table = split_qualified_name(match.group("name"))
    return schema in {"auth", "storage"} or table == "audit_log_entries"


def should_skip_setval(line: str) -> bool:
    match = SETVAL.match(line)
    if not match:
        return False
    sequence_name = match.group(1).replace("''", "'")
    schema, _sequence = split_qualified_name(sequence_name)
    return schema in {"auth", "storage"}


def filter_application_data(source: str) -> str:
    output: list[str] = []
    skipping_copy = False
    for line in source.splitlines(keepends=True):
        if not skipping_copy and line.startswith("COPY "):
            skipping_copy = should_skip_copy(line)
            if skipping_copy:
                continue
        if skipping_copy:
            if line.rstrip("\r\n") == r"\.":
                skipping_copy = False
            continue
        if should_skip_setval(line):
            continue
        output.append(line)
    if skipping_copy:
        raise ValueError("SQL dump ended before a skipped COPY block terminator (\\.).")
    return "".join(output)


def validate_backup_archive(archive_path: Path) -> None:
    expected = {
        "secure-backup",
        "secure-backup/roles.sql",
        "secure-backup/schema.sql",
        "secure-backup/data.sql",
    }
    seen: set[str] = set()
    with tarfile.open(archive_path, "r:gz") as archive:
        for member in archive.getmembers():
            path = PurePosixPath(member.name)
            if path.is_absolute() or ".." in path.parts:
                raise ValueError(f"Unsafe path in backup archive: {member.name!r}")
            if member.issym() or member.islnk() or not (member.isdir() or member.isfile()):
                raise ValueError(f"Unsupported file type in backup archive: {member.name!r}")
            if member.name not in expected:
                raise ValueError(f"Unexpected path in backup archive: {member.name!r}")
            if member.name in seen:
                raise ValueError(f"Duplicate path in backup archive: {member.name!r}")
            if member.name == "secure-backup":
                if not member.isdir():
                    raise ValueError("Backup root entry must be a directory.")
            elif not member.isfile():
                raise ValueError(f"SQL dump entry must be a regular file: {member.name!r}")
            seen.add(member.name)
            if member.isfile() and member.size <= 0:
                raise ValueError(f"Empty SQL dump in backup archive: {member.name!r}")
    if seen != expected:
        raise ValueError(f"Backup archive contents differ from expected files: {sorted(seen)}")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("mode", choices=("roles", "data", "archive"))
    parser.add_argument("source", type=Path)
    parser.add_argument("target", type=Path)
    args = parser.parse_args()
    if args.mode == "archive":
        validate_backup_archive(args.source)
        return
    source = args.source.read_text(encoding="utf-8")
    result = prepare_roles(source) if args.mode == "roles" else filter_application_data(source)
    args.target.write_text(result, encoding="utf-8")


if __name__ == "__main__":
    main()
