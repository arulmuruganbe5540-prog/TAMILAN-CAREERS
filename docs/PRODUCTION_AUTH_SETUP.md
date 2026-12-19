# Production authentication setup

This guide is required before publishing the new Tamilan Careers frontend. Do not commit OAuth client secrets, Supabase secret keys, passwords, or email credentials to this repository.

## 1. Supabase project

Open the TamilanCareers project in the Supabase Dashboard.

### Email OTP

1. Open **Authentication → Email Templates → Magic Link**.
2. Set the email body to include the six-digit token variable `{{ .Token }}` (for example, `Your Tamilan Careers sign-in code is {{ .Token }}`).
3. Save the template.
4. Confirm the email provider is configured and can deliver messages.
5. Keep the frontend's OTP flow aligned with Supabase email OTP: it calls `signInWithOtp({ shouldCreateUser: false })` and verifies with `verifyOtp({ type: 'email' })`.

The six-digit OTP UI will not work as intended if the template sends only a clickable magic link without displaying the token.

### Site URL and redirect allow-list

In **Authentication → URL Configuration**:

- Set the Site URL to `https://tamilancareers.in`.
- Add `https://tamilancareers.in` to the Redirect URLs allow-list.
- If the site is also tested on a separate preview hostname, add that exact hostname explicitly; remove it when no longer needed.

The current Google OAuth client requests `redirectTo: location.origin`, so the exact production origin must be allowed.

## 2. Google OAuth

In Google Cloud Console, open the OAuth 2.0 Web client used for Tamilan Careers.

- Authorized JavaScript origin: `https://tamilancareers.in`.
- Authorized redirect URI: `https://qkmljuuusfjowexvybvy.supabase.co/auth/v1/callback`.

Copy the OAuth Client ID and Client Secret into **Supabase → Authentication → Providers → Google**. Save them in the Supabase Dashboard only. Never add the Client Secret to GitHub, frontend HTML, or public environment variables.

Verify that the Google consent screen and OAuth client are enabled for the intended users.

## 3. Required browser tests before release

Run these tests on the actual production hostname after the configuration is saved:

1. Register a new test account; confirm the email arrives and the profile name is displayed after sign-in.
2. Sign out, request an email OTP for that existing account, and confirm the email contains a six-digit code.
3. Enter the code; verify sign-in succeeds and the account dialog closes.
4. Try an incorrect/expired code; verify a clear error is shown and no session is created.
5. Sign out, sign in with Google, and confirm the browser returns to `https://tamilancareers.in`.
6. Confirm the account name is stable after refresh and sign-out returns to the public homepage.
7. Sign in with an authorised admin account; confirm only the admin can access draft creation.
8. Confirm a normal account cannot access admin draft creation.

Do not use a real user's account for test registrations. Remove test accounts only after verifying they are not production users.

## 4. Release gate

Do not merge or deploy until all of the following are true:

- Website Validation workflow passes on the final PR commit.
- Supabase email OTP template and Google provider are configured.
- All browser tests above pass on the actual hostname.
- The database policy migration has been reviewed and applied deliberately.
- Mobile UI has been reviewed against the supplied demo.
- The production homepage, privacy page, robots.txt, and sitemap are checked after deployment.

The website's frontend uses only the Supabase publishable key. Never place a Supabase service-role key in browser code.
