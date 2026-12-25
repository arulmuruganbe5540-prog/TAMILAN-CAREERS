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
    if not slug or len(slug) > 120:
        raise RuntimeError("A published job has no safe canonical slug.")
    return slug


def fetch_jobs() -> list[dict]:
    api = constant("TC_SUPABASE_URL").rstrip("/")
    key = constant("TC_SUPABASE_PUBLISHABLE_KEY")
    fields = ",".join([
        "id", "title", "slug", "category", "government_level", "department",
        "organization", "description", "vacancies", "salary_text", "qualification",
        "age_limit", "location", "state", "country", "application_start",
        "application_end", "selection_process", "application_method",
        "official_notification_url", "official_apply_url", "source_url", "status",
        "published_at", "created_at", "updated_at", "meta_title", "meta_description",
        "image_url", "source_verified_at", "metadata"
    ])
    query = urllib.parse.urlencode({
        "select": fields,
        "status": "eq.published",
        "category": "eq.government",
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
        if row.get("status") != "published" or row.get("category") != "government":
            continue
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
    canonical = BASE + "/job/" + urllib.parse.quote(slug, safe="-") + "/"
    title = shorten(row.get("meta_title") or (plain(row.get("title")) + " | TAMILAN CAREERS"), 60)
    description = shorten(row.get("meta_description"), 160)
    body = plain(row.get("description"))
    if not description:
        description = shorten(
            plain(row.get("organization") or row.get("department")) + " – " +
            plain(row.get("title")) + ". " + plain(row.get("vacancies")) +
            " vacancies. Check eligibility, dates and official notification.",
            160,
        )
    if not body:
        body = description

    metadata = row.get("metadata") if isinstance(row.get("metadata"), dict) else {}
    notification = plain(metadata.get("notification_number"))
    organization = plain(row.get("organization") or row.get("department") or "Government recruiting authority")
    state = plain(row.get("state") or row.get("location"))
    country = plain(row.get("country")) or "India"
    posted = date_only(row.get("published_at") or row.get("created_at"))
    closing = date_only(row.get("application_end"))
    notice_url = safe_url(row.get("official_notification_url") or row.get("source_url"))
    apply_url = safe_url(row.get("official_apply_url"))
    image_url = safe_url(row.get("image_url"))

    details = [
        ("Recruiting authority", organization),
        ("Vacancies", plain(row.get("vacancies"))),
        ("Qualification", plain(row.get("qualification"))),
        ("Salary", plain(row.get("salary_text"))),
        ("Age limit", plain(row.get("age_limit"))),
        ("Location", state),
        ("Application starts", date_only(row.get("application_start"))),
        ("Last date", closing),
        ("Selection process", plain(row.get("selection_process"))),
        ("Application method", plain(row.get("application_method"))),
        ("Last updated", date_only(row.get("updated_at"))),
        ("Notification number", notification),
    ]
    detail_html = "\n".join(
        "<div class=\"detail\"><dt>" + html.escape(label) + "</dt><dd>" +
        html.escape(value) + "</dd></div>"
        for label, value in details if value
    )
    paragraphs = "\n".join("<p>" + html.escape(p) + "</p>" for p in re.split(r"\n\s*\n", body) if plain(p))
    links = []
    if notice_url:
        links.append('<a class="link" href="' + html.escape(notice_url, quote=True) + '" rel="noopener">Official notification</a>')
    if apply_url:
        links.append('<a class="link primary" href="' + html.escape(apply_url, quote=True) + '" rel="noopener nofollow">Apply on official website</a>')
    link_html = '<div class="actions">' + " ".join(links) + "</div>" if links else ""

    schema = {
        "@context": "https://schema.org",
        "@type": "JobPosting",
        "title": plain(row.get("title")),
        "description": body,
        "datePosted": posted or None,
        "validThrough": closing or None,
        "hiringOrganization": {"@type": "Organization", "name": organization},
        "jobLocation": {
            "@type": "Place",
            "address": {
                "@type": "PostalAddress",
                "addressCountry": "IN" if country.lower() == "india" else country,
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
            {"@type": "ListItem", "position": 1, "name": "Home", "item": BASE + "/"},
            {"@type": "ListItem", "position": 2, "name": "Government Jobs", "item": BASE + "/"},
            {"@type": "ListItem", "position": 3, "name": plain(row.get("title")), "item": canonical},
        ],
    }
    breadcrumb_text = json.dumps(breadcrumb, ensure_ascii=False).replace("<", "\\u003c")
    image_meta = (
        '<meta property="og:image" content="' + html.escape(image_url, quote=True) + '">'
        if image_url else ""
    )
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
<main><div class="crumb"><a href="/">முகப்பு</a> / <a href="/job/">அரசு வேலைகள்</a> / """ + html.escape(plain(row.get("title"))) + """</div>
<article>
<h1>""" + html.escape(plain(row.get("title"))) + """</h1>
<p class="lead">""" + html.escape(organization) + """</p>
<section aria-label="Recruitment details"><h2>Recruitment details</h2><dl class="details">""" + detail_html + """</dl></section>
<section><h2>About this recruitment</h2>""" + paragraphs + """</section>
""" + link_html + """
<p class="notice">Applicants must read the official notification and confirm eligibility, dates, fees and application instructions with the recruiting authority before applying.</p>
</article></main>
<footer>© 2026 TAMILAN CAREERS · Independent recruitment information service.</footer>
</body></html>
"""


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
<h1>தற்போது விண்ணப்பிக்கக்கூடிய அரசு வேலைவாய்ப்புகள்</h1>
<p>அதிகாரப்பூர்வ அறிவிப்புகள், கல்வித்தகுதி, சம்பளம், கடைசி தேதி மற்றும் விண்ணப்பிக்கும் முறையை ஒவ்வொரு வேலைப் பக்கத்திலும் பார்க்கலாம்.</p>
<ul>""" + "".join(items) + """</ul>
</main></body></html>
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


def main() -> None:
    rows = fetch_jobs()
    current_slugs = {}
    for row in rows:
        slug = slug_for(row)
        if slug in current_slugs:
            raise RuntimeError("Duplicate public job slug: " + slug)
        current_slugs[slug] = row

    previous = []
    if MANIFEST.exists():
        try:
            previous = json.loads(MANIFEST.read_text(encoding="utf-8"))
        except (json.JSONDecodeError, TypeError):
            raise RuntimeError("SEO job page manifest is invalid; refusing to overwrite it.")

    for slug, row in current_slugs.items():
        target = JOB_ROOT / slug / "index.html"
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(render_job(row, slug), encoding="utf-8")

    for stale_slug in sorted(set(previous) - set(current_slugs)):
        mark_stale(JOB_ROOT / stale_slug / "index.html")

    JOB_ROOT.mkdir(parents=True, exist_ok=True)
    (JOB_ROOT / "index.html").write_text(render_job_index(current_slugs), encoding="utf-8")

    static_urls = [
        (BASE + "/", TODAY.isoformat(), "1.0"),
        (BASE + "/job/", TODAY.isoformat(), "0.8"),
        (BASE + "/privacy.html", TODAY.isoformat(), "0.3"),
        (BASE + "/disclaimer.html", TODAY.isoformat(), "0.3"),
        (BASE + "/support.html", TODAY.isoformat(), "0.3"),
    ]
    job_urls = [
        (BASE + "/job/" + urllib.parse.quote(slug, safe="-") + "/",
         date_only(row.get("updated_at") or row.get("published_at") or row.get("created_at")) or TODAY.isoformat(),
         "0.8")
        for slug, row in sorted(current_slugs.items())
    ]
    entries = static_urls + job_urls
    xml = ['<?xml version="1.0" encoding="UTF-8"?>',
           '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">']
    for url, lastmod, priority in entries:
        xml.append("  <url><loc>" + html.escape(url) + "</loc><lastmod>" + lastmod +
                   "</lastmod><priority>" + priority + "</priority></url>")
    xml.append("</urlset>")
    (ROOT / "sitemap.xml").write_text("\n".join(xml) + "\n", encoding="utf-8")

    legacy_job_xml = [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ]
    for url, lastmod, priority in job_urls:
        legacy_job_xml.append(
            "  <url><loc>" + html.escape(url) + "</loc><lastmod>" + lastmod +
            "</lastmod><priority>" + priority + "</priority></url>"
        )
    legacy_job_xml.append("</urlset>")
    (ROOT / "job-sitemap-1.xml").write_text(
        "\n".join(legacy_job_xml) + "\n", encoding="utf-8"
    )
    MANIFEST.write_text(json.dumps(sorted(set(previous) | set(current_slugs)), indent=2) + "\n", encoding="utf-8")
    print("Generated", len(current_slugs), "active government job pages; sitemap contains", len(entries), "URLs.")


if __name__ == "__main__":
    main()
