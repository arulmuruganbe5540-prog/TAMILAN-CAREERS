const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');
const html=fs.readFileSync('index.html','utf8');const bridge=fs.readFileSync('assets/js/tc-demo-frontend-bridge.js','utf8');const adapter=fs.readFileSync('assets/js/tc-demo-backend.js','utf8');
test('approved Tamil UI is preserved and Supabase bridge is loaded after it',()=>{assert.match(html,/<html lang="ta">/);assert.match(html,/#14083f/);assert.match(html,/window\.TCDemoUI=\{S,A,FORMS,render,toast,go,readPost\}/);assert.ok(html.indexOf('assets/js/tc-demo-backend.js')<html.indexOf('assets/js/tc-demo-frontend-bridge.js'));assert.doesNotMatch(html,/டெமோ உள்நுழைவு:/);assert.doesNotMatch(html,/admin123|govt123|job123|emp123|seeker123/);assert.doesNotMatch(html,/const GH=|const central=\[/);});
test('prototype records are cleared before database data loads',()=>{assert.match(bridge,/function clearDemo\(\)/);assert.match(bridge,/\['jobs','seekers','employers','admins','cands','apps','logs'\]\.forEach\(k=>S\[k\]\.splice\(0\)\)/);assert.ok(bridge.lastIndexOf('clearDemo();')<bridge.lastIndexOf('refresh();'));assert.match(bridge,/B\.listPublicJobs\(\{\}\)/);});
test('auth, applications, saved jobs and moderation use Supabase adapter',()=>{for(const m of ['signIn','signUp','registerEmployer','submitEmployerVerification','signOut','createJob','listEmployerApplications','submitApplication','toggleSavedJob','updateJobStatus'])assert.match(bridge,new RegExp('B\\.'+m+'\\('));});
test('prototype-only features do not claim fake success',()=>{assert.match(bridge,/பாதுகாப்பான Server இணைப்பு முடிந்ததும் இயக்கப்படும்/);assert.doesNotMatch(bridge,/Backup தயார் \(டெமோ\)|சோதனை அறிவிப்பு அனுப்பப்பட்டது \(டெமோ\)/);});
test('employer application feed does not expose applicant profile rows',()=>{assert.match(adapter,/jobs!inner\(id,title,organization,employer_id,category\)/);assert.doesNotMatch(adapter,/profiles!job_applications_applicant_id_fkey/);});

test('seeker alert form persists only the signed-in user preferences',()=>{assert.match(bridge,/FORMS\.alerts=async f=>/);assert.match(bridge,/B\.saveJobAlertPreferences/);assert.match(bridge,/d\.getAll\('via'\)/);assert.match(bridge,/விருப்பங்கள் சேமிக்கப்பட்டு மீண்டும் சரிபார்க்கப்பட்டன/);});

test('seeker profile edit form saves only supported profile fields through Supabase',()=>{assert.match(html,/data-f="seekProfile"/);assert.match(html,/\['profile','சுயவிவரத்தைத் திருத்து'\]/);assert.match(bridge,/FORMS\.seekProfile=async f=>/);assert.match(bridge,/B\.updateProfile\(fields\)/);assert.match(bridge,/skills:v\(d,'skills'\)\.split\(','\)/);assert.match(bridge,/job_preferences:d\.getAll\('pref'\)/);});

test('Admin company verification review uses the secured RPC and signed document links',()=>{
  assert.match(adapter,/async function listEmployerVerificationRequests\(\)/);
  assert.match(adapter,/db\.rpc\('review_employer_verification_request'/);
  assert.match(adapter,/if \(!context\.adminRole\) throw new Error\('Admin அனுமதி தேவை\.'/);
  assert.match(bridge,/B\.listEmployerVerificationRequests\(\)/);
  assert.match(bridge,/A\.reviewVerification=async t=>/);
  assert.match(html,/data-a="reviewVerification"/);
  assert.match(html,/\['emp','நிறுவன சரிபார்ப்பு'\]/);
  assert.match(adapter,/createSignedUrl\(path, 300\)/);
});

test('Super Admin broadcast notifications use protected database RPC and history',()=>{assert.match(adapter,/async function listAdminNotifications\(\)/);assert.match(adapter,/async function sendBroadcastNotification\(title, body, targetUrl\)/);assert.match(adapter,/db\.rpc\('tc_send_broadcast_notification'/);assert.match(adapter,/context\.adminRole !== 'super_admin'/);assert.match(bridge,/B\.listAdminNotifications\(\)/);assert.match(bridge,/B\.sendBroadcastNotification\(/);assert.match(bridge,/FORMS\.broadcastNotification=async f=>/);assert.match(html,/data-f="broadcastNotification"/);assert.match(html,/அனைத்து உறுதிப்படுத்தப்பட்ட பயனர்களுக்கும் அனுப்ப ஒப்புக்கொள்கிறேன்/);});

test('signed-in user notification inbox loads owner rows and marks them read',()=>{assert.match(bridge,/B\.listNotifications\(\)/);assert.match(bridge,/A\.readNotification=async t=>/);assert.match(bridge,/B\.markNotificationRead\(item\.id\)/);assert.match(html,/function userNotificationPanel\(\)/);assert.match(html,/\['notifications','அறிவிப்புகள்'\]/);assert.match(html,/data-a="readNotification"/);});


test('seeker alert settings clearly disclose in-app-only delivery and inbox unread count',()=>{assert.match(html,/வெளிப்புற அனுப்பும் சேவை இன்னும் இணைக்கப்படவில்லை/);assert.match(html,/const unreadNotifications=\(S\.userNotifications\|\|\[\]\)\.filter\(n=>!n\.read_at\)\.length/);assert.match(html,/அறிவிப்புகள்'\+\(unreadNotifications\?/);});
test('saving job alert preferences explicitly re-reads and verifies persisted settings before confirmation',()=>{const start=bridge.indexOf("FORMS.alerts=async f=>"),end=bridge.indexOf("document.addEventListener('change'",start),handler=bridge.slice(start,end);assert.match(handler,/B\.saveJobAlertPreferences/);assert.match(handler,/const verified=await B\.getJobAlertPreferences\(\)/);assert.match(handler,/JSON\.stringify\(verified\)!==JSON\.stringify\(preferences\)/);assert.match(handler,/if\(S\.session\)S\.session\.jobAlerts=verified/);assert.match(handler,/catch\(e\)\{err\(e\);\}/);});

test('confirmed employer can upload verification documents from dashboard and reuse an active request',()=>{assert.match(html,/data-f="empVerificationUpload"/);assert.match(html,/மின்னஞ்சல் உறுதிப்படுத்திய பிறகும்/);assert.match(bridge,/FORMS\.empVerificationUpload=async f=>/);assert.match(bridge,/B\.submitEmployerVerification\(\{\}, \{\[kind\]:file\}\)/);assert.match(adapter,/\.in\('status', \['pending','under_review','more_information'\]\)/);assert.match(adapter,/existing\.data \|\| await createVerificationRequest\(employer\.id\)/);});


test('seeker registration persists profile metadata, handles email confirmation, and loads the authenticated dashboard',()=>{
  const start=bridge.indexOf("FORMS.seekReg=async f=>"),end=bridge.indexOf("FORMS.empLogin=",start),handler=bridge.slice(start,end);
  assert.match(handler,/B\.signUp\(v\(d,'email'\),pw/);
  for(const field of ['full_name','phone','date_of_birth','state','qualification','experience_years','skills','job_preferences','passport_available'])assert.match(handler,new RegExp(field));
  assert.match(handler,/if\(r\.needsEmailConfirmation\)\{toast\(/);
  assert.ok(handler.indexOf('if(r.needsEmailConfirmation)')<handler.indexOf("B.uploadResume"));
  assert.match(handler,/await refresh\(\);S\.seekTab='dash';render\(\)/);
  assert.match(adapter,/emailRedirectTo: global\.location\.origin \+ '\/#seeker'/);
});

test('employer registration preserves application metadata through email confirmation and supports immediate document submission',()=>{
  const start=bridge.indexOf("FORMS.empReg=async f=>"),end=bridge.indexOf("FORMS.admLogin=",start),handler=bridge.slice(start,end);
  assert.match(handler,/B\.registerEmployer\(v\(d,'email'\),pw,a\)/);
  assert.match(handler,/if\(r\.needsEmailConfirmation\)\{toast\(/);
  assert.ok(handler.indexOf('if(r.needsEmailConfirmation)')<handler.indexOf("B.submitEmployerVerification"));
  assert.match(handler,/await refresh\(\);S\.empTab='dash';render\(\)/);
  assert.match(adapter,/employer_application: application/);
  assert.match(adapter,/emailRedirectTo: global\.location\.origin \+ '\/#employer'/);
  assert.match(adapter,/if \(!result\.data\.session\)/);
});


test('production-facing demo uses the apex canonical and does not expose demo-mode labels',()=>{assert.match(html,/<link rel="canonical" href="https:\/\/tamilancareers\.in\/">/);assert.match(html,/<meta property="og:url" content="https:\/\/tamilancareers\.in\/">/);assert.doesNotMatch(html,/https:\/\/www\.tamilancareers\.in\//);assert.doesNotMatch(html,/டெமோ பேனல்|டெமோ பதிப்பு/);});
