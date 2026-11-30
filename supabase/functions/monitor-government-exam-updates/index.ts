import { createClient } from "npm:@supabase/supabase-js@2";
import { isModuleEnabled, loadModuleControlSnapshot } from "../_shared/mangai-module-control.ts";

const cors={"Access-Control-Allow-Origin":"https://tamilancareers.in","Vary":"Origin","Access-Control-Allow-Headers":"authorization, apikey, content-type, x-client-info, x-cron-timestamp, x-cron-signature","Access-Control-Allow-Methods":"POST, OPTIONS"};
const reply=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...cors,"content-type":"application/json","cache-control":"no-store"}});
function aal2(token:string){try{const p=token.split(".")[1];if(!p)return false;const s=p.replace(/-/g,"+").replace(/_/g,"/");return JSON.parse(atob(s+"=".repeat((4-s.length%4)%4))).aal==="aal2";}catch{return false;}}
function matches(url:string,base:string){try{const a=new URL(url),b=new URL(base);return a.protocol==="https:"&&(a.hostname===b.hostname||a.hostname.endsWith("."+b.hostname));}catch{return false;}}
function robotsAllows(text:string,path:string){let applies=false;const rules:string[]=[];for(const raw of text.split(/\r?\n/)){const line=raw.split("#",1)[0].trim();if(!line)continue;const i=line.indexOf(":");if(i<0)continue;const k=line.slice(0,i).trim().toLowerCase(),v=line.slice(i+1).trim();if(k==="user-agent")applies=v==="*"||/tamilan-careers/i.test(v);else if(applies&&k==="disallow"&&v)rules.push(v);}return !rules.some(x=>x==="/"||path.startsWith(x));}
async function readBounded(res:Response,max:number){const reader=res.body?.getReader();if(!reader)throw new Error("Empty response");let out="",size=0;const decoder=new TextDecoder();try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>max){await reader.cancel().catch(()=>{});throw new Error("Response exceeds size limit");}out+=decoder.decode(value,{stream:true});}}finally{out+=decoder.decode();reader.releaseLock();}return out;}
function readable(html:string){return html.replace(/<!--[\s\S]*?-->/g," ").replace(/<(script|style|noscript|svg|form|nav|footer|header)\b[^>]*>[\s\S]*?<\/\1>/gi," ").replace(/<(br|\/p|\/div|\/li|\/tr|\/h[1-6])\b[^>]*>/gi,"\n").replace(/<[^>]+>/g," ").replace(/&nbsp;|&#160;/gi," ").replace(/&amp;/gi,"&").replace(/&lt;/gi,"<").replace(/&gt;/gi,">").replace(/&quot;/gi,'"').replace(/&#39;|&apos;/gi,"'").replace(/[ \t]+/g," ").replace(/\n\s+/g,"\n").replace(/\n{3,}/g,"\n\n").trim().slice(0,70000);}
async function hash(text:string){const d=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(text));return [...new Uint8Array(d)].map(x=>x.toString(16).padStart(2,"0")).join("");}
async function fetchOfficial(url:string,base:string){if(!matches(url,base))return {ok:false as const,reason:"URL is outside the registered official source"};
  let robots:Response;try{robots=await fetch(new URL("/robots.txt",base),{redirect:"error",signal:AbortSignal.timeout(7000)});}catch{return {ok:false as const,reason:"robots.txt could not be checked"};}
  const robotsText=robots.status===200?await readBounded(robots,150000):robots.status===404||robots.status===410?"":null;
  if(robotsText===null)return {ok:false as const,reason:"robots.txt returned an unexpected status"};
  if(!robotsAllows(robotsText,new URL(url).pathname))return {ok:false as const,reason:"robots.txt disallows automated access"};
  let res:Response;try{res=await fetch(url,{redirect:"manual",headers:{"user-agent":"TAMILAN-CAREERS official exam update monitor/1.0","accept":"text/html,application/xhtml+xml"},signal:AbortSignal.timeout(12000)});}catch{return {ok:false as const,reason:"Official page fetch failed"};}
  if([301,302,303,307,308].includes(res.status)){const loc=res.headers.get("location");await res.body?.cancel().catch(()=>{});if(!loc)return {ok:false as const,reason:"Redirect has no location"};let next:string;try{next=new URL(loc,url).toString();}catch{return {ok:false as const,reason:"Invalid redirect"};}if(!matches(next,base))return {ok:false as const,reason:"Redirect outside registered official source blocked"};try{res=await fetch(next,{redirect:"error",headers:{"user-agent":"TAMILAN-CAREERS official exam update monitor/1.0","accept":"text/html,application/xhtml+xml"},signal:AbortSignal.timeout(12000)});}catch{return {ok:false as const,reason:"Redirected page fetch failed"};}}
  if(!res.ok)return {ok:false as const,reason:"Official page returned HTTP "+res.status};
  const type=(res.headers.get("content-type")||"").toLowerCase();if(!type.includes("text/html")&&!type.includes("application/xhtml+xml"))return {ok:false as const,reason:"This monitor currently supports official HTML pages only"};
  const content=readable(await readBounded(res,2*1024*1024));if(content.length<100)return {ok:false as const,reason:"Not enough readable official page text"};
  return {ok:true as const,hash:await hash(content),characters:content.length};
}
Deno.serve(async(req)=>{
  if(req.method==="OPTIONS")return new Response("ok",{headers:cors});if(req.method!=="POST")return reply({error:"POST only"},405);
  const url=Deno.env.get("SUPABASE_URL"),service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"),anon=Deno.env.get("SUPABASE_ANON_KEY");if(!url||!service)return reply({error:"Server configuration missing"},500);
  const admin=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}}),token=(req.headers.get("authorization")||"").replace(/^Bearer\s+/i,"");
  let authorized=false;const ts=req.headers.get("x-cron-timestamp")||"",sig=req.headers.get("x-cron-signature")||"";
  if(token===service&&ts&&sig){const {data,error}=await admin.rpc("tc_verify_job_source_scan_signature",{p_timestamp:ts,p_signature:sig});authorized=!error&&data===true;}
  if(!authorized&&token&&anon){const uc=createClient(url,anon,{global:{headers:{Authorization:"Bearer "+token}},auth:{persistSession:false,autoRefreshToken:false}});const {data:{user},error}=await uc.auth.getUser(token);if(!error&&user&&aal2(token)){const {data:roles}=await admin.from("user_roles").select("role").eq("user_id",user.id);authorized=!!roles?.some(x=>x.role==="super_admin");}}
  if(!authorized)return reply({error:"Signed scheduler or MFA-verified Super Admin required"},401);
  const moduleControls=await loadModuleControlSnapshot(admin,["global_automation","government_jobs"]);
  if(!moduleControls.ok)return reply({error:"Government automation control state is unavailable; monitoring stopped safely."},503);
  if(!isModuleEnabled(moduleControls,"government_jobs"))return reply({ok:true,paused:true,note:"Government exam-update monitoring is paused by the Owner. No monitoring checks were run."},423);
  let body:{dry_run?:boolean;limit?:number};try{body=await req.json();}catch{return reply({error:"Valid JSON body required"},400);}
  const dryRun=body.dry_run!==false,limit=Math.min(40,Math.max(1,Math.floor(body.limit||20)));
  const {data:updates,error}=await admin.from("government_exam_updates").select("id,exam_name,authority,update_type,update_title,official_url,source_name,is_official,verification_status,status").eq("is_official",true).eq("verification_status","verified").eq("status","published").order("published_at",{ascending:false}).limit(limit);
  if(error)return reply({error:"Could not load verified published exam updates",detail:error.message},500);
  const {data:sources,error:sourceError}=await admin.from("government_notice_sources").select("id,base_url,enabled").eq("enabled",true);
  if(sourceError)return reply({error:"Could not load official source registry",detail:sourceError.message},500);
  const results=[];let changed=0,baseline=0,unchanged=0,blocked=0,saved=0;
  for(const item of updates||[]){
    const source=(sources||[]).find(s=>matches(item.official_url,s.base_url));
    if(!source){blocked++;results.push({id:item.id,exam_name:item.exam_name,title:item.update_title,status:"blocked",reason:"No enabled registered official source matches this URL"});continue;}
    const page=await fetchOfficial(item.official_url,source.base_url);
    if(!page.ok){blocked++;results.push({id:item.id,exam_name:item.exam_name,title:item.update_title,status:"blocked",reason:page.reason});continue;}
    const {data:state}=await admin.from("government_exam_update_monitor_state").select("last_content_hash,last_checked_at,last_change_detected_at,previous_content_hash").eq("exam_update_id",item.id).maybeSingle();
    const previous=state?.last_content_hash||null,status=previous===null?"baseline":previous===page.hash?"unchanged":"changed";
    if(status==="changed")changed++;else if(status==="baseline")baseline++;else unchanged++;
    results.push({id:item.id,exam_name:item.exam_name,title:item.update_title,update_type:item.update_type,status,previous_checked_at:state?.last_checked_at||null,characters:page.characters});
    if(!dryRun){const now=new Date().toISOString();const row={exam_update_id:item.id,last_content_hash:page.hash,previous_content_hash:status==="changed"?previous:(state?.previous_content_hash||null),last_checked_at:now,last_change_detected_at:status==="changed"?now:(state?.last_change_detected_at||null),last_status:status,last_error:null,updated_at:now};const {error:saveError}=await admin.from("government_exam_update_monitor_state").upsert(row,{onConflict:"exam_update_id"});if(saveError)results[results.length-1]={...results[results.length-1],save_error:saveError.message};else saved++;}
  }
  return reply({ok:true,mode:dryRun?"dry_run":"apply",checked:results.length,changed,baseline,unchanged,blocked,metadata_rows_saved:saved,results,note:dryRun?"Preview only; no database rows changed. Apply mode requires the additive monitor-state migration to be applied first. Only monitoring hashes and timestamps are stored; public exam update titles, descriptions, dates, and publication status are never changed. A detected change requires Super Admin review.":"Monitoring fingerprints saved separately. No public exam update content or publication status was changed."});
});
