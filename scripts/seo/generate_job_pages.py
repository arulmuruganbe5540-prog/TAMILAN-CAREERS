#!/usr/bin/env python3
"""Build crawlable static pages and sitemap entries for active public government jobs."""
from __future__ import annotations

import datetime as dt
import html
import json
import re
import urllib.parse
import urllib.request
from pathlib import Path
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parents[2]
BASE = "https://tamilancareers.in"
INDEX = (ROOT / "index.html").read_text(encoding="utf-8")
MANIFEST = ROOT / ".seo-generated-job-pages.json"
JOB_ROOT = ROOT / "job"
TODAY = dt.datetime.now(ZoneInfo("Asia/Kolkata")).date()
CATEGORY_META = {
    "government": ("அரசு வேலைகள்", "Government Jobs", "/job/"),
    "private": ("தனியார் வேலைகள்", "Private Jobs", "/private-jobs/"),
    "international": ("சர்வதேச வேலைகள்", "International Jobs", "/international-jobs/"),
}
COUNTRY_CODES = {
    "india": "IN", "united kingdom": "GB", "uk": "GB",
    "argentina": "AR", "belgium": "BE", "türkiye": "TR", "turkey": "TR",
    "united states": "US", "united states of america": "US", "usa": "US", "us": "US",
    "canada": "CA", "australia": "AU", "singapore": "SG", "japan": "JP",
    "germany": "DE", "france": "FR", "netherlands": "NL", "mexico": "MX",
    "ireland": "IE", "united arab emirates": "AE", "uae": "AE",
    "saudi arabia": "SA", "malaysia": "MY", "philippines": "PH",
    "new zealand": "NZ", "south africa": "ZA", "brazil": "BR",
    "poland": "PL", "spain": "ES", "italy": "IT", "sweden": "SE",
    "switzerland": "CH", "hong kong": "HK", "china": "CN",
    "indonesia": "ID", "thailand": "TH", "vietnam": "VN", "pakistan": "PK",
}
EMPLOYMENT_TYPES = {
    "full-time": "FULL_TIME", "full time": "FULL_TIME",
    "part-time": "PART_TIME", "part time": "PART_TIME",
    "contract": "CONTRACTOR", "contractor": "CONTRACTOR",
    "temporary": "TEMPORARY", "intern": "INTERN", "internship": "INTERN",
    "volunteer": "VOLUNTEER", "per diem": "PER_DIEM", "other": "OTHER",
}
PRIVATE_MANIFEST = ROOT / ".seo-generated-private-job-pages.json"
PAGINATION_SCRIPT = """<script>
(function(){
  const list=document.querySelector('main ul');
  if(!list)return;
  const items=Array.from(list.children),size=10;
  const params=new URLSearchParams(location.search);
  let page=Math.max(1,parseInt(params.get('page')||'1',10)||1);
  const total=Math.max(1,Math.ceil(items.length/size));
  const nav=document.createElement('nav');
  nav.id='job-pagination';
  nav.setAttribute('aria-label','Job listing pages');
  nav.style.cssText='display:flex;gap:10px;justify-content:center;align-items:center;flex-wrap:wrap;margin:18px 0';
  list.after(nav);
  function draw(){
    page=Math.min(page,total);
    items.forEach((item,index)=>{item.hidden=index<(page-1)*size||index>=page*size;});
    nav.replaceChildren();
    if(total<=1)return;
    function addButton(label,next,disabled){
      const button=document.createElement('button');
      button.type='button';button.textContent=label;button.disabled=disabled;
      button.style.cssText='border:1px solid #ccd6e2;border-radius:8px;padding:8px 13px;background:#fff;color:#123b83;font:inherit;cursor:pointer';
      button.addEventListener('click',()=>{
        page=next;params.set('page',String(page));
        history.pushState({},'',location.pathname+'?'+params.toString());
        draw();window.scrollTo({top:0,behavior:'smooth'});
      });
      nav.append(button);
    }
    addButton('← முந்தைய 10',page-1,page===1);
    const label=document.createElement('span');
    label.textContent='பக்கம் '+page+' / '+total+' · '+items.length+' வேலைகள்';
    nav.append(label);
    addButton('அடுத்த 10 →',page+1,page===total);
  }
  draw();
  window.addEventListener('popstate',()=>{
    page=Math.max(1,parseInt(new URLSearchParams(location.search).get('page')||'1',10)||1);draw();
  });
})();
</script>"""


INTERNATIONAL_MANIFEST = ROOT / ".seo-generated-international-job-pages.json"


def constant(name: str) -> str:
    match = re.search(r"const " + re.escape(name) + r"='([^']+)'", INDEX)
    if not match:
        raise RuntimeError("Missing public Supabase setting: " + name)
    return match.group(1)


def plain(value) -> str:
    return re.sub(r"\s+", " ", str(value or "")).strip()


def shorten(value, limit: int) -> str:
    text = plain(value)
    if len(text) <= limit:
        return text
    clipped = text[:limit - 1]
    if " " in clipped:
        clipped = clipped.rsplit(" ", 1)[0]
    return clipped.rstrip(" –—-,:;") + "…"


def date_only(value) -> str:
    if not value:
        return ""
    try:
        return dt.date.fromisoformat(str(value)[:10]).isoformat()
    except ValueError:
        return ""


def safe_url(value) -> str:
    value = plain(value)
    try:
        parsed = urllib.parse.urlparse(value)
        return value if parsed.scheme == "https" and parsed.netloc else ""
    except ValueError:
        return ""


def slug_for(row: dict) -> str:
    raw = plain(row.get("slug"))
    slug = re.sub(r"[^a-z0-9-]+", "-", raw.lower()).strip("-")
    if not slug:
        slug = re.sub(r"[^a-z0-9-]+", "-", plain(row.get("id")).lower()).strip("-")
    if not slug:
        raise RuntimeError("A published job has no safe canonical slug.")
    # Keep unusually long source slugs usable without dropping the published job.
    # Add a stable ID suffix so truncation remains deterministic and collision-resistant.
    if len(slug) > 120:
        id_suffix = re.sub(r"[^a-z0-9]+", "", plain(row.get("id")).lower())[-8:]
        if id_suffix:
            slug = slug[:111].rstrip("-") + "-" + id_suffix
        else:
            slug = slug[:120].rstrip("-")
    if not slug:
        raise RuntimeError("A published job has no safe canonical slug.")
    return slug


def fetch_jobs() -> list[dict]:
    api = constant("TC_SUPABASE_URL").rstrip("/")
    key = constant("TC_SUPABASE_PUBLISHABLE_KEY")
    fields = ",".join([
        "id", "title", "slug", "category", "government_level", "department",
        "organization", "description", "vacancies", "salary_text", "qualification",
        "employment_type", "experience_required",
        "age_limit", "location", "state", "country", "application_start",
        "application_end", "selection_process", "application_method",
        "official_notification_url", "official_apply_url", "source_url", "status",
        "published_at", "created_at", "updated_at", "meta_title", "meta_description",
        "image_url", "source_verified_at", "metadata"
    ])
    query = urllib.parse.urlencode({
        "select": fields,
        "status": "eq.published",
        "order": "published_at.desc",
        "limit": "1000",
    })
    request = urllib.request.Request(
        api + "/rest/v1/jobs?" + query,
        headers={"apikey": key, "Accept": "application/json", "User-Agent": "TamilanCareers-SEO/1.0"},
    )
    with urllib.request.urlopen(request, timeout=30) as response:
        if response.status != 200:
            raise RuntimeError("Supabase jobs feed returned HTTP " + str(response.status))
        rows = json.loads(response.read().decode("utf-8"))
    if not isinstance(rows, list):
        raise RuntimeError("Supabase jobs feed did not return a list.")

    active = []
    now = dt.datetime.now(dt.timezone.utc)
    for row in rows:
        if row.get("status") != "published" or row.get("category") not in CATEGORY_META:
            continue

        # A published status alone is not proof that the recruitment details
        # were checked. Require a recorded verification timestamp and a
        # secure primary source URL before making a page indexable.
        verified_at = plain(row.get("source_verified_at"))
        source_url = plain(row.get("official_notification_url") or row.get("source_url"))
        try:
            verified_time = dt.datetime.fromisoformat(verified_at.replace("Z", "+00:00"))
            if verified_time.tzinfo is None:
                verified_time = verified_time.replace(tzinfo=dt.timezone.utc)
        except (TypeError, ValueError):
            print("Skipping job without a valid source verification timestamp:", plain(row.get("title")))
            continue
        if verified_time > now:
            print("Skipping job with a future source verification timestamp:", plain(row.get("title")))
            continue
        try:
            parsed_source = urllib.parse.urlparse(source_url)
            source_is_https = parsed_source.scheme == "https" and bool(parsed_source.netloc)
        except ValueError:
            source_is_https = False
        if not source_is_https:
            print("Skipping job without a secure official/source URL:", plain(row.get("title")))
            continue

        if row.get("category") in {"private", "international"} and not plain(row.get("country")):
            raise RuntimeError("A published external job is missing its verified country; refusing to generate invalid JobPosting data.")
        published = row.get("published_at") or row.get("created_at")
        try:
            posted = dt.datetime.fromisoformat(str(published).replace("Z", "+00:00"))
        except (TypeError, ValueError):
            continue
        if posted.tzinfo is None:
            posted = posted.replace(tzinfo=dt.timezone.utc)
        if posted > now:
            continue
        closing = date_only(row.get("application_end"))
        if closing and dt.date.fromisoformat(closing) < TODAY:
            continue
        active.append(row)
    return active


def render_job(row: dict, slug: str) -> str:
    category = plain(row.get("category"))
    if category not in CATEGORY_META:
        raise RuntimeError("Unsupported public job category: " + category)
    category_ta, category_en, category_path = CATEGORY_META[category]
    canonical = BASE + "/job/" + urllib.parse.quote(slug, safe="-") + "/"
    title = shorten(row.get("meta_title") or (plain(row.get("title")) + " | " + category_en + " | TAMILAN CAREERS"), 60)
    description = shorten(row.get("meta_description"), 160)
    body = plain(row.get("description"))
    if not description:
        description = shorten(
            plain(row.get("organization") or row.get("department")) + " – " +
            plain(row.get("title")) + ". " + plain(row.get("vacancies")) +
            " vacancies. Check eligibility, dates and official application details.",
            160,
        )
    if not body:
        body = description

    metadata = row.get("metadata") if isinstance(row.get("metadata"), dict) else {}
    verified = metadata.get("verified_fields") if isinstance(metadata.get("verified_fields"), dict) else {}
    notification = plain(metadata.get("notification_number"))
    organization = plain(row.get("organization") or row.get("department") or "Recruiting organization")
    state = plain(row.get("state") or row.get("location"))
    country = plain(row.get("country")) or "India"
    posted = date_only(row.get("notice_date") or row.get("published_at") or row.get("created_at"))
    closing = date_only(row.get("application_end"))
    notice_url = safe_url(row.get("official_notification_url") or row.get("source_url"))
    apply_url = safe_url(row.get("official_apply_url"))
    image_url = safe_url(row.get("image_url"))
    employment = plain(row.get("employment_type"))
    employment_code = EMPLOYMENT_TYPES.get(employment.lower())
    experience = plain(row.get("experience_required") or verified.get("experience"))
    skills = plain(verified.get("skills"))

    if category == "government":
        details = [
            ("பணியாளர் தேர்வு அமைப்பு", organization),
            ("காலிப்பணியிடங்கள்", plain(row.get("vacancies"))),
            ("கல்வித் தகுதி", plain(row.get("qualification"))),
            ("சம்பளம்", plain(row.get("salary_text"))),
            ("வயது வரம்பு", plain(row.get("age_limit"))),
            ("பணியிடம்", state),
            ("விண்ணப்பம் தொடங்கும் நாள்", date_only(row.get("application_start"))),
            ("விண்ணப்பிக்க கடைசி நாள்", closing),
            ("தேர்வு முறை", plain(row.get("selection_process"))),
            ("விண்ணப்பிக்கும் முறை", plain(row.get("application_method"))),
            ("கடைசியாகப் புதுப்பிக்கப்பட்டது", date_only(row.get("updated_at"))),
            ("அறிவிப்பு எண்", notification),
        ]
    else:
        details = [
            ("பணியமர்த்தும் நிறுவனம்", organization),
            ("பணியிடம்", state),
            ("நாடு", country),
            ("வேலை வகை", employment),
            ("அனுபவம்", experience),
            ("கல்வித் தகுதி", plain(row.get("qualification"))),
            ("திறன்கள்", skills),
            ("காலிப்பணியிடங்கள்", plain(row.get("vacancies"))),
            ("சம்பளம்", plain(row.get("salary_text"))),
            ("வெளியிடப்பட்ட நாள்", posted),
            ("விண்ணப்பிக்க கடைசி நாள்", closing),
        ]
    detail_html = "\n".join(
        "<div class=\"detail\"><dt>" + html.escape(label) + "</dt><dd>" +
        html.escape(value) + "</dd></div>"
        for label, value in details if value
    )
    paragraphs = "\n".join("<p>" + html.escape(p) + "</p>" for p in re.split(r"\n\s*\n", body) if plain(p))
    links = []
    if notice_url:
        links.append('<a class="link" href="' + html.escape(notice_url, quote=True) + '" rel="noopener">அதிகாரப்பூர்வ அறிவிப்பு / ஆதாரம்</a>')
    if apply_url:
        links.append('<a class="link primary" href="' + html.escape(apply_url, quote=True) + '" rel="noopener nofollow">அதிகாரப்பூர்வ இணையதளத்தில் விண்ணப்பிக்கவும்</a>')
    link_html = '<div class="actions">' + " ".join(links) + "</div>" if links else ""

    country_code = COUNTRY_CODES.get(country.lower(), country)
    schema = {
        "@context": "https://schema.org",
        "@type": "JobPosting",
        "title": plain(row.get("title")),
        "description": body,
        "datePosted": posted or None,
        "validThrough": closing or None,
        "employmentType": employment_code,
        "hiringOrganization": {"@type": "Organization", "name": organization},
        "jobLocation": {
            "@type": "Place",
            "address": {
                "@type": "PostalAddress",
                "addressCountry": country_code,
                **({"addressRegion": state} if state else {}),
            },
        },
        "identifier": (
            {"@type": "PropertyValue", "name": organization, "value": notification}
            if notification else None
        ),
        "directApply": bool(apply_url),
        "url": canonical,
        "mainEntityOfPage": canonical,
    }
    if image_url:
        schema["image"] = image_url
    schema = {key: value for key, value in schema.items() if value is not None}
    schema_text = json.dumps(schema, ensure_ascii=False).replace("<", "\\u003c")
    breadcrumb = {
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        "itemListElement": [
            {"@type": "ListItem", "position": 1, "name": "முகப்பு", "item": BASE + "/"},
            {"@type": "ListItem", "position": 2, "name": category_en, "item": BASE + category_path},
            {"@type": "ListItem", "position": 3, "name": plain(row.get("title")), "item": canonical},
        ],
    }
    breadcrumb_text = json.dumps(breadcrumb, ensure_ascii=False).replace("<", "\\u003c")
    image_meta = (
        '<meta property="og:image" content="' + html.escape(image_url, quote=True) + '">'
        if image_url else ""
    )
    details_heading = "பணி நியமன விவரங்கள்" if category == "government" else "வேலை விவரங்கள்"
    return """<!doctype html>
<html lang="ta">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>""" + html.escape(title) + """</title>
<meta name="description" content=\"""" + html.escape(description, quote=True) + """\">
<meta name="robots" content="index,follow,max-image-preview:large">
<link rel="canonical" href=\"""" + html.escape(canonical, quote=True) + """\">
<meta property="og:type" content="article">
<meta property="og:site_name" content="TAMILAN CAREERS">
<meta property="og:title" content=\"""" + html.escape(title, quote=True) + """\">
<meta property="og:description" content=\"""" + html.escape(description, quote=True) + """\">
<meta property="og:url" content=\"""" + html.escape(canonical, quote=True) + """\">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content=\"""" + html.escape(title, quote=True) + """\">
<meta name="twitter:description" content=\"""" + html.escape(description, quote=True) + """\">
""" + image_meta + """
<script type="application/ld+json" id="jobposting-schema">""" + schema_text + """</script>
<script type="application/ld+json">""" + breadcrumb_text + """</script>
<style>
:root{color-scheme:light;--ink:#17243a;--muted:#526174;--line:#dce4ee;--blue:#123b83}
*{box-sizing:border-box}body{margin:0;background:#f5f7fb;color:var(--ink);font:16px/1.75 system-ui,-apple-system,"Noto Sans Tamil",sans-serif}
header{background:#102e63;color:white;padding:16px 20px}header a{color:white;text-decoration:none;font-weight:800}
main{max-width:820px;margin:28px auto;padding:0 18px}.crumb{font-size:13px;color:var(--muted);margin-bottom:14px}
article{background:white;border:1px solid var(--line);border-radius:18px;padding:clamp(20px,4vw,34px);box-shadow:0 8px 30px #17365d0d}
h1{font-size:clamp(25px,4vw,36px);line-height:1.3;margin:0 0 12px}h2{font-size:21px;margin:26px 0 8px}
.lead{color:var(--muted);margin:0 0 20px}.details{display:grid;grid-template-columns:1fr 1fr;gap:0 20px;border-top:1px solid var(--line);margin-top:20px}
.detail{padding:12px 0;border-bottom:1px solid var(--line);min-width:0}.detail dt{font-size:13px;color:var(--muted);font-weight:700}.detail dd{margin:3px 0 0;font-weight:600;overflow-wrap:anywhere}
.actions{display:flex;flex-wrap:wrap;gap:10px;margin-top:24px}.link{display:inline-block;padding:11px 16px;border:1px solid var(--blue);border-radius:10px;color:var(--blue);text-decoration:none;font-weight:700}.primary{background:var(--blue);color:white}
.notice{margin-top:22px;padding:13px;border-radius:10px;background:#f1f5fb;color:#40536c;font-size:13px}
footer{max-width:820px;margin:0 auto 30px;padding:0 18px;color:var(--muted);font-size:13px}
@media(max-width:560px){.details{grid-template-columns:1fr}main{margin:18px auto}}
</style>
</head>
<body>
<header><a href="/">TAMILAN CAREERS</a></header>
<main><div class="crumb"><a href="/">முகப்பு</a> / <a href=\"""" + html.escape(category_path, quote=True) + """\">""" + html.escape(category_ta) + """</a> / """ + html.escape(plain(row.get("title"))) + """</div>
<article>
<h1>""" + html.escape(plain(row.get("title"))) + """</h1>
<p class="lead">""" + html.escape(organization) + """</p>
<section aria-label="வேலை விவரங்கள்"><h2>""" + html.escape(details_heading) + """</h2><dl class="details">""" + detail_html + """</dl></section>
<section><h2>இந்த வேலை பற்றிய விவரம்</h2>""" + paragraphs + """</section>
""" + link_html + """
<p class="notice">விண்ணப்பிப்பதற்கு முன், அதிகாரப்பூர்வ அறிவிப்பைப் படித்து கல்வித் தகுதி, வயது வரம்பு, தேதிகள், கட்டணம் மற்றும் விண்ணப்பிக்கும் முறையைத் தொடர்புடைய நிறுவனத்தின் இணையதளத்தில் உறுதிப்படுத்திக் கொள்ளவும்.</p>
</article></main>
<footer>© 2026 TAMILAN CAREERS · சுயாதீன வேலைவாய்ப்புத் தகவல் சேவை.</footer>
</body></html>
"""


def write_legacy_route_redirects() -> int:
    """Keep older state, qualification, department and exam URLs working."""
    routes: list[tuple[str, str, str]] = []
    patterns = [
        ("state", r"const ST=\[(.*?)\]\.map"),
        ("qual", r"const QUALS=\[(.*?)\];"),
        ("dept", r"const DEPTS=\[(.*?)\];"),
    ]
    for folder, pattern in patterns:
        match = re.search(pattern, INDEX, re.S)
        if not match:
            raise RuntimeError("Could not read legacy route list for " + folder)
        for slug in re.findall(r"\['([a-z0-9_-]+)'", match.group(1)):
            routes.append((folder, slug, folder + "-" + slug))
    exam_match = re.search(r"const EXAMS=\{(.*?)\n\};", INDEX, re.S)
    if not exam_match:
        raise RuntimeError("Could not read exam route list from index.html")
    for slug in re.findall(r"^\s*([a-z0-9_-]+):\{n:", exam_match.group(1), re.M):
        routes.append(("exam", slug, "exam-" + slug))

    for folder, slug, target in routes:
        page = ROOT / folder / slug / "index.html"
        page.parent.mkdir(parents=True, exist_ok=True)
        document = (
            '<!doctype html><html lang="ta"><head><meta charset="utf-8">'
            '<meta name="viewport" content="width=device-width,initial-scale=1">'
            '<meta name="robots" content="noindex,follow">'
            '<link rel="canonical" href="' + BASE + '/">'
            '<meta http-equiv="refresh" content="0;url=/#' + target + '">'
            '<title>பக்கம் மாற்றப்பட்டது | TAMILAN CAREERS</title></head><body>'
            '<p>இந்தப் பக்கம் புதிய முகவரிக்கு மாற்றப்பட்டுள்ளது. '
            '<a href="/#' + target + '">தொடரவும்</a></p>'
            '<script>location.replace("/#' + target + '")</script></body></html>'
        )
        page.write_text(document, encoding="utf-8")
    return len(routes)


def render_job_index(current_slugs: dict[str, dict]) -> str:
    items = []
    for slug, row in sorted(
        current_slugs.items(),
        key=lambda item: date_only(item[1].get("application_end")) or "9999-12-31",
    ):
        title = plain(row.get("title")) or "அரசு வேலைவாய்ப்பு"
        organization = plain(row.get("organization") or row.get("department"))
        closing = date_only(row.get("application_end"))
        meta = " · ".join(value for value in [organization, ("கடைசி நாள் " + closing) if closing else ""] if value)
        items.append(
            '<li><a href="/job/' + html.escape(urllib.parse.quote(slug, safe="-"), quote=True) +
            '/">' + html.escape(title) + '</a><p>' + html.escape(meta) + '</p></li>'
        )
    description = "தமிழ்நாடு மற்றும் இந்தியா முழுவதும் தற்போது விண்ணப்பிக்கக்கூடிய அரசு வேலை அறிவிப்புகள், தகுதி, கடைசி தேதி மற்றும் அதிகாரப்பூர்வ இணைப்புகள்."
    return """<!doctype html>
<html lang="ta">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>அரசு வேலைவாய்ப்புகள் | TAMILAN CAREERS</title>
<meta name="description" content=\"""" + html.escape(shorten(description, 160), quote=True) + """">
<meta name="robots" content="index,follow,max-image-preview:large">
<link rel="canonical" href=\"""" + BASE + """/job/">
<style>
body{margin:0;background:#f5f7fb;color:#17243a;font:16px/1.7 system-ui,-apple-system,"Noto Sans Tamil",sans-serif}
header{background:#102e63;color:white;padding:16px 20px}header a{color:white;text-decoration:none;font-weight:800}
main{max-width:900px;margin:28px auto;padding:0 18px}h1{line-height:1.35}
ul{list-style:none;padding:0}li{background:white;border:1px solid #dce4ee;border-radius:12px;padding:14px 18px;margin:12px 0}
li a{font-weight:700;color:#123b83;text-decoration:none}li p{margin:4px 0 0;color:#526174;font-size:14px}
</style>
</head>
<body><header><a href="/">TAMILAN CAREERS</a></header>
<main><p><a href="/">முகப்பு</a> / அரசு வேலைகள்</p>
<h1>தற்போது விண்ணப்பிக்கக்கூடிய அரசு வேலைவாய்ப்புகள்</h1>\n<p><a href="/">முகப்பு</a> · <a href="/private-jobs/">தனியார் வேலைகள்</a> · <a href="/international-jobs/">சர்வதேச வேலைகள்</a></p>
<p>அதிகாரப்பூர்வ அறிவிப்புகள், கல்வித்தகுதி, சம்பளம், கடைசி தேதி மற்றும் விண்ணப்பிக்கும் முறையை ஒவ்வொரு வேலைப் பக்கத்திலும் பார்க்கலாம்.</p>
<ul>""" + "".join(items) + """</ul>
</main>""" + PAGINATION_SCRIPT + """</body></html>
"""


def render_category_index(rows: dict[str, dict], category: str) -> str:
    category_ta, category_en, category_path = CATEGORY_META[category]
    canonical = BASE + category_path
    items = []
    schema_items = []
    for position, (slug, row) in enumerate(sorted(
        rows.items(),
        key=lambda item: date_only(item[1].get("application_end")) or "9999-12-31",
    ), start=1):
        title = plain(row.get("title")) or category_ta
        organization = plain(row.get("organization") or row.get("department"))
        location = plain(row.get("country") if category == "international" else row.get("location") or row.get("state"))
        closing = date_only(row.get("application_end"))
        meta = " · ".join(value for value in [
            organization, location, ("கடைசி நாள் " + closing) if closing else ""
        ] if value)
        url = BASE + "/job/" + urllib.parse.quote(slug, safe="-") + "/"
        items.append(
            '<li><a href="/job/' + html.escape(urllib.parse.quote(slug, safe="-"), quote=True) +
            '/">' + html.escape(title) + '</a><p>' + html.escape(meta) + '</p></li>'
        )
        schema_items.append({
            "@type": "ListItem",
            "position": position,
            "name": title,
            "url": url,
        })
    description = (
        "தமிழ்நாடு மற்றும் இந்தியாவில் தற்போது விண்ணப்பிக்கக்கூடிய தனியார் வேலைவாய்ப்புகள், நிறுவன விவரங்கள் மற்றும் அதிகாரப்பூர்வ விண்ணப்ப இணைப்புகள்."
        if category == "private" else
        "உலகம் முழுவதும் தற்போது விண்ணப்பிக்கக்கூடிய சர்வதேச வேலைவாய்ப்புகள், நாடு, நிறுவனம் மற்றும் அதிகாரப்பூர்வ விண்ணப்ப இணைப்புகள்."
    )
    schema = {
        "@context": "https://schema.org",
        "@type": "CollectionPage",
        "name": category_en,
        "url": canonical,
        "mainEntity": {"@type": "ItemList", "itemListElement": schema_items},
    }
    schema_text = json.dumps(schema, ensure_ascii=False).replace("<", "\\u003c")
    empty = '<p class="empty">தற்போது செயலில் உள்ள வேலைப்பதிவுகள் இல்லை. புதிய பதிவுகளுக்காக மீண்டும் பார்க்கவும்.</p>' if not items else ""
    nav = '<nav><a href="/job/">அரசு வேலைகள்</a><a href="/private-jobs/">தனியார் வேலைகள்</a><a href="/international-jobs/">சர்வதேச வேலைகள்</a></nav>'
    return """<!doctype html>
<html lang="ta">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>""" + html.escape(category_ta + " | TAMILAN CAREERS") + """</title>
<meta name="description" content=\"""" + html.escape(shorten(description, 160), quote=True) + """\">
<meta name="robots" content="index,follow,max-image-preview:large">
<link rel="canonical" href=\"""" + html.escape(canonical, quote=True) + """\">
<meta property="og:type" content="website">
<meta property="og:site_name" content="TAMILAN CAREERS">
<meta property="og:title" content=\"""" + html.escape(category_ta + " | TAMILAN CAREERS", quote=True) + """\">
<meta property="og:description" content=\"""" + html.escape(shorten(description, 160), quote=True) + """\">
<meta property="og:url" content=\"""" + html.escape(canonical, quote=True) + """\">
<script type="application/ld+json">""" + schema_text + """</script>
<style>
body{margin:0;background:#f5f7fb;color:#17243a;font:16px/1.7 system-ui,-apple-system,"Noto Sans Tamil",sans-serif}
header{background:#102e63;color:white;padding:16px 20px}header a{color:white;text-decoration:none;font-weight:800}
nav{display:flex;flex-wrap:wrap;gap:14px;margin-top:8px}nav a{color:#dce8ff;font-size:14px}
main{max-width:900px;margin:28px auto;padding:0 18px}h1{line-height:1.35}
ul{list-style:none;padding:0}li{background:white;border:1px solid #dce4ee;border-radius:12px;padding:14px 18px;margin:12px 0}
li a{font-weight:700;color:#123b83;text-decoration:none}li p{margin:4px 0 0;color:#526174;font-size:14px}.empty{background:white;border-radius:12px;padding:18px;color:#526174}
</style>
</head>
<body><header><a href="/">TAMILAN CAREERS</a>""" + nav + """</header>
<main><p><a href="/">முகப்பு</a> / """ + html.escape(category_ta) + """</p>
<h1>தற்போது விண்ணப்பிக்கக்கூடிய """ + html.escape(category_ta) + """</h1>
<p>ஒவ்வொரு வேலைப்பக்கத்திலும் வேலை விவரம், தகுதி, சம்பளம், கடைசி தேதி மற்றும் அதிகாரப்பூர்வ விண்ணப்ப இணைப்பைப் பார்க்கலாம்.</p>
""" + empty + """<ul>""" + "".join(items) + """</ul>
</main>""" + PAGINATION_SCRIPT + """</body></html>
"""



def mark_stale(path: Path) -> None:
    if not path.exists():
        return
    source = path.read_text(encoding="utf-8")
    source = re.sub(
        r'<meta name="robots" content="[^"]*">',
        '<meta name="robots" content="noindex,follow">',
        source,
        count=1,
    )
    source = re.sub(
        r'<script type="application/ld\+json" id="jobposting-schema">.*?</script>\s*',
        "",
        source,
        flags=re.S,
    )
    notice = '<p class="notice">This recruitment page is retained as an archive. The application period may have closed; verify current information with the official authority.</p>'
    if 'class="notice"' not in source:
        source = source.replace("</article>", notice + "</article>")
    path.write_text(source, encoding="utf-8")


def read_manifest(path: Path) -> list[str]:
    if not path.exists():
        return []
    try:
        value = json.loads(path.read_text(encoding="utf-8"))
    except (json.JSONDecodeError, TypeError):
        raise RuntimeError("SEO job page manifest is invalid: " + path.name)
    if not isinstance(value, list):
        raise RuntimeError("SEO job page manifest must be a list: " + path.name)
    return [plain(item) for item in value if plain(item)]


def main() -> None:
    legacy_routes = write_legacy_route_redirects()
    print('Generated', legacy_routes, 'legacy route redirects.')
    rows = fetch_jobs()
    by_category: dict[str, dict[str, dict]] = {key: {} for key in CATEGORY_META}
    all_current: dict[str, dict] = {}
    for row in rows:
        category = plain(row.get("category"))
        slug = slug_for(row)
        if slug in all_current:
            raise RuntimeError("Duplicate public job slug: " + slug)
        all_current[slug] = row
        by_category[category][slug] = row

    previous = set(
        read_manifest(MANIFEST) +
        read_manifest(PRIVATE_MANIFEST) +
        read_manifest(INTERNATIONAL_MANIFEST)
    )

    for slug, row in all_current.items():
        target = JOB_ROOT / slug / "index.html"
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(render_job(row, slug), encoding="utf-8")

    for stale_slug in sorted(previous - set(all_current)):
        mark_stale(JOB_ROOT / stale_slug / "index.html")

    JOB_ROOT.mkdir(parents=True, exist_ok=True)
    (JOB_ROOT / "index.html").write_text(render_job_index(by_category["government"]), encoding="utf-8")

    private_root = ROOT / "private-jobs"
    private_root.mkdir(parents=True, exist_ok=True)
    (private_root / "index.html").write_text(render_category_index(by_category["private"], "private"), encoding="utf-8")

    international_root = ROOT / "international-jobs"
    international_root.mkdir(parents=True, exist_ok=True)
    (international_root / "index.html").write_text(render_category_index(by_category["international"], "international"), encoding="utf-8")

    static_urls = [
        (BASE + "/", TODAY.isoformat(), "1.0"),
        (BASE + "/job/", TODAY.isoformat(), "0.8"),
        (BASE + "/private-jobs/", TODAY.isoformat(), "0.8"),
        (BASE + "/international-jobs/", TODAY.isoformat(), "0.8"),
        (BASE + "/privacy.html", TODAY.isoformat(), "0.3"),
        (BASE + "/about.html", TODAY.isoformat(), "0.4"),
        (BASE + "/terms.html", TODAY.isoformat(), "0.3"),
        (BASE + "/disclaimer.html", TODAY.isoformat(), "0.3"),
        (BASE + "/support.html", TODAY.isoformat(), "0.3"),
    ]
    job_urls = [
        (BASE + "/job/" + urllib.parse.quote(slug, safe="-") + "/",
         date_only(row.get("updated_at") or row.get("published_at") or row.get("created_at")) or TODAY.isoformat(),
         "0.8")
        for slug, row in sorted(all_current.items())
    ]
    def write_urlset(path: Path, urls: list[tuple[str, str, str]]) -> None:
        urlset = [
            '<?xml version="1.0" encoding="UTF-8"?>',
            '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
        ]
        for url, lastmod, priority in urls:
            urlset.append(
                "  <url><loc>" + html.escape(url) + "</loc><lastmod>" + lastmod +
                "</lastmod><priority>" + priority + "</priority></url>"
            )
        urlset.append("</urlset>")
        path.write_text("\n".join(urlset) + "\n", encoding="utf-8")

    # Keep each URL in exactly one child sitemap. sitemap.xml is the sitemap index.
    write_urlset(ROOT / "static-sitemap.xml", static_urls)
    write_urlset(ROOT / "job-sitemap-1.xml", job_urls)
    sitemap_index = [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
        '  <sitemap><loc>' + BASE + '/static-sitemap.xml</loc></sitemap>',
        '  <sitemap><loc>' + BASE + '/job-sitemap-1.xml</loc></sitemap>',
        '</sitemapindex>',
    ]
    (ROOT / "sitemap.xml").write_text(
        "\n".join(sitemap_index) + "\n", encoding="utf-8"
    )
    entries = static_urls + job_urls

    MANIFEST.write_text(json.dumps(sorted(by_category["government"]), indent=2) + "\n", encoding="utf-8")
    PRIVATE_MANIFEST.write_text(json.dumps(sorted(by_category["private"]), indent=2) + "\n", encoding="utf-8")
    INTERNATIONAL_MANIFEST.write_text(json.dumps(sorted(by_category["international"]), indent=2) + "\n", encoding="utf-8")
    print(
        "Generated",
        len(by_category["government"]), "government,",
        len(by_category["private"]), "private, and",
        len(by_category["international"]), "international job pages; sitemap contains",
        len(entries), "URLs."
    )


if __name__ == "__main__":
    main()
