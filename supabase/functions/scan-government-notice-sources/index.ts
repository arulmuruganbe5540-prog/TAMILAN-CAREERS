function tokenHasAal2(token:string){try{const part=token.split(".")[1];if(!part)return false;const base64=part.replace(/-/g,"+").replace(/_/g,"/");const padded=base64+"=".repeat((4-base64.length%4)%4);return JSON.parse(atob(padded)).aal==="aal2";}catch{return false;}}
import { createClient } from "npm:@supabase/supabase-js@2";
import { isModuleEnabled, loadModuleControlSnapshot } from "../_shared/mangai-module-control.ts";

const cors = {
  "Access-Control-Allow-Origin": "https://tamilancareers.in",
  "Vary": "Origin",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info, x-cron-timestamp, x-cron-signature",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "content-type": "application/json", "cache-control": "no-store" } });
const clean = (s: string) => s.replace(/<script[\s\S]*?<\/script>/gi," ").replace(/<style[\s\S]*?<\/style>/gi," ").replace(/<[^>]+>/g," ").replace(/&amp;/g,"&").replace(/&nbsp;/g," ").replace(/&#39;/g,"'").replace(/&quot;/g,'"').replace(/\s+/g," ").trim();
const keywords = /recruit|vacan|advertisement|notification|career|job|employment|result|admit.?card|answer.?key|exam|selection|interview|apply|appointment|engagement|walk.?in/i;
function safeUrl(candidate: string, base: string) {
  try { const a = new URL(candidate), b = new URL(base); return a.protocol === "https:" && (a.hostname === b.hostname || a.hostname.endsWith("." + b.hostname)); } catch { return false; }
}
function category(title: string, url: string) {
  const x = title + " " + url;
  if (/result|selection.?list|merit.?list/i.test(x)) return "result";
  if (/admit.?card|hall.?ticket/i.test(x)) return "admit_card";
  if (/answer.?key/i.test(x)) return "answer_key";
  if (/exam.?date|schedule|calendar|interview/i.test(x)) return "exam_update";
  if (/recruit|vacan|advertisement|notification|career|job|apply|employment|appointment/i.test(x)) return "recruitment";
  return "other";
}
async function readLimitedText(response: Response, limit: number) {
  const reader=response.body?.getReader(); if(!reader) return "";
  const decoder=new TextDecoder(); let total=0, output="";
  try {
    while(true) {
      const {done,value}=await reader.read(); if(done) break;
      const remaining=limit-total;
      if(value.byteLength>remaining) { output+=decoder.decode(value.subarray(0,remaining),{stream:true}); await reader.cancel().catch(()=>{}); break; }
      output+=decoder.decode(value,{stream:true}); total+=value.byteLength;
      if(total>=limit) { await reader.cancel().catch(()=>{}); break; }
    }
  } finally { output+=decoder.decode(); reader.releaseLock(); }
  return output;
}
function robotsAllows(body: string, path: string) {
  let active = false;
  const disallows: string[] = [];
  for (const raw of body.split(/\r?\n/)) {
    const line = raw.split("#")[0].trim();
    if (!line) continue;
    const i = line.indexOf(":"); if (i < 0) continue;
    const key = line.slice(0,i).trim().toLowerCase(), val = line.slice(i+1).trim();
    if (key === "user-agent") { active = val === "*" || /tamilan-careers/i.test(val); continue; }
    if (active && key === "disallow" && val) disallows.push(val);
  }
  return !disallows.some(rule => rule === "/" || path.startsWith(rule));
}
async function fetchPage(url: string, base: string) {
  let current = url;
  for (let i=0;i<4;i++) {
    if (!safeUrl(current,base)) throw new Error("Redirected outside the registered official domain");
    const r = await fetch(current,{redirect:"manual",headers:{"user-agent":"TAMILAN-CAREERS official notice monitor/1.0"},signal:AbortSignal.timeout(9000)});
    if ([301,302,303,307,308].includes(r.status)) {
      const loc=r.headers.get("location"); await r.body?.cancel().catch(()=>{});
      if (!loc) throw new Error("Redirect response did not include a URL");
      current=new URL(loc,current).toString(); continue;
    }
    return r;
  }
  throw new Error("Too many redirects");
}
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok",{headers:cors});
  if (req.method !== "POST") return reply({error:"POST only"},405);
  const url=Deno.env.get("SUPABASE_URL"), service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !service) return reply({error:"Server configuration missing"},500);
  const admin=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
  const auth=req.headers.get("authorization")||"";
  const token=auth.replace(/^Bearer\s+/i,"");
  let superAdminAuthorized=false;
  if(token){
    const anonKey=Deno.env.get("SUPABASE_ANON_KEY")||"";
    if(anonKey){
      const userClient=createClient(url,anonKey,{global:{headers:{Authorization:"Bearer "+token}},auth:{persistSession:false,autoRefreshToken:false}});
      const {data:{user},error:userError}=await userClient.auth.getUser(token);
      if(!userError&&user){
        const {data:roles,error:roleError}=await admin.from("user_roles").select("role").eq("user_id",user.id);
        const {data:factors,error:factorError}=await userClient.auth.mfa.listFactors();
        let mfaSatisfied=!factorError;
        if(!factorError&&(factors.totp||[]).some(f=>f.status==="verified"))mfaSatisfied=tokenHasAal2(token);
        superAdminAuthorized=!roleError&&!!roles?.some(r=>r.role==="super_admin")&&mfaSatisfied;
      }
    }
  }
  let cronAuthorized=false;
  const timestamp=req.headers.get("x-cron-timestamp")||"";
  const signature=req.headers.get("x-cron-signature")||"";
  if(!superAdminAuthorized){
    if(timestamp&&signature){
      const {data:validSignature,error:signatureError}=await admin.rpc("tc_verify_job_source_scan_signature",{p_timestamp:timestamp,p_signature:signature});
      cronAuthorized=!signatureError&&validSignature===true;
    }
  }
  if(!superAdminAuthorized&&!cronAuthorized)return reply({error:"Unauthorized. A Super Admin session or valid scheduled-scan signature is required."},401);

  const moduleControls = await loadModuleControlSnapshot(admin, ["global_automation","government_jobs"]);
  if (!moduleControls.ok) return reply({error:"Government automation control state is unavailable; source scanning stopped safely."},503);
  if (!isModuleEnabled(moduleControls, "government_jobs")) return reply({ok:true,paused:true,scanned_sources:0,queued_candidates:0,note:"Government job automation is paused by the Owner. No sources were scanned."},423);

  const {data:sources,error:sourceError}=await admin.from("government_notice_sources").select("id,authority,scope,state,base_url").eq("enabled",true).order("last_checked_at",{ascending:true,nullsFirst:true}).limit(20);
  if (sourceError) return reply({error:"Unable to load registered official sources",detail:sourceError.message},500);
  const results: Array<{id:string;ok:boolean;count:number;error?:string}>=[];
  const found: Array<Record<string,unknown>>=[];
  for (let i=0;i<(sources||[]).length;i+=4) {
    const batch=(sources||[]).slice(i,i+4);
    const group=await Promise.all(batch.map(async s=>{
      try {
        const robotsUrl=new URL("/robots.txt",s.base_url).toString();
        let robots="";
        try { const rr=await fetchPage(robotsUrl,s.base_url); if(rr.status===200) robots=await readLimitedText(rr,150000); else if(rr.status!==404 && rr.status!==410) throw new Error("Unable to verify robots.txt permissions"); } catch(e) { throw new Error("robots.txt verification failed"); }
        const pageUrl=new URL(s.base_url);
        if(!robotsAllows(robots,pageUrl.pathname+pageUrl.search)) throw new Error("robots.txt disallows this page");
        const r=await fetchPage(s.base_url,s.base_url);
        if(!r.ok) throw new Error("HTTP "+r.status);
        const ct=(r.headers.get("content-type")||"").toLowerCase();
        if(!/(text\/html|application\/xhtml\+xml)/.test(ct)) throw new Error("Source did not return an HTML page");
        const html=await readLimitedText(r,1100000);
        const rows:Record<string,unknown>[]=[];
        const re=/<a\b([^>]*?)>([\s\S]*?)<\/a\s*>/gi;
        for(const m of html.matchAll(re)){
          const h=m[1].match(/\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
          if(!h) continue;
          const label=clean(m[2]);
          let target:URL; try{target=new URL(h[1]||h[2]||h[3],s.base_url)}catch{continue}
          if(!safeUrl(target.toString(),s.base_url)) continue;
          const isPdf=/\.pdf(?:$|[?#])/i.test(target.pathname+target.search);
          if((label.length<5||label.length>200||!keywords.test(label))&&!isPdf) continue;
          const fallbackTitle=decodeURIComponent(target.pathname.split("/").pop()||"").replace(/\.pdf$/i,"").replace(/[_-]+/g," ").trim();
          const title=(label.length>=5&&label.length<=200&&keywords.test(label))?label:(fallbackTitle||s.authority+" official PDF notice").slice(0,200);
          rows.push({source_id:s.id,title,official_url:target.toString(),category:category(title,target.toString()),notice_date:null,details:{authority:s.authority,state:s.state,scope:s.scope,discovery_type:isPdf?"official_pdf_link":"official_homepage_link",pdf_document_url:isPdf?target.toString():null,warning:"Candidate has not yet been verified against the official notice."},verification:{official_source_host_checked:true,notice_document_opened:false,notification_number_verified:false,dates_verified:false,vacancies_verified:false,eligibility_verified:false,application_link_verified:false,duplicate_checked:false,duplicate_status:"not_checked"},status:"pending"});
        }
        return {id:s.id,ok:true,rows};
      } catch(e) { return {id:s.id,ok:false,rows:[],error:String(e).slice(0,180)}; }
    }));
    for(const x of group){results.push({id:x.id,ok:x.ok,count:x.rows.length,...(x.error?{error:x.error}:{})});found.push(...x.rows);}
  }
  const unique=new Map<string,Record<string,unknown>>();
  for(const row of found) if(!unique.has(String(row.official_url))) unique.set(String(row.official_url),row);
  const candidates=[...unique.values()].slice(0,150);
  const [rv,jv]=await Promise.all([
    admin.from("government_notice_reviews").select("title,official_url").limit(5000),
    admin.from("government_jobs").select("job_title,official_notification_url,official_website_url").limit(5000)
  ]);
  if(rv.error||jv.error) return reply({error:"Duplicate check failed",detail:rv.error?.message||jv.error?.message},500);
  const normalize=(value:string)=>value.toLowerCase().normalize("NFKC").replace(/[^\p{L}\p{N}]+/gu," ").trim().replace(/\s+/g," ");
  const existingUrls=new Set<string>();
  const existingTitles=new Set<string>();
  for(const r of [...(rv.data||[])]) { if(r.official_url) existingUrls.add(r.official_url); if(r.title) existingTitles.add(normalize(r.title)); }
  for(const r of jv.data||[]) {
    if(r.official_notification_url) existingUrls.add(r.official_notification_url);
    if(r.official_website_url) existingUrls.add(r.official_website_url);
    if(r.job_title) existingTitles.add(normalize(r.job_title));
  }
  const exactUrlDuplicates=candidates.filter(x=>existingUrls.has(String(x.official_url))).length;
  const ready=candidates.filter(x=>!existingUrls.has(String(x.official_url))).map(x=>{
    const possible=existingTitles.has(normalize(String(x.title||"")));
    return {...x,verification:{...(x.verification as object),duplicate_checked:true,duplicate_status:possible?"possible_duplicate":"no_exact_duplicate_found"},details:{...(x.details as object),possible_duplicate_title:possible}};
  });
  const possibleTitleDuplicates=ready.filter(x=>(x.verification as Record<string,unknown>).duplicate_status==="possible_duplicate").length;
  let inserted=0;
  const insertedRows: Array<{id:string;official_url:string}> = [];
  if(ready.length){
    const {data,error}=await admin.from("government_notice_reviews").upsert(ready,{onConflict:"official_url",ignoreDuplicates:true}).select("id,official_url");
    if(error) return reply({error:"Unable to add candidates to the review queue",detail:error.message},500);
    insertedRows.push(...(data||[]));
    inserted=data?.length||0;
  }
  // Drain the existing pending review queue as well as newly discovered rows.
  // Earlier scans extracted only rows inserted in that scan, leaving older pending
  // notices without extracted text indefinitely.
  const { data: backlogRows, error: backlogError } = await admin.from("government_notice_reviews")
    .select("id,official_url")
    .eq("status", "pending")
    .eq("ai_extraction_status", "pending")
    .order("created_at", { ascending: true })
    .limit(20);
  if (backlogError) return reply({ error: "Unable to load pending notices for extraction", detail: backlogError.message }, 500);
  const extractionById = new Map<string, { id: string; official_url: string }>();
  for (const row of [...(backlogRows || []), ...insertedRows]) extractionById.set(row.id, row);
  const extractionRows = [...extractionById.values()];

  // Each scheduled run handles at most five PDFs and five HTML notices.
  // Extracted text is evidence only; no facts are verified and nothing is published.
  let pdfExtractionAttempted=0, pdfExtractionSucceeded=0;
  if (cronAuthorized && extractionRows.length) {
    const pdfRows=extractionRows.filter(row=>/\\.pdf(?:$|[?#])/i.test(row.official_url)).slice(0,5);
    for (const row of pdfRows) {
      pdfExtractionAttempted++;
      try {
        const response=await fetch(url+"/functions/v1/extract-government-notice-pdf",{
          method:"POST",headers:{"Authorization":"Bearer "+service,"apikey":service,"Content-Type":"application/json","x-cron-timestamp":timestamp,"x-cron-signature":signature},
          body:JSON.stringify({review_id:row.id}),signal:AbortSignal.timeout(30000),
        });
        if(response.ok){const result=await response.json();if(result?.ok===true){pdfExtractionSucceeded++;continue;}}
        const message="PDF extraction HTTP "+response.status;
        await admin.from("government_notice_reviews").update({ai_extraction_status:"failed",ai_extraction_error:message,ai_extracted_at:new Date().toISOString(),updated_at:new Date().toISOString()}).eq("id",row.id).eq("ai_extraction_status","pending");
        console.error("Government PDF extraction failed",row.id,response.status);
      } catch(error) {
        const message=String(error).slice(0,300);
        await admin.from("government_notice_reviews").update({ai_extraction_status:"failed",ai_extraction_error:message,ai_extracted_at:new Date().toISOString(),updated_at:new Date().toISOString()}).eq("id",row.id).eq("ai_extraction_status","pending");
        console.error("Government PDF extraction request failed",row.id,message);
      }
    }
  }
  let htmlExtractionAttempted=0, htmlExtractionSucceeded=0;
  if (cronAuthorized && extractionRows.length) {
    const htmlRows=extractionRows.filter(row=>!(/\\.pdf(?:$|[?#])/i.test(row.official_url))).slice(0,5);
    for (const row of htmlRows) {
      htmlExtractionAttempted++;
      try {
        const response=await fetch(url+"/functions/v1/extract-government-notice-html",{
          method:"POST",headers:{"Authorization":"Bearer "+service,"apikey":service,"Content-Type":"application/json","x-cron-timestamp":timestamp,"x-cron-signature":signature},
          body:JSON.stringify({review_id:row.id}),signal:AbortSignal.timeout(25000),
        });
        if(response.ok){const result=await response.json();if(result?.ok===true){htmlExtractionSucceeded++;continue;}}
        const message="HTML extraction HTTP "+response.status;
        await admin.from("government_notice_reviews").update({ai_extraction_status:"failed",ai_extraction_error:message,ai_extracted_at:new Date().toISOString(),updated_at:new Date().toISOString()}).eq("id",row.id).eq("ai_extraction_status","pending");
        console.error("Government HTML extraction failed",row.id,response.status);
      } catch(error) {
        const message=String(error).slice(0,300);
        await admin.from("government_notice_reviews").update({ai_extraction_status:"failed",ai_extraction_error:message,ai_extracted_at:new Date().toISOString(),updated_at:new Date().toISOString()}).eq("id",row.id).eq("ai_extraction_status","pending");
        console.error("Government HTML extraction request failed",row.id,message);
      }
    }
  }
  const now=new Date().toISOString();
  await admin.from("government_notice_sources").update({last_checked_at:now,updated_at:now}).in("id",results.map(x=>x.id));
  const sourceMeta=new Map((sources||[]).map(s=>[s.id,s]));
  const historyRows=results.map(x=>{const s=sourceMeta.get(x.id);return {source_id:x.id,authority:s?.authority||"Unknown authority",scope:s?.scope||"unknown",state:s?.state||null,checked_at:now,success:x.ok,links_found:x.count,error_message:x.error||null};});
  if(historyRows.length){const {error:historyError}=await admin.from("government_notice_source_scan_history").insert(historyRows);if(historyError) console.error("scan history insert failed",historyError.message);}

  return reply({ok:true,checked_sources:results.length,successful_sources:results.filter(x=>x.ok).length,failed_sources:results.filter(x=>!x.ok).length,found_links:found.length,unique_links:candidates.length,exact_url_duplicates:exactUrlDuplicates,possible_title_duplicates:possibleTitleDuplicates,new_review_items:inserted,pdf_extraction_attempted:pdfExtractionAttempted,pdf_extraction_succeeded:pdfExtractionSucceeded,html_extraction_attempted:htmlExtractionAttempted,html_extraction_succeeded:htmlExtractionSucceeded,published:0,source_results:results,note:"New PDF and HTML notices may have text extracted automatically after discovery. All extracted facts remain unverified and nothing is auto-published."});
});