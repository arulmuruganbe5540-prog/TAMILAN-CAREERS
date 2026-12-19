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


## Supabase dashboard setup required before launch

1. In **Authentication → Email Templates → Magic Link**, change the template to include the six-digit variable `{{ .Token }}` (not only `{{ .ConfirmationURL }}`). Example:

   ```html
   <h2>Tamilan Careers sign-in code</h2>
   <p>Your one-time sign-in code is: <strong>{{ .Token }}</strong></p>
   <p>If you did not request this code, you can ignore this email.</p>
   ```

2. In **Authentication → URL Configuration**, set the production Site URL to `https://tamilancareers.in` and allow the exact redirect URL `https://tamilancareers.in`.
3. In **Authentication → Providers → Google**, enable Google and configure the OAuth client ID/secret from the owner's Google Cloud project. Add the Supabase callback URL shown on that provider page to the Google OAuth client's authorised redirect URIs.
4. Test registration, password sign-in, six-digit OTP, Google sign-in and sign-out using a real test account before deployment.

Do not put a Google OAuth client secret, Supabase service-role key, or Supabase access token in this repository or browser code.
