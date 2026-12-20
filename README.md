# TAMILAN CAREERS

Phase 1 is the public frontend built from the HTML design supplied by the site owner. The visual system and responsive page layout are retained while unsafe demo behavior is removed.

## Current public frontend

- Government Jobs only: Central Government and State Government.
- Private, International, and employer-facing routes are not available to public visitors.
- Public job listings use cards; job detail information uses responsive detail rows rather than tables.
- Only published Government jobs with a valid publication/creation timestamp in the last 10 days, not in the future, and with an unexpired application deadline are eligible to display.
- No fabricated jobs, sample applicants, fake employer accounts, or sample Admin credentials are included.
- No placeholder AdSense publisher ID or analytics IDs are active.
- Empty states are shown instead of invented content or empty category tiles.
- The privacy page describes the current frontend accurately.

## Backend integration status

The frontend phase is intentionally separate from backend integration. Account registration/sign-in, email OTP, Google OAuth, profile submission, saved jobs, applications, employer tools, Admin publishing, and automated job collection are currently disabled. Their controls do not pretend to save data. The next phase is to connect these features to the existing Supabase project with Row Level Security and server-side checks. Do not re-enable browser-only authentication or self-created Super Admin credentials.

The current Supabase production schema and data have not been changed by this frontend phase. The two SQL migrations in this branch are review artifacts only and have not been applied to production.

## Validation and release

- python3 tests/website/validate_site.py checks document metadata, sitemap/robots, public Government-only scope, removal of sample credentials/data, storage boundaries, the 10-day publication window, and inline JavaScript syntax.
- A connected browser context was not available for a real visual smoke test in this session. Review the mobile and desktop layout on the actual domain after deployment.
- GitHub Pages serves the repository root. Deploy only after the validation workflow passes and the release owner confirms the intended frontend-only phase.

## Next phase

1. Connect Supabase Auth and profile creation without exposing service-role keys.
2. Load published Government jobs from Supabase and map the existing schema to the frontend.
3. Wire saved jobs, applications, notifications, and account refresh behavior.
4. Replace disabled Admin actions with role-checked, RLS-protected server/database operations.
5. Keep automatic collection and publication server-side, source-verified, and owner-controlled.
