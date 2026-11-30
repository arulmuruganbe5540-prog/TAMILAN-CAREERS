function tokenHasAal2(token:string){try{const part=token.split(".")[1];if(!part)return false;const base64=part.replace(/-/g,"+").replace(/_/g,"/");const padded=base64+"=".repeat((4-base64.length%4)%4);return JSON.parse(atob(padded)).aal==="aal2";}catch{return false;}}
import { createClient } from "npm:@supabase/supabase-js@2";
import { classifyExternalMarket } from "../_shared/external-job-publication-gates.ts";
import { isModuleEnabled, loadModuleControlSnapshot } from "../_shared/mangai-module-control.ts";
const CORS_HEADERS={"content-type":"application/json","cache-control":"no-store","Access-Control-Allow-Origin":"https://tamilancareers.in","Vary":"Origin","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type, x-monitor-secret","Access-Control-Allow-Methods":"POST, OPTIONS","Access-Control-Max-Age":"86400"};
const reply=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:CORS_HEADERS});
const KEYWORDS=/job|career|vacanc|recruit|position|opening|apply|employment|hiring|engineer|analyst|manager|developer|architect|consultant|specialist|technician|associate|director|executive|scientist|sales|accountant|teacher|operator|designer|intern|trainee|administrator|officer|support|lead|supervisor|coordinator|researcher|product|program|project|finance|legal|marketing|business|quality|tester|security|cloud|data|network|system|customer|mechanic|driver|warehouse|manufacturing|medical|clinical|pharmacist|assistant|technologist/i;
const GENERIC_LINK=/^(?:\d+\s+jobs?\s+(?:found|available|openings?)|careers?|career areas?|careers homepage|jobs?|job categories|search( for)? jobs?|explore (all )?jobs?|view (all )?jobs?|apply now|job alerts?|saved jobs?(\s+\d+)?|recommended jobs?|your career)$/i;
const NON_VACANCY=/recruitment fraud|fake job|privacy statement|hiring journey|early careers|experienced professionals|research and innovation|life at|supply chain|global digital|student programmes|military careers|saved jobs|recommended jobs|job alerts|job categories|career areas/i;
const MAX_BYTES=1200000;
function classifyJobLocation(title:string,target:URL,source:{country:string;region:string;source_type:string}){
 const hay=" "+(title+" "+target.pathname).toLowerCase().replace(/[-_/]+/g," ").replace(/\\s+/g," ").trim()+" ";
 const places:[string,string][]=[
  ["haridwar","Uttarakhand"],["bengaluru","Karnataka"],["bangalore","Karnataka"],["lucknow","Uttar Pradesh"],["mumbai","Maharashtra"],["kolkata","West Bengal"],["chennai","Tamil Nadu"],["coimbatore","Tamil Nadu"],["salem","Tamil Nadu"],["hyderabad","Telangana"],["pune","Maharashtra"],["nagpur","Maharashtra"],["ahmedabad","Gujarat"],["jaipur","Rajasthan"],["gurugram","Haryana"],["gurgaon","Haryana"],["noida","Uttar Pradesh"],["new delhi","Delhi"],["kochi","Kerala"],["thiruvananthapuram","Kerala"],["visakhapatnam","Andhra Pradesh"],["bhubaneswar","Odisha"],["patna","Bihar"],["indore","Madhya Pradesh"],["bhopal","Madhya Pradesh"],["chandigarh","Chandigarh"],["mysuru","Karnataka"],["mangalore","Karnataka"],["vadodara","Gujarat"],["surat","Gujarat"],["ranchi","Jharkhand"],["guwahati","Assam"],["dehradun","Uttarakhand"],["raipur","Chhattisgarh"],["jamshedpur","Jharkhand"]
 ];
 const found=places.find(([city])=>hay.includes(" "+city+" "));
 if(found)return {country:"India",region:found[0].replace(/\b\w/g,c=>c.toUpperCase())+", "+found[1],source_type:"india_company"};
 const states=["tamil nadu","uttarakhand","karnataka","maharashtra","west bengal","telangana","uttar pradesh","kerala","gujarat","rajasthan","haryana","andhra pradesh","odisha","bihar","madhya pradesh","punjab","assam","jharkhand","chhattisgarh"];
 const state=states.find(v=>hay.includes(" "+v+" "));
 if(state)return {country:"India",region:state.replace(/\b\w/g,c=>c.toUpperCase()),source_type:"india_company"};
 return {country:source.country,region:source.region,source_type:source.source_type};
}

function clean(s:string){return s.replace(/<script[\s\S]*?<\/script>/gi," ").replace(/<style[\s\S]*?<\/style>/gi," ").replace(/<[^>]+>/g," ").replace(/&amp;/g,"&").replace(/&nbsp;/g," ").replace(/\s+/g," ").trim();}
async function readLimitedText(response:Response,limit:number){
 const reader=response.body?.getReader();if(!reader)return "";
 const decoder=new TextDecoder();let total=0,output="";
 try{
  while(true){
   const {done,value}=await reader.read();if(done)break;
   const remaining=limit-total;
   if(value.byteLength>remaining){output+=decoder.decode(value.subarray(0,remaining),{stream:true});total=limit;await reader.cancel().catch(()=>{});break;}
   output+=decoder.decode(value,{stream:true});total+=value.byteLength;
   if(total>=limit){await reader.cancel().catch(()=>{});break;}
  }
 }finally{output+=decoder.decode();reader.releaseLock();}
 return output;
}
function allowed(candidate:string,base:string){try{const a=new URL(candidate),b=new URL(base);return a.protocol==="https:"&&(a.hostname===b.hostname||a.hostname.endsWith("."+b.hostname));}catch{return false;}}
function isSpecificJobUrl(target:URL){
 const path=target.pathname,query=target.search;
 if(target.hostname==="jobs.apple.com"&&/\/details\/\d{5,}/i.test(path))return true;
 if(/\/jobs?\/\d{5,}(?:\/|$)/i.test(path))return true;
 if(/\/job\/.*\/\d{5,}(?:\/|$)/i.test(path))return true;
 if(/\/jobs\/results\/\d{5,}(?:\/|$)/i.test(path))return true;
 if(/\/jobdetails?(?:\.aspx)?/i.test(path)&&/(?:jobid|job_id|requisition|reqid|id)=/i.test(query))return true;
 if(/[?&](?:jobid|job_id|requisitionid|reqid|gh_jid)=/i.test(query))return true;
 return false;
}
function unileverTitleFromUrl(target:URL){try{const parts=decodeURIComponent(target.pathname).split("/").filter(Boolean);const jobIndex=parts.findIndex(p=>p.toLowerCase()==="job");if(jobIndex<0)return "";const numericIndex=parts.findIndex((p,i)=>i>jobIndex+1&&/^\d+$/.test(p));if(numericIndex<=jobIndex+1)return "";const slug=parts[numericIndex-1]||"";if(slug.length<4||!/[a-z]/i.test(slug))return "";return slug.replace(/[-_]+/g," ").replace(/\s+/g," ").trim();}catch{return "";}}
async function fetchRegisteredPage(baseUrl:string){
 let current=baseUrl;
 for(let hop=0;hop<=5;hop++){
  if(!allowed(current,baseUrl))throw new Error("Redirect outside registered HTTPS domain");
  const response=await fetch(current,{headers:{"user-agent":"TAMILAN-CAREERS official job source monitor/1.0"},signal:AbortSignal.timeout(10000),redirect:"manual"});
  if([301,302,303,307,308].includes(response.status)){
   const location=response.headers.get("location");
   await response.body?.cancel().catch(()=>{});
   if(!location)throw new Error("Redirect response missing Location");
   if(hop===5)throw new Error("Too many redirects");
   current=new URL(location,current).toString();
   continue;
  }
  return response;
 }
 throw new Error("Too many redirects");
}
 function robotsPatternMatches(pattern:string,path:string){
  const endAnchored=pattern.endsWith("$");
  const raw=endAnchored?pattern.slice(0,-1):pattern;
  let expression="^";
  for(const char of raw){
   if(char==="*")expression+=".*";
   else if("\\^$+?.()|{}[]".includes(char))expression+="\\"+char;
   else expression+=char;
  }
  if(endAnchored)expression+="$";
  try{return new RegExp(expression).test(path);}catch{return false;}
 }
function robotsAllows(text:string,pageUrl:string,userAgent:string){
 const groups:{agents:string[];rules:{allow:boolean;path:string}[]}[]=[];
 let agents:string[]=[],rules:{allow:boolean;path:string}[]=[];
 for(const raw of text.split("\n")){
  const line=raw.split("#",1)[0].trim();if(!line)continue;
  const lower=line.toLowerCase();
  if(lower.startsWith("user-agent:")){
   if(rules.length){groups.push({agents,rules});agents=[];rules=[];}
   agents.push(line.slice(line.indexOf(":")+1).trim().toLowerCase());continue;
  }
  const colon=line.indexOf(":");if(colon<0||!agents.length)continue;
  const directive=line.slice(0,colon).trim().toLowerCase();
  if(directive!=="allow"&&directive!=="disallow")continue;
  const path=line.slice(colon+1).trim();if(path)rules.push({allow:directive==="allow",path});
 }
 if(agents.length)groups.push({agents,rules});
 const token=userAgent.split(" ")[0].toLowerCase();
 const specific=groups.filter(g=>g.agents.some(a=>a!=="*"&&token.includes(a)));
 const applicable=specific.length?specific:groups.filter(g=>g.agents.includes("*"));
 const allRules=applicable.flatMap(g=>g.rules);
 const parsed=new URL(pageUrl),requestPath=parsed.pathname+parsed.search;
 const matches=allRules.filter(r=>robotsPatternMatches(r.path,requestPath))
  .sort((a,b)=>b.path.length-a.path.length||(a.allow===b.allow?0:a.allow?-1:1));
 return !matches.length||matches[0].allow;
}
async function robotsPermits(pageUrl:string,userAgent:string){
 try{
  const robotsUrl=new URL("/robots.txt",pageUrl).toString();
  const response=await fetchRegisteredPage(robotsUrl);
  if(response.status===404||response.status===410)return true;
  if(!response.ok)return false;
  const type=(response.headers.get("content-type")||"").toLowerCase();
  if(type&&!/(text\/plain|application\/octet-stream)/i.test(type))return false;
  const body=await readLimitedText(response,256_000);
  return robotsAllows(body,pageUrl,userAgent);
 }catch{return false;}
}
Deno.serve(async(req)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:CORS_HEADERS});
 if(req.method!=="POST")return reply({error:"POST only"},405);
 const secret=Deno.env.get("GOVERNMENT_MONITOR_SECRET")||"";
 const secretAuthorized=secret.length>=24&&req.headers.get("x-monitor-secret")===secret;
 const url=Deno.env.get("SUPABASE_URL"),key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
 if(!url||!key)return reply({error:"Server configuration missing"},500);
 const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
 let superAdminAuthorized=false;
 if(!secretAuthorized){
  const authorization=req.headers.get("authorization")||"";
  const token=authorization.replace(/^Bearer\s+/i,"");
  if(token){
   const anonKey=Deno.env.get("SUPABASE_ANON_KEY")||"";
   if(anonKey){
    const userClient=createClient(url,anonKey,{global:{headers:{Authorization:"Bearer "+token}},auth:{persistSession:false,autoRefreshToken:false}});
    const {data:{user},error:authError}=await userClient.auth.getUser(token);
    if(!authError&&user){
     const {data:roles,error:roleError}=await db.from("user_roles").select("role").eq("user_id",user.id).eq("role","super_admin").limit(1);
     const {data:factors,error:factorError}=await userClient.auth.mfa.listFactors();
     let mfaSatisfied=!factorError;
     if(!factorError&&(factors.totp||[]).some(f=>f.status==="verified"))mfaSatisfied=tokenHasAal2(token);
     superAdminAuthorized=!roleError&&!!roles?.length&&mfaSatisfied;
    }
   }
  }
 }
 let cronAuthorized=false;
 if(!secretAuthorized&&!superAdminAuthorized){
  const timestamp=req.headers.get("x-cron-timestamp")||"";
  const signature=req.headers.get("x-cron-signature")||"";
  if(timestamp&&signature){
   const {data:validSignature,error:signatureError}=await db.rpc("tc_verify_job_source_scan_signature",{p_timestamp:timestamp,p_signature:signature});
   cronAuthorized=!signatureError&&validSignature===true;
  }
 }
 if(!secretAuthorized&&!superAdminAuthorized&&!cronAuthorized)return reply({error:"Unauthorized. A Super Admin session or valid scheduled-scan signature is required."},401);
 const moduleControls=await loadModuleControlSnapshot(db,["global_automation","private_jobs","international_jobs"]);
 if(!moduleControls.ok)return reply({error:"Private/International automation control state is unavailable; source scanning stopped safely."},503);
 if(!isModuleEnabled(moduleControls,"global_automation"))return reply({ok:true,paused:true,scanned_sources:0,queued_new_candidates:0,note:"Global automation is paused by the Owner. No sources were scanned."},423);
 if(!isModuleEnabled(moduleControls,"private_jobs")&&!isModuleEnabled(moduleControls,"international_jobs"))return reply({ok:true,paused:true,scanned_sources:0,queued_new_candidates:0,note:"Both Private and International job automation modules are paused. No sources were scanned."},423);
 const {data:sources,error}=await db.from("external_job_sources").select("id,source_name,source_type,country,region,base_url,monitor_mode").eq("enabled",true).order("last_checked_at",{ascending:true,nullsFirst:true}).limit(100);
 if(error)return reply({error:error.message},500);
 const eligible=(sources||[]).filter(s=>{if(s.monitor_mode!=="public_page")return false;const market=classifyExternalMarket(s);return market==="indian_private"?isModuleEnabled(moduleControls,"private_jobs"):market==="international"?isModuleEnabled(moduleControls,"international_jobs"):false;});
 let scanned=0,failed=0,discovered=0;const failures:string[]=[];const candidates:Record<string,unknown>[]=[];const sourceStatuses:{id:string;status:string;error:string|null}[]=[];
 // Scan only the five least-recently-checked eligible sources per run.
 // The scheduled 6-hour cycle rotates through the source list without exceeding
 // the Edge Function execution window.
 const batch=eligible.slice(0,5);
 if(batch.length){
  const results=await Promise.all(batch.map(async s=>{
   try{
    const userAgent="TAMILAN-CAREERS official job source monitor/1.0";
    if(!await robotsPermits(s.base_url,userAgent))throw new Error("robots.txt disallows this page or could not be checked safely");
    const r=await fetchRegisteredPage(s.base_url);
    if(!r.ok)throw new Error("HTTP "+r.status);
    const contentType=(r.headers.get("content-type")||"").toLowerCase();if(!/(text\/html|application\/xhtml\+xml)/i.test(contentType))throw new Error("Source did not return an HTML content type");
    const final=r.url||s.base_url;if(!allowed(final,s.base_url))throw new Error("Redirect outside registered domain");
    if(final!==s.base_url&&!await robotsPermits(final,userAgent))throw new Error("robots.txt disallows the redirected page or could not be checked safely");
    const html=await readLimitedText(r,MAX_BYTES);const rows:Record<string,unknown>[]=[];
    const re=/<a\b([^>]*?)>([\s\S]*?)<\/a\s*>/gi;
    for(const m of html.matchAll(re)){
     const h=m[1].match(/\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);if(!h)continue;
     let target:URL;try{target=new URL(h[1]||h[2]||h[3],final);}catch{continue;}
     if(!allowed(target.toString(),s.base_url)||!isSpecificJobUrl(target))continue;
      let label=clean(m[2]);const titleFromUrl=target.hostname==="careers.unilever.com"?unileverTitleFromUrl(target):"";if(titleFromUrl)label=titleFromUrl;
     if(!titleFromUrl&&(!label||label.length<5||label.length>220||!KEYWORDS.test(label)||GENERIC_LINK.test(label)||NON_VACANCY.test(label))){
      const before=html.slice(Math.max(0,(m.index||0)-2200),m.index||0);
      const headings=[...before.matchAll(/<h[1-6]\b[^>]*>([\s\S]*?)<\/h[1-6]\s*>/gi)];
      const heading=headings.length?clean(headings[headings.length-1][1]):"";
      if(!heading||heading.length<5||heading.length>220||!KEYWORDS.test(heading)||NON_VACANCY.test(heading))continue;
      label=heading;
     }
     const location=classifyJobLocation(label,target,s);rows.push({source_id:s.id,title:label,official_url:target.toString(),country:location.country,region:location.region,source_type:location.source_type,discovery_context:"Job title/link discovered on "+final,verification:{source_domain_matched:true,original_notice_opened:false,dates_verified:false,eligibility_verified:false,application_link_verified:false,duplicate_checked:false},status:"pending"});
    }
    return {s,rows,error:null as string|null};
   }catch(e){return {s,rows:[],error:String(e).slice(0,180)};}
  }));
  for(const x of results){scanned++;sourceStatuses.push({id:x.s.id,status:x.error?"failed":"scanned",error:x.error});if(x.error){failed++;failures.push(x.s.id+": "+x.error);continue;}discovered+=x.rows.length;candidates.push(...x.rows);}
 }
 // Advance the rotation immediately after the source scan, even if later
 // duplicate comparison or queue insertion fails. Failed sources are retried
 // after the remaining sources have had a turn.
 await Promise.all(sourceStatuses.map(s=>db.from("external_job_sources").update({last_checked_at:new Date().toISOString(),last_status:s.status,last_error:s.error}).eq("id",s.id)));
 const unique=new Map<string,Record<string,unknown>>();for(const c of candidates){const u=String(c.official_url);if(!unique.has(u))unique.set(u,c);}
 const selected=[...unique.values()].slice(0,100);
 // Compare discoveries with the matching public jobs table before queueing.
 const [privateJobsResult,internationalJobsResult]=await Promise.all([
  db.from("private_jobs").select("id,job_title,employer_name,official_notification_url,application_url,official_website_url,notification_number").limit(5000),
  db.from("international_jobs").select("id,job_title,employer_name,official_notification_url,application_url,official_website_url,notification_number").limit(5000)
 ]);
 if(privateJobsResult.error||internationalJobsResult.error)return reply({error:"Existing-job duplicate comparison failed",detail:privateJobsResult.error?.message||internationalJobsResult.error?.message},500);
 const normalizeText=(v:unknown)=>String(v||"").toLowerCase().normalize("NFKC").replace(/[^a-z0-9]+/g," ").trim().split(" ").filter(Boolean).join(" ");
 const normalizeLink=(v:unknown)=>{const raw=String(v||"").trim().toLowerCase().split("#")[0];return raw.endsWith("/")?raw.slice(0,-1):raw;};
 const sourceById=new Map((sources||[]).map(s=>[s.id,s]));
 let exactDuplicates=0,possibleDuplicates=0,newCandidates=0;
 const compared=selected.map(candidate=>{
  const market=String(candidate.source_type||"").startsWith("india_")?"india":"international";
  const existing=market==="india"?(privateJobsResult.data||[]):(internationalJobsResult.data||[]);
  const url=normalizeLink(candidate.official_url),title=normalizeText(candidate.title);
  const sourceName=normalizeText(sourceById.get(String(candidate.source_id))?.source_name);
  const exact=existing.find(job=>{
   const urls=[job.official_notification_url,job.application_url,job.official_website_url].map(normalizeLink).filter(Boolean);
   if(url&&urls.includes(url))return true;
   const sameTitle=title&&normalizeText(job.job_title)===title;
   const employer=normalizeText(job.employer_name);
   return !!sameTitle&&!!sourceName&&!!employer&&employer===sourceName;
  });
  const titleOnly=exact?undefined:existing.find(job=>Boolean(title&&normalizeText(job.job_title)===title));
  const duplicateStatus=exact?"already_posted":titleOnly?"possible_duplicate":"new_candidate";
  if(exact)exactDuplicates++;else if(titleOnly)possibleDuplicates++;else newCandidates++;
  return {...candidate,verification:{...(candidate.verification as Record<string,unknown>),duplicate_checked:true,duplicate_status:duplicateStatus,matched_job_id:exact?.id||titleOnly?.id||null,matched_job_title:exact?.job_title||titleOnly?.job_title||null,matched_job_table:market==="india"?"private_jobs":"international_jobs"}};
 });
 let inserted=0;
 if(compared.length){const {data,error:e}=await db.from("external_job_candidates").upsert(compared,{onConflict:"official_url",ignoreDuplicates:true}).select("id");if(e)return reply({error:"Queue insert failed",detail:e.message},500);inserted=data?.length||0;}
 return reply({ok:true,scanned_sources:scanned,deferred_sources:Math.max(0,eligible.length-scanned),failed_sources:failed,discovered_links:discovered,queued_new_candidates:inserted,already_posted_duplicates:exactDuplicates,possible_title_duplicates:possibleDuplicates,new_candidates:newCandidates,manual_sources_skipped:(sources||[]).length-eligible.length,failures,published:0,note:"Discovery and duplicate comparison only; all candidates remain private for Super Admin review."});
});
