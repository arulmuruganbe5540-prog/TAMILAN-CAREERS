const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

const adapter = fs.readFileSync('assets/js/tc-demo-backend.js', 'utf8');

test('demo adapter exposes real Supabase Auth and session role mapping', () => {
  assert.match(adapter, /signInWithPassword/);
  assert.match(adapter, /auth\.signUp/);
  assert.match(adapter, /adminRole === 'super_admin' \? 'super'/);
  assert.match(adapter, /getProfile\(user\.id\)/);
});

test('public job feed is published-only and category mapped', () => {
  assert.match(adapter, /eq\('status', 'published'\)/);
  assert.match(adapter, /categoryToDb/);
  assert.match(adapter, /function normalizeJob\(row\)/);
  assert.match(adapter, /official_notification_url/);
  assert.match(adapter, /official_apply_url/);
});

test('duplicate job applications return a clear Tamil message using the database unique constraint', () => {
  const start = adapter.indexOf('async function submitApplication');
  const end = adapter.indexOf('async function listMyApplications', start);
  const fn = adapter.slice(start, end);
  assert.match(fn, /result\.error\.code === '23505'/);
  assert.match(fn, /இந்த வேலைக்கு ஏற்கனவே விண்ணப்பித்துள்ளீர்கள்/);
});

test('seeker activity is tied to the authenticated user', () => {
  assert.match(adapter, /applicant_id: user\.id/);
  assert.match(adapter, /eq\('applicant_id', user\.id\)/);
  assert.match(adapter, /eq\('user_id', user\.id\)/);
  assert.match(adapter, /async function uploadResume/);
});

test('application withdrawal is authenticated and scoped to the applicant', () => {
  const start = adapter.indexOf('async function withdrawApplication');
  const end = adapter.indexOf('async function listSavedJobs', start);
  const fn = adapter.slice(start, end);
  assert.match(fn, /requireUser\(await currentUser\(\)\)/);
  assert.match(fn, /\.eq\('id', applicationId\)\.eq\('applicant_id', user\.id\)/);
  assert.match(fn, /status: 'withdrawn'/);
});

test('employer and admin operations use server-enforced role and RLS paths', () => {
  assert.match(adapter, /verification_status !== 'verified'/);
  assert.match(adapter, /async function listMyJobs/);
  assert.match(adapter, /async function listEmployerApplications/);
  assert.match(adapter, /async function updateApplicationStatus/);
  assert.match(adapter, /async function updateJobStatus/);
  assert.match(adapter, /async function submitEmployerVerification/);
});

test('browser adapter contains no service-role or demo-password credentials', () => {
  assert.doesNotMatch(adapter, /service_role/i);
  assert.doesNotMatch(adapter, /admin123|govt123|job123|seeker123|emp123/);
  assert.match(adapter, /sb_publishable_/);
});

test('job alert preferences are authenticated, user-scoped and channel-whitelisted', () => {
  assert.match(adapter, /async function getJobAlertPreferences/);
  assert.match(adapter, /async function saveJobAlertPreferences/);
  assert.match(adapter, /tc_job_alert_preferences/);
  assert.match(adapter, /const allowedChannels = new Set\(\['wa', 'mail', 'push'\]\)/);
  assert.match(adapter, /onConflict: 'user_id'/);
  assert.match(adapter, /getJobAlertPreferences,\s*saveJobAlertPreferences/);
});


test('job alert preferences return stored values and safe empty defaults', () => {
  const start = adapter.indexOf('async function getJobAlertPreferences');
  const end = adapter.indexOf('\n  async function saveJobAlertPreferences', start);
  const fn = adapter.slice(start, end);
  assert.match(fn, /requireUser\(await currentUser\(\)\)/);
  assert.match(fn, /\.eq\('user_id', user\.id\)/);
  assert.match(fn, /\.maybeSingle\(\)/);
  assert.match(fn, /return result\.data \|\| \{ state: '', qualification: '', channels: \[\] \}/);
});

test('job alert preference writes normalize text, whitelist channels and return saved row', () => {
  const start = adapter.indexOf('async function saveJobAlertPreferences');
  const end = adapter.indexOf('\n  }', start);
  const fn = adapter.slice(start, end);
  assert.match(fn, /requireUser\(await currentUser\(\)\)/);
  assert.match(fn, /\.filter\(channel => allowedChannels\.has\(channel\)\)/);
  assert.match(fn, /\.slice\(0, 80\)/);
  assert.match(fn, /\.slice\(0, 120\)/);
  assert.match(fn, /\.upsert\(payload, \{ onConflict: 'user_id' \}\)/);
  assert.match(fn, /\.select\('state,qualification,channels,updated_at'\)/);
  assert.match(fn, /return result\.data/);
});

test('broadcast notification RPC is Super Admin-only and validated',()=>{assert.match(adapter,/tc_send_broadcast_notification/);assert.match(adapter,/context\.adminRole !== 'super_admin'/);assert.match(adapter,/p_title:/);assert.match(adapter,/p_body:/);assert.match(adapter,/p_target_url:/);});


test('notification read updates are explicitly scoped to the signed-in owner', () => {
  const start = adapter.indexOf('async function markNotificationRead');
  const end = adapter.indexOf('\n  }', start);
  const fn = adapter.slice(start, end);
  assert.match(fn, /requireUser\(await currentUser\(\)\)/);
  assert.match(fn, /eq\('id', notificationId\)\.eq\('user_id', user\.id\)/);
});

test('employer application status changes require an authenticated employer and verify job ownership', () => {
  const start = adapter.indexOf('async function updateApplicationStatus');
  const end = adapter.indexOf('async function updateJobStatus', start);
  const fn = adapter.slice(start, end);
  assert.match(fn, /sessionContext\(\)/);
  assert.match(fn, /requireUser\(context\.user\)/);
  assert.match(fn, /!context\.employer && !context\.adminRole/);
  assert.match(fn, /jobs!inner\(employer_id\)/);
  assert.match(fn, /\.eq\('jobs\.employer_id', context\.employer\.id\)/);
});

test('job status changes require an authenticated employer or admin and scope employer jobs', () => {
  const start = adapter.indexOf('async function updateJobStatus');
  const end = adapter.indexOf('async function saveSiteSetting', start);
  const fn = adapter.slice(start, end);
  assert.match(fn, /sessionContext\(\)/);
  assert.match(fn, /requireUser\(context\.user\)/);
  assert.match(fn, /!context\.employer && !context\.adminRole/);
  assert.match(fn, /query = query\.eq\('employer_id', context\.employer\.id\)/);
});
