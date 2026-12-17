const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

const read = (path) => fs.readFileSync(path, 'utf8');
const preview = read('preview/velai-vasal-demo-reference.html');
const safePreview = read('preview/velai-vasal-safe/index.html');
const employer = read('company-job-portal.html');
const admin = read('super-admin-companies.html');
const employerAuth = read('employer-auth.html');

test('public government feed is restricted to published database rows', () => {
  assert.match(preview, /from\('government_jobs'\)\.select\(fields\)\.eq\('status','published'\)/);
  assert.match(preview, /async function loadTamilanGovernmentJobs/);
});

test('saved jobs reads and writes remain scoped to the signed-in candidate', () => {
  assert.match(preview, /from\('candidate_saved_jobs'\)\.select\('job_id'\)\.eq\('user_id',user\.id\)/);
  assert.match(preview, /from\('candidate_saved_jobs'\)\.delete\(\)\.eq\('user_id',S\.session\.id\)/);
  assert.match(preview, /from\('candidate_saved_jobs'\)\.insert\(\{user_id:S\.session\.id,job_id:j\.dbId\}\)/);
});


test('saved-job changes report backend failures and always clear the pending state', () => {
  assert.match(preview, /catch\(err\)\{console\.error\('Saved job update failed',err\);toast\('சேமிக்க முடியவில்லை:/);
  assert.match(preview, /finally\{S\.saving\.delete\(id\);render\(\)\}/);
  assert.match(preview, /if\(!j\?\.dbId\|\|S\.saving\.has\(id\)\)return/);
});

test('application history is candidate-owned and requires explicit confirmation', () => {
  assert.match(preview, /from\('government_job_applications'\)\.select\('id,job_id,status,applied_at'\)\.eq\('candidate_id',user\.id\)/);
  assert.match(preview, /if\(!confirm\('அதிகாரப்பூர்வ அரசு இணையதளத்தில் விண்ணப்பத்தை உண்மையாகச் சமர்ப்பித்துவிட்டீர்களா\?/);
  assert.match(preview, /candidate_id:S\.session\.id,status:'applied'/);
});


test('candidate application history uses responsive cards rather than a job table', () => {
  const start = preview.indexOf("if(t==='apps')");
  const end = preview.indexOf("if(t==='alert')", start);
  assert.ok(start >= 0 && end > start);
  const historyView = preview.slice(start, end);
  assert.match(historyView, /application-history/);
  assert.match(historyView, /<article class="panel"/);
  assert.doesNotMatch(historyView, /<table>/);
});

test('employer uploads and Super Admin evidence viewer use the same private folder layout', () => {
  assert.ok(employer.includes("const prefix=currentCompany.id+'/'+user.id+'/'+activeVerificationRequest.id;"));
  assert.ok(employer.includes("{'application/pdf':'pdf','image/jpeg':'jpg','image/png':'png','image/webp':'webp'}"));
  assert.ok(admin.includes("const prefix=req.company_id+'/'+req.submitted_by+'/'+req.id;"));
  assert.ok(admin.includes("createSignedUrl(path,300)"));
  assert.ok(admin.includes('tcRequireAdminMfa'));
});

test('employer sign-up and sign-in use Supabase Auth and the constrained role RPC', () => {
  assert.ok(employerAuth.includes('sb.auth.signUp('));
  assert.ok(employerAuth.includes('sb.auth.signInWithPassword('));
  assert.ok(employerAuth.includes("sb.rpc('register_portal_role',{p_role:role})"));
  assert.ok(employerAuth.includes("const role='company_member'"));
});

test('preview document metadata stays inside the HTML head and remains noindex', () => {
  const head = preview.slice(preview.indexOf('<head>'), preview.indexOf('</head>') + 7);
  const body = preview.slice(preview.indexOf('<body>'));
  assert.match(head, /<meta name="robots" content="noindex,nofollow">/);
  assert.match(head, /<script src="https:\/\/cdn\.jsdelivr\.net\/npm\/@supabase\/supabase-js\@2"><\/script>/);
  assert.match(head, /<title>TAMILAN CAREERS — Government Jobs<\/title>/);
  assert.match(head, /<meta name="description"/);
  assert.match(head, /fonts\.googleapis\.com/);
  assert.doesNotMatch(body, /<title>|<meta name="description"|<link rel="preconnect"/);
});

test('public homepage and search expose English government jobs only', () => {
  assert.match(preview, /Central Government Jobs/);
  assert.match(preview, /<select name="t" aria-label="Job category"><option value="govt">Government Jobs<\/option><\/select>/);
  assert.match(preview, /j\.type==='govt'&&\(!q\|\|/);
  assert.doesNotMatch(preview, /<a href="#private">|<a href="#intl">|<option value="pvt">|<option value="intl">/);
});

test('public job details use responsive definition rows instead of a data table', () => {
  assert.match(preview, /<dl class="job-details">/);
  assert.match(preview, /\.job-details>div\{display:grid/);
  assert.doesNotMatch(preview, /<div class="tbl"><table>\$\{rows\.filter\(r=>r\[1\]\)/);
});

test('public navigation, discovery, job details and seeker pages use English UI copy', () => {
  const block = (startText, endText) => {
    const start = preview.indexOf(startText);
    const end = preview.indexOf(endText, start);
    assert.ok(start >= 0 && end > start, 'public UI section exists: ' + startText);
    return preview.slice(start, end);
  };
  for (const section of [
    block('function shell(', 'function hero('),
    block('function hero(', 'function startTimer('),
    block('function pHome(', 'function pSearch('),
    block('function pGovt(', 'function pQual('),
    block('function pQual(', 'function pPrivate('),
    block('function pJob(', 'function loginUI('),
    block('function loginUI(', '/* employer */'),
    block('function pSeeker(', '/* employer */'),
    block('function roadmapBody(', 'function pRoad('),
    block('function pStatic(', 'const pNF=')
  ]) assert.doesNotMatch(section, /[\u0B80-\u0BFF]/, 'public UI copy must be English');
  assert.match(preview, /const QUALS=\[\['8','Class 8'\]/);
  assert.match(preview, /const DEPTS=\[\['bank','Banking'\]/);
  assert.match(preview, /const ST=\[\['an','Andaman and Nicobar Islands'\]/);
});


test('Render safe preview mirrors English UI while remaining backend-isolated', () => {
  assert.match(safePreview, /^<!doctype html><html lang="en">/);
  assert.match(safePreview, /PREVIEW_BACKEND_DISABLED=true/);
  assert.match(safePreview, /Static preview only · No live backend is connected/);
  assert.doesNotMatch(safePreview, /supabase-js@2|window\.supabase\.createClient|qkmljuuusfjowexvybvy\.supabase\.co/);
  assert.match(safePreview, /family=Inter/);
  const block = (startText, endText) => {
    const start = safePreview.indexOf(startText);
    const end = safePreview.indexOf(endText, start);
    assert.ok(start >= 0 && end > start, 'safe public UI section exists: ' + startText);
    return safePreview.slice(start, end);
  };
  for (const section of [
    block('function shell(', 'function hero('),
    block('function hero(', 'function startTimer('),
    block('function pHome(', 'function pSearch('),
    block('function pGovt(', 'function pQual('),
    block('function pQual(', 'function pPrivate('),
    block('function pJob(', 'function loginUI('),
    block('function loginUI(', '/* employer */'),
    block('function pSeeker(', '/* employer */'),
    block('function roadmapBody(', 'function pRoad('),
    block('function pStatic(', 'const pNF=')
  ]) assert.doesNotMatch(section, /[\u0B80-\u0BFF]/, 'safe public UI copy must be English');
});

test('public navigation does not expose Admin or Super Admin entry points', () => {
  assert.match(preview, /const nav=\[\['home','Home'\],\['govt','Government Jobs'\],\['seeker','Job Seekers'\],\['employer','Employers'\],\['roadmap','Features'\]\];/);
  assert.doesNotMatch(preview, /<a href="#admin">Admin<\/a>|<a href="#superadmin">Super Admin<\/a>/);
});

test('public preview contains no AdSense integration or visible ad placeholders', () => {
  assert.match(preview, /const adSlot=\(\)=>'';/);
  assert.doesNotMatch(preview, /adsbygoogle|pagead2\.googlesyndication|ca-pub-5514219463771418|Google AdSense/);
});

test('job detail fallback copy matches the responsive details layout', () => {
  assert.match(preview, /Review the eligibility, salary and application deadline details below/);
  assert.doesNotMatch(preview, /மேலே உள்ள அட்டவணையில்/);
});

test('preview seeker registration does not collect data before redirecting to secure auth', () => {
  const form = preview.match(/<form data-f="seekReg" class="frm">[\s\S]*?<\/form>/)?.[0] || '';
  assert.match(form, /Continue to Secure Registration/);
  assert.match(form, /This preview does not collect personal information/);
  assert.doesNotMatch(form, /name="(?:mobile|email|dob|comm|passport|resume|pref)"/);
  assert.match(preview, /seekReg:f=>\{window\.location\.href='\.\.\/job-seeker-auth\.html\?mode=register&redirect=preview%2Fvelai-vasal-demo-reference\.html'\}/);
});

test('government job details expose official website and notification links', () => {
  assert.match(preview, /Official Website/);
  assert.match(preview, /Official Notification/);
  assert.match(preview, /noticeUrl&&noticeUrl!==siteUrl/);
  assert.match(preview, /Follow the online or offline application process specified in the notification/);
});

test('official external links are limited to HTTP or HTTPS URLs', () => {
  assert.ok(preview.includes(String.raw`const safeExternal=value=>/^https?:\/\//i.test(String(value||''))?String(value):'';`));
  assert.match(preview, /const siteUrl=safeExternal\(j\.site\),noticeUrl=safeExternal\(j\.officialUrl\),pdfUrl=safeExternal\(j\.pdfUrl\)/);
  assert.match(preview, /href="\$\{esc\(siteUrl\)\}"/);
  assert.match(preview, /href="\$\{esc\(noticeUrl\)\}"/);
  assert.match(preview, /href="\$\{esc\(pdfUrl\)\}"/);
});

test('job seeker registration clears a partial auth session when role setup fails', () => {
  assert.ok(read('job-seeker-auth.html').includes("catch(err){await sb.auth.signOut().catch(()=>{});note('Registration could not complete"));
});

test('job seeker profile save reports partial writes and always unlocks the save button', () => {
  const profile = read('student-profile.html');
  assert.ok(profile.includes('Basic contact details were saved, but the Job Seeker profile could not be saved'));
  assert.ok(profile.includes('Profile save could not complete. Check your connection and try again.'));
  assert.ok(profile.includes("finally{$('save').disabled=false}"));
});

test('saved job alerts recover from load, pause and delete network failures', () => {
  const profile = read('student-profile.html');
  assert.match(profile, /Unable to load saved alerts\. Check your connection and try again/);
  assert.match(profile, /Unable to update alert\. Check your connection and try again/);
  assert.match(profile, /Unable to delete alert\. Check your connection and try again/);
  assert.match(profile, /finally\{toggle\.disabled=false\}/);
  assert.match(profile, /finally\{del\.disabled=false\}/);
});

test('resume upload handles rejected requests, cleans up failed metadata writes and always unlocks', () => {
  const profile = read('student-profile.html');
  assert.match(profile, /Resume upload could not complete\. Check your connection and try again/);
  assert.match(profile, /if\(uploaded\)\{const cleanup=await db\.storage\.from\('candidate-resumes'\)\.remove\(\[path\]\)/);
  assert.match(profile, /uploaded=false;out\.textContent='Resume uploaded successfully\.'/);
  assert.match(profile, /finally\{button\.disabled=false\}/);
});

test('job seeker alert and notification preference saves recover from network errors', () => {
  const profile = read('student-profile.html');
  assert.ok(profile.includes('Job alert could not be saved. Check your connection and try again.'));
  assert.ok(profile.includes('Email preference could not be saved. Check your connection and try again.'));
  assert.ok(profile.includes("finally{button.disabled=false}"));
});

test('employer portal submission handlers always re-enable controls after network errors', () => {
  assert.ok(employer.includes('Verification submission could not complete'));
  assert.ok(employer.includes('Private job submission could not complete'));
  assert.ok(employer.includes('International job submission could not complete'));
  assert.ok(employer.includes("finally{$('submitVerification').disabled=false}"));
  assert.ok(employer.includes("finally{$('submitPrivate').disabled=false}"));
  assert.ok(employer.includes("finally{$('submitInternational').disabled=false}"));
});

test('employer auth handlers recover from rejected network requests', () => {
  assert.match(employerAuth, /Registration could not complete\. Check your connection and try again/);
  assert.match(employerAuth, /Sign in could not complete\. Check your connection or account details/);
  assert.match(employerAuth, /finally\{busy=false;\$\('registerBtn'\)\.disabled=false\}/);
  assert.match(employerAuth, /finally\{busy=false;\$\('loginBtn'\)\.disabled=false\}/);
  assert.match(employerAuth, /await sb\.auth\.signOut\(\)\.catch\(\(\)=>\{\}\)/);
});

test('resume open and delete actions recover from network errors without stale metadata', () => {
  const profile = read('student-profile.html');
  assert.match(profile, /const popup=window\.open\('about:blank','_blank'\)/);
  assert.match(profile, /Unable to open resume\. Check your connection and try again/);
  assert.match(profile, /finally\{view\.disabled=false\}/);
  assert.match(profile, /Unable to delete resume\. Check your connection and try again/);
  assert.match(profile, /finally\{del\.disabled=false\}/);
  assert.match(profile, /Resume record was deleted, but its private file could not be removed/);
  assert.match(profile, /from\('candidate_resumes'\)\.delete\(\)\.eq\('id',r\.id\)\.eq\('user_id',user\.id\)/);
});

test('resume library load handles rejected network requests without an unhandled promise', () => {
  const profile = read('student-profile.html');
  const start = profile.indexOf('async function loadResumes()');
  const end = profile.indexOf("$('uploadResume').addEventListener", start);
  assert.ok(start >= 0 && end > start);
  const loader = profile.slice(start, end);
  assert.match(loader, /try\{const \{data,error\}=await db\.from\('candidate_resumes'\)/);
  assert.match(loader, /catch\(err\)\{box\.textContent='Unable to load resumes\. Check your connection and try again\./);
});


test('private employer submissions are stored as drafts and routed through the review RPC', () => {
  assert.match(employer, /from\('job_posting_drafts'\)\.insert\(\{company_id:currentCompany\.id,user_id:user\.id,draft\}\)\.select\('id'\)\.single\(\)/);
  assert.match(employer, /rpc\('tc_submit_company_job_draft_for_review',\{p_draft_id:created\.id\}\)/);
  assert.match(employer, /draft_status:'draft'/);
  assert.match(employer, /Private job submitted for Admin review\. It will be public only after approval\./);
  assert.match(employer, /finally\{\$\('submitPrivate'\)\.disabled=false\}/);
});

test('international employer submissions remain pending and unpublished until review', () => {
  assert.match(employer, /from\('international_jobs'\)\.insert\(payload\)/);
  assert.match(employer, /status:'pending_review',published_at:null/);
  assert.match(employer, /International job submitted for Admin review\. It is not public until approved and published\./);
  assert.match(employer, /country\.country_code==='IN'/);
  assert.match(employer, /finally\{\$\('submitInternational'\)\.disabled=false\}/);
});

test('Super Admin company verification decisions require MFA and documented review', () => {
  const admin = read('super-admin-companies.html');
  assert.match(admin, /if\(!\(await window\.tcRequireAdminMfa\(sb\)\)\)return/);
  assert.match(admin, /rpc\('tc_review_company_market_verification'/);
  assert.match(admin, /enter at least 20 characters explaining the checks and decision/);
  assert.match(admin, /Confirm that you independently checked the legal identity/);
  assert.match(admin, /decision==='rejected'.*Reject this company verification request/s);
});



test('company table privilege migration revokes every direct write column and allows only profile edits', () => {
  const migration = read('supabase/migrations/20261217014000_restrict_company_table_privileges.sql');
  assert.ok(migration.includes('revoke truncate, trigger, references, maintain'));
  assert.ok(migration.includes('from anon, authenticated;'));
  assert.ok(migration.includes('revoke insert, update'));
  const columns = [
    'id', 'owner_user_id', 'company_name', 'company_slug', 'description',
    'website_url', 'logo_path', 'industry', 'company_size', 'registration_number',
    'verification_status', 'created_at', 'updated_at',
    'private_jobs_verification_status',
    'international_jobs_verification_status'
  ];
  const insertStart = migration.indexOf('revoke insert (');
  const insertEnd = migration.indexOf(')\non table public.companies from authenticated;', insertStart);
  const updateStart = migration.indexOf('revoke update (');
  const updateEnd = migration.indexOf(')\non table public.companies from authenticated;', updateStart);
  assert.ok(insertStart >= 0 && insertEnd > insertStart, 'complete INSERT column revoke must exist');
  assert.ok(updateStart > insertStart && updateEnd > updateStart, 'complete UPDATE column revoke must exist');
  const insertRevoke = migration.slice(insertStart, insertEnd);
  const updateRevoke = migration.slice(updateStart, updateEnd);
  for (const column of columns) {
    assert.ok(insertRevoke.includes(column), 'INSERT privilege not revoked for: ' + column);
    assert.ok(updateRevoke.includes(column), 'UPDATE privilege not revoked for: ' + column);
  }
  assert.ok(migration.includes('grant update ('));
  const grantStart = migration.indexOf('grant update (');
  const grantEnd = migration.indexOf(')\non table public.companies to authenticated;', grantStart);
  assert.ok(grantEnd > grantStart, 'profile UPDATE allowlist must be explicit');
  const allowedGrant = migration.slice(grantStart, grantEnd);
  for (const allowed of ['company_name', 'description', 'website_url', 'industry', 'company_size', 'updated_at']) {
    assert.ok(allowedGrant.includes(allowed), 'missing allowed profile column: ' + allowed);
  }
  assert.ok(!allowedGrant.includes('verification_status'), 'verification fields must not be directly editable');
  assert.ok(!migration.toLowerCase().includes('grant insert'), 'direct client INSERT must remain revoked');
  assert.ok(migration.includes('to authenticated;'));
  assert.ok(migration.includes('commit;'));
});


test('company profile updates stay within the six-column allowlist and recover from rejected requests', () => {
  assert.match(employer, /from\('companies'\)\.update\(updates\)\.eq\('id',currentCompany\.id\)\.eq\('owner_user_id',user\.id\)/);
  assert.match(employer, /const updates=\{company_name:name,industry:.*?company_size:.*?website_url:.*?description:.*?updated_at:/);
  assert.match(employer, /Profile save could not complete\. Check your connection and try again\./);
  assert.match(employer, /finally\{btn\.disabled=false\}/);
  assert.match(employer, /const selected=\$\('companySelect'\)\.selectedOptions\[0\];if\(selected\)/);
});

test('company verification resubmission recovers from network failures and unlocks the real send button', () => {
  assert.match(employer, /rpc\('tc_company_resubmit_verification'/);
  assert.match(employer, /const btn=\$\('sendResponse'\);btn\.disabled=true/);
  assert.match(employer, /Response could not be sent\. Check your connection and try again\./);
  assert.match(employer, /finally\{btn\.disabled=false\}/);
});


test('Super Admin company verification queue and decisions recover from rejected network requests', () => {
  const admin = read('super-admin-companies.html');
  assert.match(admin, /async function load\(\)\{note\('நிறுவனப் பதிவுகள் ஏற்றப்படுகின்றன\.\.\.'\);try\{/);
  assert.match(admin, /நிறுவனப் பதிவுகளை ஏற்ற முடியவில்லை\. இணைய இணைப்பைச் சரிபார்த்து மீண்டும் முயற்சிக்கவும்/);
  assert.match(admin, /b\.disabled=true;try\{const \{error\}=await sb\.rpc\('tc_review_company_market_verification'/);
  assert.match(admin, /verification review could not complete\. இணைய இணைப்பைச் சரிபார்த்து மீண்டும் முயற்சிக்கவும்/);
  assert.match(admin, /finally\{b\.disabled=false\}/);
  assert.match(admin, /window\.tcRequireAdminMfa\(sb\)/);
});

test('Government Job Directory requires a verified Super Admin role and MFA before loading or changing records', () => {
  const adminJobs = read('super-admin-government-jobs.html');
  assert.match(adminJobs, /async function authorize\(\)[\s\S]*?sb\.auth\.getUser\(\)/);
  assert.match(adminJobs, /sb\.from\('user_roles'\)\.select\('role'\)\.eq\('user_id',user\.id\)\.eq\('role','super_admin'\)/);
  assert.match(adminJobs, /if\(!\(await window\.tcRequireAdminMfa\(sb\)\)\)return false/);
  assert.match(adminJobs, /\(async\(\)=>\{if\(await authorize\(\)\)\{await loadStats\(\);await loadRows\(\);\}\}\)\(\)/);
});

test('government publication validator accepts only complete records with a valid official link and live deadline', () => {
  const adminJobs = read('super-admin-government-jobs.html');
  const start = adminJobs.indexOf('function validateGovernmentPublication(row)');
  const end = adminJobs.indexOf('async function saveநிலை', start);
  assert.ok(start >= 0 && end > start, 'publication validator should be present as a standalone function');
  const validate = new Function(adminJobs.slice(start, end) + '; return validateGovernmentPublication;')();
  const valid = {
    job_title: 'Government Recruitment',
    description: 'Official recruitment details and eligibility.',
    department_name: 'Public Department',
    education_level: 'Degree',
    official_notification_url: 'https://example.gov.in/notification.pdf'
  };
  assert.equal(validate(valid), '', 'a complete record without a closing deadline remains eligible');
  assert.match(validate({...valid, official_notification_url: 'javascript:alert(1)'}), /valid HTTP or HTTPS/);
  assert.match(validate({...valid, official_notification_url: 'not-a-url'}), /valid HTTP or HTTPS/);
  assert.match(validate({...valid, application_deadline: 'not-a-date'}), /not a valid date/);
  assert.match(validate({...valid, application_deadline: '2000-01-01T00:00:00.000Z'}), /deadline has already passed/);
  assert.equal(validate({...valid, application_deadline: new Date(Date.now() + 86400000).toISOString()}), '');
  assert.match(validate({...valid, job_title: '   '}), /job title is required/);
});

test('verified Government notice publisher enforces AAL2 or signed scheduler auth and safe queue controls', () => {
  const publisher = read('supabase/functions/publish-verified-government-notice-reviews/index.ts');
  const atomicSql = read('supabase/migrations/20261129230000_verified_government_job_publisher.sql');
  assert.match(publisher, /userClient\.auth\.getUser\(token\)/);
  assert.match(publisher, /eq\([\"']role[\"'],[\"']super_admin[\"']\)/);
  assert.match(publisher, /getAuthenticatorAssuranceLevel\(token\)/);
  assert.match(publisher, /currentLevel===\"aal2\"/);
  assert.match(publisher, /tc_verify_job_source_scan_signature/);
  assert.match(publisher, /if\(!superAdmin&&!cron\) return reply/);
  assert.match(publisher, /const publish=body\.publish===true/);
  assert.match(publisher, /Math\.max\(1,Math\.min\(20/);
  assert.match(publisher, /if \(!moduleControls\.ok\)[\s\S]*?publication stopped safely/);
  assert.match(publisher, /if \(!isModuleEnabled\(moduleControls, \"government_jobs\"\)\)/);
  assert.match(publisher, /if\(publish && \(lastProcessed\|\|resetCursor\)\)/);
  assert.match(publisher, /tc_publish_verified_government_notice/);
  assert.match(atomicSql, /security definer\s+set search_path = ''/i);
  assert.match(atomicSql, /auth\.jwt\(\)->>'role'[\s\S]*?service_role/);
  assert.match(atomicSql, /registered HTTPS source host/);
  assert.match(atomicSql, /r\.category is distinct from 'recruitment'[\s\S]*?r\.ai_extraction_status is distinct from 'completed'/);
  for (const key of ['notice_document_opened','notification_number_verified','dates_verified','vacancies_verified','eligibility_verified','application_link_verified','duplicate_checked','authenticity_risk','apply_url_host_verified']) {
    assert.match(atomicSql, new RegExp(key + "'[\\s\\S]{0,45}is distinct from"));
  }
  assert.match(atomicSql, /coalesce\(v->>'duplicate_status',''\) not in/);
  assert.match(atomicSql, /coalesce\(r\.official_url,''\) !~\* '\^https:\/\/'/);
  assert.match(atomicSql, /revoke all on function private\.tc_publish_verified_government_notice\(uuid\) from public,anon,authenticated/);
  assert.match(atomicSql, /grant execute on function private\.tc_publish_verified_government_notice\(uuid\) to service_role/);
  assert.match(atomicSql, /public\.tc_publish_verified_government_notice\(p_review_id uuid\)[\s\S]*?security invoker/);
  assert.match(atomicSql, /revoke all on function public\.tc_publish_verified_government_notice\(uuid\) from public,anon,authenticated/);
});

test('government job publication requires an official notification and core eligibility details', () => {
  const adminJobs = read('super-admin-government-jobs.html');
  assert.match(adminJobs, /function validateGovernmentPublication\(row\)/);
  assert.match(adminJobs, /row\.job_title/);
  assert.match(adminJobs, /row\.description/);
  assert.match(adminJobs, /row\.employer_name\|\|row\.recruitment_authority\|\|row\.department_name/);
  assert.match(adminJobs, /row\.education_level\|\|row\.qualification_tags/);
  assert.match(adminJobs, /row\.official_notification_url/);
  assert.match(adminJobs, /!\['http:','https:'\]\.includes\(url\.protocol\)/);
  assert.match(adminJobs, /Date\.parse\(row\.application_deadline\)/);
  assert.match(adminJobs, /deadline<Date\.now\(\)/);
  assert.match(adminJobs, /application deadline has already passed/);
  assert.match(adminJobs, /if\(next==='published'\)[\s\S]*?validateGovernmentPublication\(record\)/);
  assert.match(adminJobs, /Publication blocked:/);
});

test('government job status transition sets published_at only when first published or republished', () => {
  const adminJobs = read('super-admin-government-jobs.html');
  assert.match(adminJobs, /const updatePayload=\{status:next,updated_at:new Date\(\)\.toISOString\(\)\}/);
  assert.match(adminJobs, /if\(next==='published'&&old!=='published'\)updatePayload\.published_at=new Date\(\)\.toISOString\(\)/);
  assert.match(adminJobs, /from\('government_jobs'\)\.update\(updatePayload\)/);
});


test('Super Admin company links allow only HTTP(S) and expose secure evidence review controls', () => {
  const admin = read('super-admin-companies.html');
  assert.match(admin, /const safeUrl=v=>\{try\{const u=new URL\(String\(v\|\|''\)\);return \['http:','https:'\]\.includes\(u\.protocol\)\?u\.href:''\}catch\{return ''\}\}/);
  assert.match(admin, /safeUrl\(x\.website_url\)/);
  assert.match(admin, /safeUrl\(x\.official_website\)/);
  assert.match(admin, /rel="noopener noreferrer"/);
  assert.match(admin, /data-documents=/);
  assert.match(admin, /createSignedUrl\(path,300\)/);
  assert.match(admin, /company-verification/);
});

test('company verification uploads are isolated by company, member and request with strict file limits', () => {
  const start = employer.indexOf("async function loadVerificationDocumentList()");
  const end = employer.indexOf("async function loadLookups()", start);
  assert.ok(start >= 0 && end > start, 'verification document handlers must exist');
  const section = employer.slice(start, end);
  assert.match(section, /currentCompany\.id\+'\/'\+user\.id\+'\/'\+activeVerificationRequest\.id/);
  assert.match(section, /const allowed=\['application\/pdf','image\/jpeg','image\/png','image\/webp'\]/);
  assert.match(section, /x\.file\.size>10\*1024\*1024/);
  assert.match(section, /upsert:false/);
  assert.match(section, /contentType:x\.file\.type/);
  assert.match(section, /storage\.from\('company-verification'\)\.upload\(path,x\.file/);
  assert.match(admin, /createSignedUrl\(path,300\)/);
  assert.match(admin, /tcRequireAdminMfa/);
  assert.match(admin, /company-verification/);
});

test('candidate resume access is scoped to the authenticated candidate and uses short-lived links', () => {
  const profile = read('student-profile.html');
  assert.match(profile, /from\('candidate_resumes'\)\.select\([^)]*\)\.eq\('user_id',user\.id\)/);
  assert.match(profile, /from\('candidate_resumes'\)\.delete\(\)\.eq\('id',r\.id\)\.eq\('user_id',user\.id\)/);
  assert.match(profile, /from\('candidate-resumes'\)\.createSignedUrl\(r\.file_path,300\)/);
  assert.match(profile, /from\('candidate-resumes'\)\.remove\(\[r\.file_path\]\)/);
});
