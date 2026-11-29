import { createClient } from "npm:@supabase/supabase-js@2";
import { getDocument } from "npm:pdfjs-dist@4.10.38/legacy/build/pdf.mjs";

const MAX_PDF_BYTES = 12 * 1024 * 1024;
const MAX_TEXT_CHARS = 40000;
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { "content-type": "application/json", "cache-control": "no-store" },
});

function registeredHost(url: string, base: string): boolean {
  try {
    const candidate = new URL(url);
    const source = new URL(base);
    return candidate.protocol === "https:" &&
      (candidate.hostname === source.hostname || candidate.hostname.endsWith("." + source.hostname));
  } catch { return false; }
}

function robotsAllows(text: string, pathname: string): boolean {
  let active = false;
  const blocked: string[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.split("#", 1)[0].trim();
    if (!line) continue;
    const colon = line.indexOf(":");
    if (colon < 0) continue;
    const key = line.slice(0, colon).trim().toLowerCase();
    const value = line.slice(colon + 1).trim();
    if (key === "user-agent") active = value === "*" || /tamilan-careers/i.test(value);
    else if (active && key === "disallow" && value) blocked.push(value);
  }
  return !blocked.some(rule => rule === "/" || pathname.startsWith(rule));
}

async function fetchRegistered(url: string, base: string): Promise<Response> {
  let current = url;
  for (let hop = 0; hop <= 3; hop++) {
    if (!registeredHost(current, base)) throw new Error("Redirect left the registered official source domain");
    const response = await fetch(current, {
      redirect: "manual",
      signal: AbortSignal.timeout(15000),
      headers: { "User-Agent": "TAMILAN-CAREERS official notice reader/1.0", "Accept": "application/pdf,text/plain,*/*" },
    });
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      const location = response.headers.get("location");
      await response.body?.cancel().catch(() => {});
      if (!location || hop === 3) throw new Error("Missing or excessive redirect");
      current = new URL(location, current).toString();
      continue;
    }
    return response;
  }
  throw new Error("Redirect limit reached");
}

async function readPdf(response: Response): Promise<Uint8Array> {
  const declared = Number(response.headers.get("content-length") || "0");
  if (declared > MAX_PDF_BYTES) throw new Error("PDF exceeds 12 MB safety limit");
  const reader = response.body?.getReader();
  if (!reader) throw new Error("PDF response has no readable body");
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_PDF_BYTES) {
        await reader.cancel().catch(() => {});
        throw new Error("PDF exceeds 12 MB safety limit");
      }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const output = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { output.set(chunk, offset); offset += chunk.byteLength; }
  if (output.length < 5 || new TextDecoder().decode(output.slice(0, 5)) !== "%PDF-") {
    throw new Error("Official source did not return a valid PDF document");
  }
  return output;
}

async function extractText(bytes: Uint8Array): Promise<{ text: string; pages: number }> {
  const task = getDocument({ data: bytes, useSystemFonts: true, isEvalSupported: false, disableFontFace: true, verbosity: 0 });
  const pdf = await task.promise;
  const pages: string[] = [];
  try {
    for (let pageNo = 1; pageNo <= pdf.numPages; pageNo++) {
      const page = await pdf.getPage(pageNo);
      const content = await page.getTextContent();
      const line = content.items
        .map((item: unknown) => item && typeof item === "object" && "str" in item ? String((item as {str: unknown}).str) : "")
        .filter(Boolean).join(" ");
      pages.push(line);
      if (pages.join("\n").length >= MAX_TEXT_CHARS) break;
    }
  } finally { await pdf.destroy(); }
  return { text: pages.join("\n").replace(/[ \t]+/g, " ").trim().slice(0, MAX_TEXT_CHARS), pages: pdf.numPages };
}

function extractHints(text: string) {
  const datePatterns = [
    /(?:last date|closing date|apply on or before|application deadline|last date for submission)[^\n]{0,100}/gi,
    /(?:application starts|opening date|start date)[^\n]{0,100}/gi,
  ];
  const dates = datePatterns.flatMap(pattern => [...text.matchAll(pattern)].map(match => match[0].trim())).slice(0, 12);
  const vacancyLines = text.split(/\n/).filter(line => /vacanc|posts?\s*[:=-]|number of posts/i.test(line)).slice(0, 12);
  const qualificationLines = text.split(/\n/).filter(line => /qualification|eligibility|educational|degree|diploma|10th|12th|iti/i.test(line)).slice(0, 12);
  const notificationLines = text.split(/\n/).filter(line => /advertisement no|notification no|reference no|recruitment notice no/i.test(line)).slice(0, 8);
  return { date_hints: dates, vacancy_hints: vacancyLines, qualification_hints: qualificationLines, reference_hints: notificationLines };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok");
  if (req.method !== "POST") return json({ error: "POST only" }, 405);

  const expected = Deno.env.get("GOVERNMENT_MONITOR_SECRET") || "";
  const supplied = req.headers.get("x-monitor-secret") || "";
  if (!expected || supplied.length < 24 || supplied !== expected) return json({ error: "Unauthorized monitor request" }, 401);

  const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  if (!supabaseUrl || !serviceKey) return json({ error: "Server configuration missing" }, 500);

  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return json({ error: "Invalid JSON body" }, 400); }
  const reviewId = typeof body.review_id === "string" ? body.review_id : "";
  if (!/^[0-9a-f-]{36}$/i.test(reviewId)) return json({ error: "A valid review_id is required" }, 400);

  const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: review, error: reviewError } = await admin.from("government_notice_reviews")
    .select("id,source_id,title,official_url,details,verification,status")
    .eq("id", reviewId).maybeSingle();
  if (reviewError) return json({ error: "Could not load notice review", detail: reviewError.message }, 500);
  if (!review) return json({ error: "Notice review not found" }, 404);
  if (review.status !== "pending") return json({ error: "Only pending discovery candidates can be extracted", status: review.status }, 409);

  const { data: source, error: sourceError } = await admin.from("government_notice_sources")
    .select("id,authority,base_url,enabled").eq("id", review.source_id).maybeSingle();
  if (sourceError || !source || !source.enabled) return json({ error: "Registered official source is missing or disabled" }, 409);
  if (!registeredHost(review.official_url, source.base_url)) return json({ error: "Notice URL is outside the registered official domain" }, 400);

  try {
    const robotsUrl = new URL("/robots.txt", source.base_url).toString();
    const robotsResponse = await fetchRegistered(robotsUrl, source.base_url);
    let robots = "";
    if (robotsResponse.status === 200) robots = await robotsResponse.text();
    else if (robotsResponse.status !== 404 && robotsResponse.status !== 410) throw new Error("Could not verify robots.txt access rules");
    if (!robotsAllows(robots, new URL(review.official_url).pathname)) throw new Error("robots.txt disallows this PDF path");

    const response = await fetchRegistered(review.official_url, source.base_url);
    if (!response.ok) throw new Error("Official PDF request returned HTTP " + response.status);
    const contentType = (response.headers.get("content-type") || "").toLowerCase();
    if (!contentType.includes("pdf") && !/\.pdf(?:$|[?#])/i.test(review.official_url)) {
      throw new Error("The registered official URL is not identified as a PDF");
    }
    const bytes = await readPdf(response);
    const extracted = await extractText(bytes);
    if (extracted.text.length < 80) {
      return json({ ok: false, review_id: reviewId, reason: "PDF contains too little extractable text; it may be a scanned image. Human review/OCR is required.", bytes: bytes.length, pages: extracted.pages }, 422);
    }

    const previousDetails = review.details && typeof review.details === "object" ? review.details : {};
    const previousVerification = review.verification && typeof review.verification === "object" ? review.verification : {};
    const hints = extractHints(extracted.text);
    const details = {
      ...previousDetails,
      pdf_extraction: {
        status: "completed",
        extracted_at: new Date().toISOString(),
        pages: extracted.pages,
        bytes: bytes.length,
        text_length: extracted.text.length,
        method: "pdfjs-text-layer",
        hints,
        note: "Extracted text and pattern hints are unverified. They are not publication approval or a substitute for human/source fact verification.",
      },
      extracted_notice_text: extracted.text,
    };
    const verification = {
      ...previousVerification,
      notice_document_opened: true,
      pdf_content_type_verified: true,
      dates_verified: false,
      vacancies_verified: false,
      eligibility_verified: false,
      application_link_verified: false,
      duplicate_checked: previousVerification.duplicate_checked === true,
    };
    const { error: updateError } = await admin.from("government_notice_reviews")
      .update({ details, verification, updated_at: new Date().toISOString() })
      .eq("id", reviewId).eq("status", "pending");
    if (updateError) return json({ error: "PDF extracted but review record update failed", detail: updateError.message }, 500);

    return json({
      ok: true,
      review_id: reviewId,
      source_authority: source.authority,
      pages: extracted.pages,
      extracted_characters: extracted.text.length,
      hints,
      publication_allowed: false,
      note: "PDF text was extracted from the registered official source. Dates, vacancies, eligibility and Apply URL remain unverified; this function never publishes jobs.",
    });
  } catch (error) {
    return json({ error: "Official PDF extraction failed", detail: String(error).slice(0, 300) }, 422);
  }
});
