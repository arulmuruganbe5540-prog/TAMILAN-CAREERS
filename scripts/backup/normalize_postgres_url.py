#!/usr/bin/env python3
"""Normalize PostgreSQL connection URIs without exposing credentials.

Some connection URLs contain raw reserved characters in the password. In
particular, an unescaped '@' is interpreted as the end of userinfo by libpq.
This helper treats the final '@' in the authority as the userinfo/host
separator, percent-encodes decoded username/password components, and writes
the normalized URI to a caller-protected file.
"""
from __future__ import annotations

import argparse
import os
from pathlib import Path
from urllib.parse import quote, unquote, urlsplit, urlunsplit


def normalize_database_url(value: str) -> str:
    if not value or "://" not in value:
        raise ValueError("Database URL must be an absolute PostgreSQL URI")
    scheme, remainder = value.split("://", 1)
    if scheme not in {"postgres", "postgresql"}:
        raise ValueError("Database URL scheme must be postgres or postgresql")

    userinfo, at, host_path = remainder.rpartition("@")
    if not at or ":" not in userinfo or not host_path:
        raise ValueError("Database URL authority is malformed")
    username, password = userinfo.split(":", 1)
    if not username or not password:
        raise ValueError("Database URL username and password are required")

    # Split the host/path only after locating the final userinfo separator.
    # This allows raw '/', '?', '#', and '@' characters inside legacy passwords.
    hostport, slash, path_and_query = host_path.partition("/")
    if not hostport or not slash:
        raise ValueError("Database URL host and database path are required")

    encoded_user = quote(unquote(username), safe="")
    encoded_password = quote(unquote(password), safe="")
    normalized = f"{scheme}://{encoded_user}:{encoded_password}@{hostport}/{path_and_query}"

    parsed = urlsplit(normalized)
    if not parsed.hostname:
        raise ValueError("Database URL host is missing")
    try:
        if parsed.port is not None and not 1 <= parsed.port <= 65535:
            raise ValueError("Database URL port is invalid")
    except ValueError as exc:
        raise ValueError("Database URL port is invalid") from exc
    if parsed.fragment:
        raise ValueError("Database URL must not contain a fragment")
    return urlunsplit(parsed)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    value = os.environ.get("SUPABASE_DB_URL", "")
    normalized = normalize_database_url(value)
    args.output.write_text(normalized + "\n", encoding="utf-8")
    args.output.chmod(0o600)


if __name__ == "__main__":
    main()
