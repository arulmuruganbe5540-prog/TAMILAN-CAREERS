from pathlib import Path
import re
import json
import subprocess
import tempfile
from html.parser import HTMLParser
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[2]
HTML = (ROOT / "index.html").read_text(encoding="utf-8")
PRIVACY = (ROOT / "privacy.html").read_text(encoding="utf-8")
ROBOTS = (ROOT / "robots.txt").read_text(encoding="utf-8")
SITEMAP = (ROOT / "sitemap.xml").read_text(encoding="utf-8")
assert "User-agent: *" in ROBOTS
assert "Allow: /" in ROBOTS
assert "Sitemap: https://tamilancareers.in/sitemap.xml" in ROBOTS
sitemap_root = ET.fromstring(SITEMAP)
sitemap_ns = {"sm": "http://www.sitemaps.org/schemas/sitemap/0.9"}
sitemap_urls = {node.text for node in sitemap_root.findall("sm:url/sm:loc", sitemap_ns)}
assert sitemap_urls == {
    "https://tamilancareers.in/",
    "https://tamilancareers.in/privacy.html",
    "https://tamilancareers.in/disclaimer.html",
}
assert "registration, sign-in and account identification" in PRIVACY
assert "saved-job" not in PRIVACY.lower()
assert "Supabase provides the website's authentication" in PRIVACY
assert '<html lang="en">' in PRIVACY

class Parser(HTMLParser):
    def __init__(self):
        super().__init__()
        self.ids = []
        self.aria_controls = []

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if "id" in attrs:
            self.ids.append(attrs["id"])
        if "aria-controls" in attrs:
            self.aria_controls.append(attrs["aria-controls"])


parser = Parser()
parser.feed(HTML)
assert len(parser.ids) == len(set(parser.ids)), "Duplicate HTML id found"
assert set(parser.aria_controls).issubset(set(parser.ids)), "aria-controls points to a missing element"
assert '<html lang="en">' in HTML
assert '<meta name="robots" content="index,follow,max-image-preview:large">' in HTML
assert '<meta property="og:type" content="website">' in HTML
assert '<meta property="og:url" content="https://tamilancareers.in/">' in HTML
assert '<meta name="twitter:card" content="summary">' in HTML
jsonld_match = re.search(r'<script type="application/ld\+json">(.*?)</script>', HTML, re.S)
assert jsonld_match, "Homepage WebSite structured data missing"
jsonld = json.loads(jsonld_match.group(1))
assert jsonld["@type"] == "WebSite"
assert jsonld["name"] == "Tamilan Careers"
assert jsonld["url"] == "https://tamilancareers.in/"
assert 'aria-label="Primary navigation"' in HTML
assert 'class="skip-link" href="#home"' in HTML
assert 'a:focus-visible,button:focus-visible,input:focus-visible,select:focus-visible,textarea:focus-visible' in HTML
assert '<main id="home">' in HTML
assert 'aria-label="Toggle dark mode"' in HTML
assert 'aria-label="Search government jobs"' in HTML
assert 'aria-labelledby="authTitle"' in HTML
assert 'aria-label="Government job details"' in HTML
assert 'https://tamilancareers.in/' in HTML
assert "timeZone:'Asia/Kolkata'" in HTML

# Government recruitment dates must display consistently in India regardless of device timezone.
fmt_expr = re.search(r"fmt=d=>d\?new Intl\.DateTimeFormat\('en-IN',\{.*?\}\)\.format\(new Date\(d\)\):'Not specified'", HTML)
assert fmt_expr, "India-timezone date formatter missing"
fmt_test = "const fmt = " + fmt_expr.group(0).replace("fmt=", "", 1) + ";\nconst assert = require('node:assert/strict');\nassert.equal(fmt('2026-12-20'), '20 Dec 2026');\n"
with tempfile.NamedTemporaryFile("w", suffix=".js", encoding="utf-8") as f:
    f.write(fmt_test)
    f.flush()
    subprocess.run(["node", f.name], check=True, env={**__import__('os').environ, "TZ":"America/Los_Angeles"})

assert ".eq('category','government')" in HTML
assert ".eq('status','published')" in HTML
assert "10*864e5" in HTML
assert "application_end" in HTML
assert "sb_publishable_" in HTML
assert "verifyOtp" in HTML and "type:'email'" in HTML
assert "shouldCreateUser:false" in HTML
assert 'name="name" autocomplete="name" required' in HTML
assert 'name="password" type="password" minlength="8" autocomplete="current-password" required' in HTML
assert "$('#passbox input').required=m!=='otp'" in HTML
assert "$('#otpbox input').required=true" in HTML
assert "profiles').select('full_name')" in HTML
assert "request!==accountRequest||user?.id!==uid" in HTML
assert "request!==adminRequest||user?.id!==uid" in HTML
assert "Could not load your account name. Please refresh." in HTML
assert "Could not verify admin access. Please refresh." in HTML
assert "user.email?.split('@')[0]||'Account'" in HTML
assert "Could not sign out. Please try again." in HTML
assert "Connection problem while loading jobs. Please try again." in HTML
assert "Could not check your sign-in session. Please refresh." in HTML
assert "let authEventSeen=false" in HTML
assert "authEventSeen=true;user=s?.user||null" in HTML
assert "if(!authEventSeen){user=data.session?.user||null;account();admin()}" in HTML
assert "Sign out" in HTML
assert "onAuthStateChange((_e,s)=>{authEventSeen=true;user=s?.user||null;queueMicrotask(()=>{account();admin()})})" in HTML
assert "Google sign-in could not start. Check your connection and try again." in HTML
assert "b.disabled=true" in HTML and "Connecting to Google…" in HTML
assert "function safeUrl(value)" in HTML and "u.protocol==='https:'" in HTML
assert 'name="official_apply_url" type="url"' in HTML
assert 'name="application_start" type="date"' in HTML
assert "p.application_start=p.application_start||null;p.application_end=p.application_end||null" in HTML
assert 'name="application_end" type="date"' in HTML
assert 'name="application_fee_text"' in HTML
assert 'name="selection_process"' in HTML
assert 'name="application_method"' in HTML
assert "$('#passbox input').autocomplete=m==='signup'?'new-password':'current-password'" in HTML
assert "if(!safeUrl(p.official_notification_url)||(p.official_apply_url&&!safeUrl(p.official_apply_url)))" in HTML
assert "p.government_level==='state'&&!p.state.trim()" in HTML
assert 'id="joblevel"' in HTML
assert "const syncStateRequirement=()=>{$('#statefield').required=$('#joblevel').value==='state'}" in HTML
assert "$('#jobform').addEventListener('reset',()=>queueMicrotask(syncStateRequirement))" in HTML
assert 'name="state" id="statefield"' in HTML
assert "$('#statefield').innerHTML+='<option>'+states.join('</option><option>')+'</option>'" in HTML
assert "p.application_start>p.application_end" in HTML
assert "Number.isInteger(Number(p.vacancies))||Number(p.vacancies)<1" in HTML
assert "p.state=p.government_level==='state'?p.state.trim():null" in HTML
assert "if(!sb){$('#authfeedback').textContent='Authentication service is unavailable.'" in HTML
assert "$('#authsubmit').disabled=true" in HTML
assert "Unable to complete sign-in. Check your connection and try again." in HTML
assert "function authErrorMessage(error)" in HTML
assert "Email or password is incorrect." in HTML
assert "Please confirm your email address before signing in." in HTML
assert "That email code has expired. Request a new code and try again." in HTML
assert "That email code is invalid. Check the six digits or request a new code." in HTML
assert "Too many attempts. Please wait a little while and try again." in HTML
assert "r?.error?authErrorMessage(r.error)" in HTML
assert "error?authErrorMessage(error)" in HTML
assert "finally{$('#authsubmit').disabled=false}" in HTML
assert "Sign in with an authorised admin account before saving a draft." in HTML
assert 'name="source_verified" type="checkbox" value="yes" required' in HTML
assert "if(p.source_verified!=='yes')" in HTML
assert "delete p.source_verified" in HTML
assert "p.category='government';p.status='draft';p.created_by=user.id" in HTML
assert "Only authorised admins can publish them." in HTML
assert "Could not save the draft. Check your connection and permissions." in HTML
assert "Authentication → Email Templates → Magic Link" not in HTML
assert "service_role" not in HTML.lower()
assert "<table" not in HTML.lower()
for forbidden in ("#private", "#intl", "Private Jobs", "International Jobs", "Latest Government Jobs"):
    assert forbidden.lower() not in HTML.lower(), f"Public site contains forbidden item: {forbidden}"

scripts = re.findall(r"<script>(.*?)</script>", HTML, re.S)
assert scripts, "Inline application script missing"
with tempfile.NamedTemporaryFile("w", suffix=".js", encoding="utf-8") as f:
    f.write(scripts[-1])
    f.flush()
    subprocess.run(["node", "--check", f.name], check=True)


safe_start = HTML.index("function safeUrl(value)")
safe_end = HTML.index("function showJob(", safe_start)
safe_url = HTML[safe_start:safe_end].strip()
url_test = safe_url + """
const assert = require('node:assert/strict');
assert.equal(safeUrl('https://recruitment.gov.in/notice'), 'https://recruitment.gov.in/notice');
assert.equal(safeUrl('http://recruitment.gov.in/notice'), '');
assert.equal(safeUrl('javascript:alert(1)'), '');
assert.equal(safeUrl('not a URL'), '');
"""
with tempfile.NamedTemporaryFile("w", suffix=".js", encoding="utf-8") as f:
    f.write(url_test)
    f.flush()
    subprocess.run(["node", f.name], check=True)


escape_start = HTML.index("esc=s=>")
escape_end = HTML.index(",fmt=", escape_start)
escape_fn = "const " + HTML[escape_start:escape_end] + ";"
escape_test = escape_fn + """
const assert = require('node:assert/strict');
assert.equal(esc('<img src=x onerror=alert(1)>'), '&lt;img src=x onerror=alert(1)&gt;');
assert.equal(esc('A & B'), 'A &amp; B');
assert.equal(esc(null), '');
"""
with tempfile.NamedTemporaryFile("w", suffix=".js", encoding="utf-8") as f:
    f.write(escape_test)
    f.flush()
    subprocess.run(["node", f.name], check=True)


active_start = HTML.index("function active(j)")
active_end = HTML.index("function render()", active_start)
active_fn = HTML[active_start:active_end].strip()
active_test = active_fn + """
const assert = require('node:assert/strict');
const now = Date.parse('2026-12-20T12:00:00+05:30');
Date.now = () => now;
const day = 864e5;
assert.equal(active({published_at: new Date(now - 2 * day).toISOString()}), true);
assert.equal(active({published_at: new Date(now + day).toISOString()}), false);
assert.equal(active({published_at: new Date(now).toISOString()}), true);
assert.equal(active({published_at: new Date(now - 11 * day).toISOString()}), false);
assert.equal(active({published_at: new Date(now - 2 * day).toISOString(), application_end: '2026-12-19'}), false);
assert.equal(active({published_at: new Date(now - 2 * day).toISOString(), application_end: '2099-12-31'}), true);
assert.equal(active({created_at: new Date(now - 3 * day).toISOString()}), true);
assert.equal(active({published_at: 'invalid-date'}), false);
assert.equal(active({published_at: new Date(now - 2 * day).toISOString(), application_end: '2026-12-20'}), true);
"""
with tempfile.NamedTemporaryFile("w", suffix=".js", encoding="utf-8") as f:
    f.write(active_test)
    f.flush()
    subprocess.run(["node", f.name], check=True)


# The public RLS policy must expose only current government jobs to anonymous users.
POLICY = (ROOT / "supabase/migrations/20261219224921_limit_public_job_reads_to_active_government.sql").read_text(encoding="utf-8")
assert "drop policy if exists jobs_public_read" in POLICY.lower()
assert "status = 'published'" in POLICY
assert "category = 'government'" in POLICY
assert "coalesce(published_at, created_at) >= now() - interval '10 days'" in POLICY
assert "application_end is null or application_end >= current_date" in POLICY
assert "or tc_can_manage_job(category)" in POLICY
assert "e.owner_id = (select auth.uid())" in POLICY
assert "tc_can_manage_job(category)" in POLICY
assert "govt_editor" in HTML

print("Public website validation passed.")
# Authentication controls must match the documented Supabase OTP and OAuth flows.
assert 'pattern="[0-9]{6}"' in HTML
assert "sb.auth.signInWithOtp({email,options:{shouldCreateUser:false}})" in HTML
assert "sb.auth.signUp({email,password,options:{emailRedirectTo:location.origin,data:{full_name:f.get('name')}}})" in HTML
assert "sb.auth.verifyOtp({email,token:String(f.get('token')||'').trim(),type:'email'})" in HTML
assert 'id="resendotp" hidden>Resend email code</button>' in HTML
assert "async function resendOtp()" in HTML
assert "}authmode('signin');async function authsubmit(e)" in HTML
assert "$('#namebox input').required=m==='signup'" in HTML
assert "$('#passbox input').required=m!=='otp'" in HTML
assert "$('#otpbox input').required=false" in HTML
assert "$('#resendotp').onclick=resendOtp" in HTML
assert "sb.auth.signInWithOAuth({provider:'google',options:{redirectTo:location.origin}})" in HTML
assert "Google sign-in could not start. Check your connection and try again." in HTML

AUTH_GUIDE = (ROOT / "docs/PRODUCTION_AUTH_SETUP.md").read_text(encoding="utf-8")
assert "{{ .Token }}" in AUTH_GUIDE
assert "https://tamilancareers.in" in AUTH_GUIDE
assert "https://qkmljuuusfjowexvybvy.supabase.co/auth/v1/callback" in AUTH_GUIDE
assert "Never add the Client Secret to GitHub" in AUTH_GUIDE

# OTP resend requests are rate-limited in the UI to prevent accidental repeated sends.
assert "resendUntil=0" in HTML
assert "resendUntil=Date.now()+60000" in HTML
assert "mode==='otp'&&!otpSent&&Date.now()<resendUntil" in HTML
assert "before requesting another code." in HTML
assert "Please wait ${remaining} seconds before requesting another code." in HTML
assert "Resend in 60s" in HTML
assert "startOtpCooldown();" in HTML
assert "function startOtpCooldown()" in HTML
assert "setTimeout(tick,1000)" in HTML

# Admin lookup must tolerate users who have more than one assigned role.
assert ".in('role',['super_admin','admin','govt_editor']).limit(1).maybeSingle()" in HTML

# Published jobs with missing published_at must not be sorted ahead of dated listings.
assert ".order('published_at',{ascending:false,nullsFirst:false}).order('created_at',{ascending:false})" in HTML


# Admin job creation must be source-verified, government-only, and draft-only.
assert 'id="jobform"' in HTML
assert 'name="official_notification_url"' in HTML
assert 'name="source_verified" type="checkbox" value="yes" required' in HTML
draft_start = HTML.index("async function draft(e)")
draft_end = HTML.index("document.querySelectorAll('a[href=\"#central\"]')", draft_start)
DRAFT = HTML[draft_start:draft_end]
assert "p.source_verified!=='yes'" in DRAFT
assert "p.government_level==='state'&&!p.state.trim()" in DRAFT
assert "p.application_start>p.application_end" in DRAFT
assert "!safeUrl(p.official_notification_url)" in DRAFT
assert "p.category='government'" in DRAFT
assert "p.status='draft'" in DRAFT
assert "p.created_by=user.id" in DRAFT
assert "p.source_type='official_notice'" in DRAFT
assert "p.source_url=p.official_notification_url" in DRAFT
assert "p.source_verified_at=new Date().toISOString()" in DRAFT
assert "p.description.length<100" in DRAFT
assert "finally{if(submit)submit.disabled=false}" in DRAFT
assert "sb.from('jobs').insert(p)" in DRAFT
assert "p.status='published'" not in DRAFT


# Public homepage must remain English-only and government-jobs-only.
assert "Central Government Jobs" in HTML
assert "All State Government Jobs" in HTML
assert "Latest Government Jobs" not in HTML
assert "<table" not in HTML.lower()
assert "International Jobs" not in HTML
assert "Private Jobs" not in HTML
assert "தமிழ்" not in HTML
assert "lang-switch" not in HTML
assert "language-selector" not in HTML

# Public job retrieval must restrict category/status and enforce expiry in the client.
assert ".eq('category','government')" in HTML
assert ".eq('status','published')" in HTML
assert "function active(j)" in HTML
assert "p<=now&&now<=p+10*864e5" in HTML
assert "Math.min(new Date(j.published_at||j.created_at).getTime()+10*864e5" in HTML
assert "10*864e5" in HTML or "10 * 864e5" in HTML


# First-admin provisioning is a mandatory owner-controlled release gate.
SETUP = (ROOT / "docs/PRODUCTION_AUTH_SETUP.md").read_text(encoding="utf-8")
assert "First administrator provisioning" in SETUP
assert "zero rows" in SETUP
assert "Do not guess a UUID" in SETUP
assert "Do not grant the first administrator through a public signup flow" in SETUP
assert "The first administrator is provisioned and verified by the project owner." in SETUP


# The follow-up RLS migration must reject future-dated public jobs without
# changing authorised admin or employer-owned row visibility.
FUTURE_POLICY = (ROOT / "supabase/migrations/20261220090000_exclude_future_published_jobs.sql").read_text(encoding="utf-8")
assert "status = 'published'" in FUTURE_POLICY
assert "category = 'government'" in FUTURE_POLICY
assert "coalesce(published_at, created_at) >= now() - interval '10 days'" in FUTURE_POLICY
assert "coalesce(published_at, created_at) <= now()" in FUTURE_POLICY
assert "application_end is null or application_end >= current_date" in FUTURE_POLICY
assert "or tc_can_manage_job(category)" in FUTURE_POLICY
assert "e.owner_id = (select auth.uid())" in FUTURE_POLICY


# Security review notes must distinguish database linter warnings from demonstrated access paths.
assert "Broadcast function caller inventory" in AUTH_GUIDE
assert "no direct invocation" in AUTH_GUIDE
assert "does not prove that no external client" in AUTH_GUIDE
assert "No grant change was made during this inventory." in AUTH_GUIDE


# Free-tier Supabase Auth cannot enable HaveIBeenPwned leaked-password checks.
assert "Supabase Free" in AUTH_GUIDE
assert "available on Pro Plan and above" in AUTH_GUIDE
assert "do not check breached-password lists" in AUTH_GUIDE
assert "do not clear the leaked-password warning" in AUTH_GUIDE
assert "Authentication → Sign In / Providers → Email" in AUTH_GUIDE
assert "Authentication → Email Templates → Confirm signup" in AUTH_GUIDE
assert "only sends to addresses belonging to the Supabase organisation team" in AUTH_GUIDE
assert "2 emails per hour" in AUTH_GUIDE
assert "custom SMTP provider or a Send Email Auth Hook" in AUTH_GUIDE
assert "60-second resend countdown is only a user-interface guard" in AUTH_GUIDE
assert "Authentication → Rate Limits" in AUTH_GUIDE
assert "Keep email confirmations enabled" in AUTH_GUIDE
