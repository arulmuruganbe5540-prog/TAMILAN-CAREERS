# TAMILAN CAREERS — New Website

A new implementation built from the user-provided demo as a visual and feature reference. This is not a restoration of deleted website files.

- Public listings are restricted to `category = government` and `status = published`.
- Public categories are Central Government Jobs and All State Government Jobs. Private and International jobs are not exposed in the public navigation or listing query.
- No sample jobs or fabricated content are inserted.
- Job cards link to official notification and application URLs stored in Supabase.
- Listings are hidden after 10 days from publication (or creation if publication date is absent), or after the application closing date.
- Supabase uses a browser publishable key only. Row Level Security remains the authorization boundary.
- Email/password, email OTP and Google OAuth flows use Supabase Auth.
- Admin job creation saves drafts only. Publication requires an authorised admin role.

GitHub Pages serves the repository root. Merge only after preview, CI and authenticated flow verification. No production database schema or data is modified by this frontend change.
