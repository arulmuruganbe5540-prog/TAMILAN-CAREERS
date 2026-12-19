# Auth and Storage backup / recovery runbook

## Scope

This runbook supplements the encrypted PostgreSQL backup. It does **not** replace it and it does not run against Production during restore verification.

Supabase's normal `supabase db dump` excludes the managed `auth` and `storage` schemas. A database backup also contains Storage metadata, not the binary objects themselves. Therefore a database-only backup is not a complete project recovery set.

## Recovery boundaries

| Area | Backup approach | Restore approach | Important limitation |
|---|---|---|---|
| Application database | Existing encrypted roles/schema/data archive | Existing isolated PostgreSQL restore test | Already tested separately |
| Auth users | Export only the minimum required user/identity records from the Auth schema into a separately encrypted artifact | Re-create/import users through supported Auth Admin APIs or a reviewed migration procedure | Do not replay a raw `auth` schema dump into a hosted Supabase project |
| Auth sessions / refresh tokens | Do not export | Require users to sign in again | Existing sessions are intentionally not portable |
| Auth configuration | Inventory settings, providers, redirect URLs, SMTP/SMS configuration names (never secret values) | Reconfigure manually in the destination project's Auth settings | Provider secrets and API keys must be re-entered securely |
| Storage bucket configuration | Export bucket names, public/private setting, limits, MIME restrictions and object inventory | Recreate buckets and policies from reviewed configuration | Bucket policies and ownership need explicit verification |
| Storage object bytes | Copy every object through Storage API / S3-compatible tooling into a separate encrypted archive | Upload into the destination Storage API, then verify object count and checksums | Database metadata alone cannot recover deleted or missing object bytes |

## Security rules

- Never write database URLs, service-role/secret keys, S3 secret keys, Auth provider secrets, passwords, access tokens, or refresh tokens into the repository, logs, artifacts' names, or documentation.
- Keep all backup payloads encrypted with the existing `BACKUP_ENCRYPTION_KEY` before artifact upload. Do not upload plaintext CSV, JSON, object files, or manifests.
- Use a dedicated least-privilege credential for Storage export where supported. If a credential has to be a service-role/secret key, keep it in GitHub Actions Secrets and never print it.
- Do not restore to Production as part of CI. All automated restore tests must use isolated local services or a disposable Supabase project explicitly approved for that purpose.
- Never run `supabase db reset`, `supabase db push`, or raw SQL against Production as part of this recovery workflow.
- Do not export Auth sessions, refresh tokens, MFA secrets, or one-time recovery codes.
- Limit artifact retention and access. Record SHA-256 checksums and verify them after decryption.

## Auth export/import design

1. Inventory the current Auth configuration without collecting secret values.
2. Export the required user records and identity records from the managed Auth schema using a read-only database connection. Treat password hashes and identity tokens as highly sensitive. Exclude sessions, refresh tokens, MFA secrets, and transient OTP state.
3. Encrypt the export before it leaves the runner. Include a manifest with schema version, project reference, export timestamp, record counts, and checksums; do not include secrets in the manifest.
4. For recovery, use a reviewed importer built on Supabase Auth Admin APIs. Preserve UUID user IDs where supported and validate foreign-key references before importing application profiles.
5. Password hash portability must be checked per user/provider and hash algorithm. Supabase documents bcrypt and Argon2 hash import support; never assume every identity/provider can be restored with its original sign-in method.
6. Require a separate, explicit approval before any user import into a hosted project. Test first against an isolated project.

## Storage export/import design

1. Read the bucket configuration and enumerate all objects recursively, including nested paths. Do not assume the bucket is empty.
2. Download object bytes through the Storage API or S3-compatible endpoint. Preserve bucket name, object path, content type, cache-control and supported custom metadata in a manifest.
3. Generate a SHA-256 checksum for each downloaded object and an overall manifest checksum. Encrypt the complete export before artifact upload.
4. For restore, recreate bucket configuration and policies first, then upload object bytes. Preserve object paths exactly and verify every uploaded object's size/checksum and final per-bucket counts.
5. Verify private/public access and RLS policies separately. Do not make private buckets public as a shortcut.
6. If using Supabase CLI `storage ls/cp`, check the installed CLI's `--help` output first; current CLI references mark some Storage commands as experimental and their flags differ by CLI version.

## GitHub Actions implementation gates

The automation must fail closed unless all required secrets are present and validated without printing values:

- Existing: `SUPABASE_DB_URL`, `BACKUP_ENCRYPTION_KEY`.
- Additional Storage access credential: choose and document the least-privilege supported credential after confirming the project's Storage/S3 configuration. Do not guess a secret name or assume a key already exists.
- If Auth export uses direct SQL, it can reuse the database connection only for read-only export. The exporter must select explicit columns and exclude sessions, refresh tokens, MFA secrets and OTP state.
- Any new artifact must be encrypted, checksum-verified, have bounded retention, and use a distinct name from the existing database-only artifact.
- Restore verification must run against a disposable target only. The test must validate manifest integrity, object inventory, sample byte checksums, and Auth record parsing/import preparation without importing users into Production.

## Current implementation status

- [x] Encrypted PostgreSQL backup artifact created.
- [x] Isolated PostgreSQL restore test passed (Run 50530697479).
- [x] Auth user and identity metadata snapshot implementation drafted with an explicit column allowlist.
- [x] Storage bucket configuration snapshot implementation drafted.
- [x] Snapshot payload is encrypted with the existing backup key and checksum-verified before artifact upload.
- [x] Workflow fails closed if any Storage object exists; it will not claim a complete backup without binary object export.
- [x] Unit tests cover manifest checksums, project mismatch, token-field rejection, and non-empty Storage inventory.
- [ ] Storage S3 binary object export/import implemented (S3 keys provide broad bucket access and require separate credential handling).
- [ ] Auth user import/restore through supported hosted Auth APIs verified.
- [ ] Isolated Auth/Storage recovery verification passed.

## Snapshot workflow implementation

The manual GitHub Actions workflow `.github/workflows/supabase-auth-storage-snapshot.yml` exports a minimal Auth user/identity field set and bucket configuration using read-only SQL. It deliberately excludes sessions, refresh tokens, MFA secrets, OTPs, provider tokens, and raw identity payloads. Password hashes are present only inside the AES-256 encrypted artifact. The manifest contains counts and SHA-256 checksums, not user records.

Current production inventory at implementation time: 4 Auth users, 10 buckets, 0 Storage objects. The workflow stops if Storage objects become non-empty, until binary object export is implemented and tested. This snapshot is not yet a complete disaster-recovery solution and does not import users or restore Storage objects.

## Official references

- [Supabase database backups](https://supabase.com/docs/guides/platform/backups)
- [Supabase CLI backup and restore](https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore)
- [Supabase user management and export](https://supabase.com/docs/guides/auth/managing-user-data)
- [Supabase Storage object download](https://supabase.com/docs/guides/storage/management/download-objects)
- [Supabase Storage object copy/move](https://supabase.com/docs/guides/storage/management/copy-move-objects)
