from pathlib import Path
from urllib.parse import urlparse
from html.parser import HTMLParser
import json, re, subprocess, tempfile
import xml.etree.ElementTree as ET
ROOT=Path(__file__).resolve().parents[2]
H=(ROOT/'index.html').read_text(encoding='utf-8'); P=(ROOT/'privacy.html').read_text(encoding='utf-8')
legacy_detail=ROOT/'government-job-details.html'
assert legacy_detail.is_file(), 'legacy government job URL fallback missing'
legacy_html=legacy_detail.read_text(encoding='utf-8')
assert 'name="robots" content="noindex,follow"' in legacy_html
assert 'https://tamilancareers.in/job/' in legacy_html
R=(ROOT/'robots.txt').read_text(encoding='utf-8'); S=(ROOT/'sitemap.xml').read_text(encoding='utf-8'); ST=(ROOT/'static-sitemap.xml').read_text(encoding='utf-8'); LS=(ROOT/'job-sitemap-1.xml').read_text(encoding='utf-8')
class Doc(HTMLParser):
 def __init__(self): super().__init__(); self.ids=[]; self.lang=''; self.head=0; self.title=0; self.in_head=False; self.title_text=[]
 def handle_starttag(self,t,a):
  d=dict(a)
  if t=='html': self.lang=d.get('lang','')
  if 'id' in d:self.ids.append(d['id'])
  if t=='head':self.head+=1
  if t=='title':self.title+=1;self.in_head=self.head>0
 def handle_endtag(self,t):
  if t=='title':self.title=max(0,self.title-1)
  if t=='head':self.head=max(0,self.head-1)
 def handle_data(self,d):
  if self.title:self.title_text.append(d)
d=Doc();d.feed(H)
assert d.lang=='ta' and d.in_head and ''.join(d.title_text).strip()=='Tamilan Careers | Government Jobs'
assert len(d.ids)==len(set(d.ids))
assert '<meta name="robots" content="index,follow,max-image-preview:large">' in H
assert '<link rel="canonical" href="https://tamilancareers.in/">' in H
j=re.search(r'<script type="application/ld\+json">(.*?)</script>',H,re.S); assert j
j=json.loads(j.group(1)); assert j['@type']=='WebSite' and j['name']=='Tamilan Careers' and j['url']=='https://tamilancareers.in/'
assert 'User-agent: *' in R and 'Allow: /' in R and 'Sitemap: https://tamilancareers.in/sitemap.xml' in R
assert "slug:String(row.slug||'')" in H and "j.type==='govt'&&j.slug?'/job/'" in H
ns={'s':'http://www.sitemaps.org/schemas/sitemap/0.9'}
u=ET.fromstring(S)
assert u.tag.endswith('sitemapindex'), 'sitemap.xml must be a sitemap index'
sitemap_locations={x.text for x in u.findall('s:sitemap/s:loc',ns)}
assert sitemap_locations=={'https://tamilancareers.in/static-sitemap.xml','https://tamilancareers.in/job-sitemap-1.xml'}
static_root=ET.fromstring(ST)
job_root=ET.fromstring(LS)
static_urls={x.text for x in static_root.findall('s:url/s:loc',ns)}
legacy_urls={x.text for x in job_root.findall('s:url/s:loc',ns)}
urls=static_urls|legacy_urls
required={'https://tamilancareers.in/','https://tamilancareers.in/job/','https://tamilancareers.in/private-jobs/','https://tamilancareers.in/international-jobs/','https://tamilancareers.in/privacy.html','https://tamilancareers.in/about.html','https://tamilancareers.in/terms.html','https://tamilancareers.in/disclaimer.html','https://tamilancareers.in/support.html'}
assert required==static_urls, 'static sitemap must contain all and only the canonical static pages'
assert len(static_urls)==len(ET.fromstring(ST).findall('s:url/s:loc',ns))
assert len(legacy_urls)==len(ET.fromstring(LS).findall('s:url/s:loc',ns))
assert not (static_urls & legacy_urls), 'a URL must not be duplicated across child sitemaps'
manifest=json.loads((ROOT/'.seo-generated-job-pages.json').read_text(encoding='utf-8'))
private_manifest=json.loads((ROOT/'.seo-generated-private-job-pages.json').read_text(encoding='utf-8'))
international_manifest=json.loads((ROOT/'.seo-generated-international-job-pages.json').read_text(encoding='utf-8'))
all_job_slugs=set(manifest)|set(private_manifest)|set(international_manifest)
expected_job_urls={f'https://tamilancareers.in/job/{slug}/' for slug in all_job_slugs}
legacy_root=ET.fromstring(LS)
legacy_urls={x.text for x in legacy_root.findall('s:url/s:loc',ns)}
assert legacy_urls==expected_job_urls, 'legacy job sitemap must contain only current canonical job pages'
actual_job_urls=legacy_urls
assert actual_job_urls==expected_job_urls, 'job sitemap must contain all and only current canonical job pages'
assert not any(urlparse(url).path=='/job.html' for url in urls), 'non-canonical query job URLs must not be in sitemap'
assert len(urls)==len(expected_job_urls)+len(required), 'sitemap index contains missing or unexpected URLs'
job_index=ROOT/'job'/'index.html'
assert job_index.is_file(), 'government jobs index page missing'
job_index_content=job_index.read_text(encoding='utf-8')
assert '<link rel="canonical" href="https://tamilancareers.in/job/">' in job_index_content
assert all(f'href="/job/{slug}/"' in job_index_content for slug in manifest), 'government jobs index must link every active government job page'
private_index=ROOT/'private-jobs'/'index.html'
international_index=ROOT/'international-jobs'/'index.html'
assert private_index.is_file() and international_index.is_file(), 'private and international category pages missing'
assert 'job-pagination' in (ROOT/'job'/'index.html').read_text(encoding='utf-8')
assert 'முந்தைய 10' in (ROOT/'job'/'index.html').read_text(encoding='utf-8')
assert 'job-pagination' in (ROOT/'private-jobs'/'index.html').read_text(encoding='utf-8')
assert 'job-pagination' in (ROOT/'international-jobs'/'index.html').read_text(encoding='utf-8')
for folder, slug, target in [('state','tn','state-tn'),('qual','10','qual-10'),('dept','psc','dept-psc'),('exam','tnpsc','exam-tnpsc')]:
 legacy=(ROOT/folder/slug/'index.html')
 assert legacy.is_file(), f'legacy route redirect missing: {folder}/{slug}/'
 legacy_html=legacy.read_text(encoding='utf-8')
 assert 'noindex,follow' in legacy_html and f'url=/#'+target in legacy_html
assert "['papers','முந்தைய வினாத்தாள்கள்']" in H and "['results','தேர்வு முடிவுகள்']" in H
assert "official:'https://www.tnpsc.gov.in/'" in H and "official:'https://ssc.gov.in/'" in H
assert "official:'https://upsc.gov.in/'" in H
assert "req:type==='govt'" in H and "!officialSite&&!applyUrl" in H
assert "!j.lic||!d.get('nofee')" in H
assert "['newjob','புதிய வேலைப் பதிவு']" in H and "postForm(S.postType||'govt','super')" in H
private_content=private_index.read_text(encoding='utf-8')
international_content=international_index.read_text(encoding='utf-8')
assert '<link rel="canonical" href="https://tamilancareers.in/private-jobs/">' in private_content
assert '<link rel="canonical" href="https://tamilancareers.in/international-jobs/">' in international_content
assert '"@type": "CollectionPage"' in private_content and '"@type": "ItemList"' in private_content
assert '"@type": "CollectionPage"' in international_content and '"@type": "ItemList"' in international_content
assert all(f'href="/job/{slug}/"' in private_content for slug in private_manifest)
assert all(f'href="/job/{slug}/"' in international_content for slug in international_manifest)
for url in urls:
 assert url.startswith('https://tamilancareers.in/')
for slug in all_job_slugs:
 page=ROOT/'job'/slug/'index.html'
 assert page.is_file(), f'generated job page missing: {slug}'
 content=page.read_text(encoding='utf-8')
 canonical=f'<link rel="canonical" href="https://tamilancareers.in/job/{slug}/">'
 assert canonical in content, f'canonical URL mismatch: {slug}'
 assert '"@type": "JobPosting"' in content, f'JobPosting schema missing: {slug}'
assert (ROOT/'scripts/seo/generate_job_pages.py').is_file()
assert '<link rel="canonical" href="https://tamilancareers.in/privacy.html">' in P
D=(ROOT/'disclaimer.html').read_text(encoding='utf-8')
C=(ROOT/'support.html').read_text(encoding='utf-8')
A=(ROOT/'admin.html').read_text(encoding='utf-8')
assert '<link rel="canonical" href="https://tamilancareers.in/disclaimer.html">' in D
assert '<link rel="canonical" href="https://tamilancareers.in/support.html">' in C
assert 'Contact &amp; Complaint' in H
assert 'Contact Us</a>' not in H
assert 'Copyright © 2026 Tamil Nadu Job News. All Rights Reserved.' in H
assert 'Copyright © 2026 TAMILAN CAREERS. All Rights Reserved.' not in H
assert '<meta name="robots" content="noindex,nofollow">' in A
subprocess.run(['python3','-m','py_compile',str(ROOT/'scripts/seo/generate_job_pages.py')],check=True)
nav=H[H.index('function shell('):H.index('/* ---------- public pages ---------- */')]
assert "['govt','அரசு வேலை']" in nav and "['private','தனியார் வேலை']" in nav and "['intl','வெளிநாட்டு வேலை']" in nav
r=H[H.index('function render()'):H.index('/* ---------- events ---------- */')]
assert "case 'private':h=pPrivate();break;" in r and "case 'intl':h=pIntl();break;" in r
assert "const pages=Math.ceil(arr.length/pageSize)" in H and "அடுத்த ${pageSize}" in H and "முந்தைய ${pageSize}" in H
assert "list(g,'தற்போது அரசு வேலை அறிவிப்புகள் இல்லை.',4,true)" in H
assert "function govtShortCard(j)" in H and "மேலும் விவரம் →" in H
assert "border:3px solid #b88718" in H and "border:3px solid #2864a8" in H and "border:3px solid #21835f" in H
assert "govtTab:'all'" in H and "['all','அனைத்து அரசு வேலைகள்']" in H
assert "case 'employer':h=pEmployer();break;" in r
home=H[H.index('function pHome()'):H.index('function pSearch()')]
assert all(x in home for x in ["byType('govt')","byType('pvt')","byType('intl')"])
assert "const preview=(arr,type,label,href,empty)=>" in home
assert "arr.slice(0,3).map(jobCard)" in home
assert "மொத்தம் ${arr.length} வேலைவாய்ப்புகள்" in home
assert 'href="#${href}"' in home
assert all(x in home for x in ["preview(g,'govt','அரசு வேலைகள்','govt',", "preview(p,'pvt','தனியார் வேலைகள்','private',", "preview(i,'intl','வெளிநாட்டு வேலைகள்','intl',"])
assert 'jobsBlock' not in home
assert "S.publicFeed.status==='loading'" in H and "S.publicFeed.status==='error'" in H
job=H[H.index('function pJob('):H.index('function loginUI(')]
assert "!['govt','pvt','intl'].includes(j.type)" in job and '<table' not in job.lower() and 'detail-list' in job
assert '<table' not in H[H.index('function jobCard('):H.index('const list=')].lower()
for x in ['admin123','govt123','job123','seeker123','emp123','tc_sa','karthik@example.com','sangeetha@example.com','irfan@example.com','divya@example.com','ca-pub-0000000000000000','G-XXXXXXXXXX']:
 assert x not in H, f'demo data/placeholder remains: {x}'
assert 'admins:[], employers:[], seekers:[], cands:[]' in H
assert 'No fabricated job listings are shipped.' in H and not re.search(r'(?<!function )addJob\(\{',H)
assert 'S.seekers.push(u)' not in H and 'S.employers.push(e)' not in H and 'S.apps.push({job:' not in H
assert 'PBKDF2' not in H and 'FORMS.gSign' not in H and 'function runAuto(){toast(' in H
assert 'S.settings.auto={on:false' in H and "localStorage.setItem('tc_theme'" in H and "localStorage.getItem('tc_theme'" in H
assert "localStorage.setItem('tc_state_v1'" not in H and "localStorage.setItem('tc_draft_v1'" not in H
assert 'function currentGovtJob(j,now=Date.now())' in H
assert 'published<now-10*864e5' not in H and 'published>now' in H
assert "j.application_end||j.lastDate" in H and "['govt','pvt','intl'].includes(j.type)&&j.status==='published'&&currentGovtJob(j)" in H
assert 'category=in.(government,private,international)' in H and 'AbortController' in H and 'retryJobs' in H
assert 'sessionStorage.setItem(RK,JSON.stringify({h:location.hash,y:window.scrollY,l:LANG,t:Date.now()}))' in H
assert 'சமூகப் பிரிவு' not in H and 'ads:false' in H and "adsense:''" in H
for x in ['signInWithPassword','auth.signUp','signInWithOtp','verifyOtp','signInWithOAuth','tcRestoreAuth','tcAuthProfile']:
 assert x in H
for x in ["tcAuthClient.from('jobs').update","tcAuthClient.from('employers').update","verification_status:status","tcAuthProfile(data.user)"]:
 assert x in H
assert "வேலை அறிவிப்பு சேமிப்பு மற்றும் அதிகாரப்பூர்வ மூலச் சரிபார்ப்பு சேவை இணைக்கப்படும் வரை வெளியிட முடியாது." in H
assert 'Supabase Auth' in P and 'பிறந்த தேதி' in P
assert 'சேமித்த வேலைகள்' in P and 'விண்ணப்பப் பதிவுகள்' in P
assert 'local/session storage' in P.lower() and 'session storage' in P.lower()
f=re.search(r"const fmt=d=>d\?new Date\(d\)\.toLocaleDateString\(.*?\{(.*?)\}\):'—'",H); assert f and "timeZone:'Asia/Kolkata'" in f.group(1)
scripts=re.findall(r'<script(?![^>]*application/ld\+json)[^>]*>(.*?)</script>',H,re.S); assert scripts
with tempfile.NamedTemporaryFile('w',suffix='.js',encoding='utf-8') as t:
 t.write('\n'.join(scripts));t.flush();subprocess.run(['node','--check',t.name],check=True)
ANALYZER=(ROOT/'supabase/functions/analyze-external-job-candidates/index.ts').read_text(encoding='utf-8')
assert '.in("verification->analysis->editorial->>status", ["failed", "not_attempted"])' in ANALYZER
assert 'aiReview.human_approval_required === false' not in ANALYZER
assert 'Generate an original draft for every AI-eligible candidate' in ANALYZER
AI_ADMIN=(ROOT/'ai-super-admin.html').read_text(encoding='utf-8')
assert 'data-gov-editor' in AI_ADMIN and 'function openGovEditor' in AI_ADMIN
assert 'government_notice_source_scan_history' in AI_ADMIN and 'function scanHistoryTable' in AI_ADMIN
assert 'data-action="deleteGov"' in AI_ADMIN and 'published_job_id' in AI_ADMIN
assert "['pending','needs_edit','approved','rejected','published']" not in AI_ADMIN
assert "['pending','needs_review','ready','published','rejected','expired','duplicate','failed']" not in AI_ADMIN
assert "prompt('தமிழ் தலைப்பு'" not in AI_ADMIN
AI_SCRIPTS=re.findall(r'<script(?![^>]*application/ld\+json)[^>]*>(.*?)</script>',AI_ADMIN,re.S)
assert AI_SCRIPTS, 'AI Super Admin inline script missing'
with tempfile.NamedTemporaryFile('w',suffix='.js',encoding='utf-8') as t:
 t.write('\n'.join(AI_SCRIPTS));t.flush();subprocess.run(['node','--check',t.name],check=True)
SUPER=(ROOT/'super-admin.html').read_text(encoding='utf-8')
assert 'href="/#superadmin"' in SUPER and 'href="/ai-super-admin.html"' in SUPER
assert SUPER.index('பழைய Super Admin') < SUPER.index('AI Super Admin')
assert 'தனி Scheduler' in AI_ADMIN
assert 'இணைக்கப்படும் வரை' not in AI_ADMIN

SCANNER=(ROOT/'supabase/functions/scan-government-notice-sources/index.ts').read_text(encoding='utf-8')
assert 'robots.txt returned HTTP ' in SCANNER
assert 'robots.txt disallows registered path:' in SCANNER
assert 'rr.status>=200 && rr.status<300' in SCANNER
assert 'text/plain,*/*;q=0.8' in SCANNER
assert 'robotsAllows(robots,pageUrl.pathname)' in SCANNER
assert 'key === "allow"' in SCANNER
assert 'redirect:"manual"' in SCANNER
for legacy,target in {
 'contact-us.html':'/support.html',
 'about-us.html':'/about.html',
 'terms-and-conditions.html':'/terms.html',
 'government-jobs.html':'/job/',
 'state-government-jobs.html':'/job/',
 'central-government-jobs.html':'/job/',
 'degree-government-jobs.html':'/job/',
 'international-jobs.html':'/international-jobs/',
 'private-jobs.html':'/private-jobs/',
}.items():
 page=(ROOT/legacy).read_text(encoding='utf-8')
 assert 'noindex,follow' in page and f'url={target}' in page and f'href="{target}"' in page
PRIVACY=(ROOT/'privacy.html').read_text(encoding='utf-8')
assert 'ரெஸ்யூம்' in PRIVACY and 'Google Analytics 4' in PRIVACY and 'Google AdSense' in PRIVACY
assert 'Resume file upload is not currently enabled' not in PRIVACY
assert 'href="/job/">அரசு வேலை' in H
assert 'href="/private-jobs/">தனியார் வேலை' in H
assert 'href="/international-jobs/">வெளிநாட்டு வேலை' in H
assert 'data-f="saGate"' in H
assert 'saGatePassed=false' in H
assert "S.saGatePassed=true" in H

SUPPORT=(ROOT/'support.html').read_text(encoding='utf-8')
assert '<title>Contact &amp; Complaint | TAMILAN CAREERS</title>' in SUPPORT
assert 'Contact Person: Mangaiyarkarasi' in SUPPORT
assert not re.search(r'[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}', SUPPORT, re.I)
print('Tamilan Careers frontend validation passed.')