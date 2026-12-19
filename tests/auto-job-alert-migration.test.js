const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

const migration = fs.readFileSync(
  'supabase/migrations/20261219210000_add_automatic_government_job_alert_notifications.sql',
  'utf8'
);

test('automatic job alerts only target published government jobs', () => {
  assert.match(migration, /new\.status <> 'published'/);
  assert.match(migration, /new\.category <> 'government'/);
  assert.match(migration, /after insert or update of status on public\.jobs/);
});

test('alerts match state and qualification preferences', () => {
  assert.match(migration, /new\.government_level = 'central'/);
  assert.match(migration, /lower\(btrim\(p\.state\)\) = lower\(btrim\(new\.state\)\)/);
  assert.match(migration, /lower\(new\.qualification\) like/);
  assert.match(migration, /lower\(btrim\(p\.qualification\)\) like/);
});

test('alert delivery is deduplicated and writes only in-app notifications', () => {
  assert.match(migration, /primary key \(user_id, job_id\)/);
  assert.match(migration, /on conflict \(user_id, job_id\) do nothing/);
  assert.match(migration, /insert into public\.notifications \(user_id, title, body, target_url\)/);
  assert.doesNotMatch(migration, /fetch\(|https?:\/\/api\.|sendEmail|sendWhatsApp|webhook/i);
});

test('delivery ledger is private and trigger function is not callable by clients', () => {
  assert.match(migration, /enable row level security/);
  assert.match(migration, /revoke all on table public\.tc_job_alert_deliveries from public, anon, authenticated/);
  assert.match(migration, /security definer/);
  assert.match(migration, /revoke all on function public\.tc_notify_matching_job_alerts\(\) from public, anon, authenticated/);
});
