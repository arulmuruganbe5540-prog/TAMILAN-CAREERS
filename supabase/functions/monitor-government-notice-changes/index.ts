import { createClient } from "npm:@supabase/supabase-js@2";
import { isModuleEnabled, loadModuleControlSnapshot } from "../_shared/mangai-module-control.ts";

const cors={"Access-Control-Allow-Origin":"https://tamilancareers.in","Vary":"Origin","Access-Control-Allow-Headers":"authorization, apikey, content-type, x-client-info, x-cron-timestamp, x-cron-signature","Access-Control-Allow-Methods":"POST, OPTIONS"};
const reply=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...cors,"content-type":"application/json","cache-control":"no-store"}});
function aal2(token:string){try{const p=token.split(".")[1];if(!p)return false;const s=p.replace(/-/g,"+").replace(/_/g,"/");return JSON.parse(atob(s+"=".repeat((4-s.length%4)%4))).aal==="aal2";}catch{return false;}}
function hostMatches(url:string,base:string){try{const a=new URL(url),b=new URL(base);return a.protocol==="https:"&&(a.hostname===b.hostname||a.hostname.endsWith("."+b.hostname));}catch{return false;}}
function robotsAllows(content:string,path:string){let active=false;const rules:string[]=[];for(const raw of content.split(/\r?\n/)){const line=raw.split("#",1)[0].trim();if(!line)continue;const i=line.indexOf(":");if(i<0)continue;const k=line.slice(0,i).trim().toLowerCase(),v=line.slice(i+1).trim();if(k==="user-agent")active=v==="*"||/tamilan-careers/i.test(v);else if(active&&k==="disallow"&&v)rules.push(v);}return !rules.some(r=>r==="/"||path.startsWith(r));}
function extractText(html:string){return html.replace(/<!--[\s\S]*?-->/g," ").replace(/<(script|style|noscript|svg|form|nav|footer|header)\b[^>]*>[\s\S]*?<\/\1>/gi," ").replace(/<(br|\/p|\/div|\/li|\/tr|\/h[1-6])\b[^>]*>/gi,"\n").replace(/<[^>]+>/g," ").replace(/&nbsp;|&#160;/gi," ").replace(/&amp;/gi,"&").replace(/&lt;/gi,"<").replace(/&gt;/gi,">").replace(/&quot;/gi,'"').replace(/&#39;|&apos;/gi,"'").replace(/[ \t]+/g," ").replace(/\n\s+/g,"\n").replace(/\n{3,}/g,"\n\n").trim().slice(0,60000);}
async function sha256(value:string){const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(value));return [...new Uint8Array(digest)].map(x=>x.toString(16).padStart(2,"0")).join("");}
async function bounded(response:Response,max:number){const reader=response.body?.getReader();if(!reader)throw new Error("Empty response body");const decoder=new TextDecoder();let size=0,out="";try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>max){await reader.cancel().catch(()=>{});throw new Error("Page exceeds 2 MB");}out+=decoder.decode(value,{stream:true});}}finally{out+=decoder.decode();reader.releaseLock();}return out;}
async function inspect(url:string,base:string){if(!hostMatches(url,base))return {ok:false,reason:"URL host is outside registered official source"};
  let robots:Response;try{robots=await fetch(new URL("/robots.txt",base),{redirect:"error",signal:AbortSignal.timeout(7000)});}catch{return {ok:false,reason:"Could not check robots.txt"};}
  let robotsText="";if(robots.status===200)robotsText=await bounded(robots,150000);else if(robots.status!==404&&robots.status!==410)return {ok:false,reason:"robots.txt returned an unexpected status"};
  if(!robotsAllows(robotsText,new URL(url).pathname))return {ok:false,reason:"robots.txt disallows automated access"};
  let res:Response;try{res=await fetch(url,{redirect:"manual",headers:{"user-agent":"TAMILAN-CAREERS official source change monitor/1.0","accept":"text/html,application/xhtml+xml"},signal:AbortSignal.timeout(12000)});}catch{return {ok:false,reason:"Official page fetch failed"};}
  if([301,302,303,307,308].includes(res.status)){const loc=res.headers.get("location");await res.body?.cancel().catch(()=>{});if(!loc||!hostMatches(new URL(loc,url).toString(),base))return {ok:false,reason:"Redirect outside registered official source blocked"};try{res=await fetch(new URL(loc,url),{redirect:"error",headers:{"user-agent":"TAMILAN-CAREERS official source change monitor/1.0","accept":"text/html,application/xhtml+xml"},signal:AbortSignal.timeout(12000)});}catch{return {ok:false,reason:"Redirected official page fetch failed"};}}
  if(!res.ok)return {ok:false,reason:"Official page returned HTTP "+res.status};
  const type=(res.headers.get("content-type")||"").toLowerCase();if(!type.includes("text/html")&&!type.includes("application/xhtml+xml"))return {ok:false,reason:"Only HTML notice pages are supported in this monitor"};
  const text=extractText(await bounded(res,2*1024*1024));if(text.length<100)return {ok:false,reason:"Not enough readable source text"};
  return {ok:true,hash:await sha256(text),characters:text.length};
}
Deno.serve(async(req)=>{
  if(req.method==="OPTIONS")return new Response("ok",{headers:cors});if(req.method!=="POST")return reply({error:"POST only"},405);
  const url=Deno.env.get("SUPABASE_URL"),service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"),anon=Deno.env.get("SUPABASE_ANON_KEY");if(!url||!service)return reply({error:"Server configuration missing"},500);
  const admin=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}}),token=(req.headers.get("authorization")||"").replace(/^Bearer\s+/i,"");
  let authorized=false;const ts=req.headers.get("x-cron-timestamp")||"",sig=req.headers.get("x-cron-signature")||"";
  if(token===service&&ts&&sig){const {data,error}=await admin.rpc("tc_verify_job_source_scan_signature",{p_timestamp:ts,p_signature:sig});authorized=!error&&data===true;}
  if(!authorized&&token&&anon){const userClient=createClient(url,anon,{global:{headers:{Authorization:"Bearer "+token}},auth:{persistSession:false,autoRefreshToken:false}});const {data:{user},error}=await userClient.auth.getUser(token);if(!error&&user&&aal2(token)){const {data:roles}=await admin.from("user_roles").select("role").eq("user_id",user.id);authorized=!!roles?.some(r=>r.role==="super_admin");}}
  if(!authorized)return reply({error:"Signed scheduler or MFA-verified Super Admin required"},401);
  const moduleControls=await loadModuleControlSnapshot(admin,["global_automation","government_jobs"]);
  if(!moduleControls.ok)return reply({error:"Government automation control state is unavailable; monitoring stopped safely."},503);
  if(!isModuleEnabled(moduleControls,"government_jobs"))return reply({ok:true,paused:true,note:"Government source-change monitoring is paused by the Owner. No monitoring checks were run."},423);
  let body:{dry_run?:boolean;limit?:number};try{body=await req.json();}catch{return reply({error:"Valid JSON body required"},400);}
  const dryRun=body.dry_run!==false,limit=Math.min(30,Math.max(1,Math.floor(body.limit||15)));
  const {data:notices,error}=await admin.from("government_notices").select("id,review_id,title,official_url,details,is_active").eq("is_active",true).order("published_at",{ascending:false}).limit(limit);
  if(error)return reply({error:"Could not load published official notices",detail:error.message},500);
  const results=[];let changed=0,baselined=0,blocked=0,stored=0;
  for(const n of notices||[]){
    const {data:review}=await admin.from("government_notice_reviews").select("source_id").eq("id",n.review_id).maybeSingle();
    if(!review){blocked++;results.push({id:n.id,title:n.title,status:"blocked",reason:"Original source registry link is missing"});continue;}
    const {data:source}=await admin.from("government_notice_sources").select("base_url,enabled").eq("id",review.source_id).maybeSingle();
    if(!source||!source.enabled){blocked++;results.push({id:n.id,title:n.title,status:"blocked",reason:"Registered official source is disabled or missing"});continue;}
    const page=await inspect(n.official_url,source.base_url);
    if(!page.ok){blocked++;results.push({id:n.id,title:n.title,status:"blocked",reason:page.reason});continue;}
    const old=(n.details?.source_monitor||{}) as Record<string,unknown>;
    const previous=typeof old.last_hash==="string"?old.last_hash:null;
    const status=previous===null?"baseline":previous===page.hash?"unchanged":"changed";
    if(status==="changed")changed++;if(status==="baseline")baselined++;
    results.push({id:n.id,title:n.title,status,previous_checked_at:old.checked_at||null,characters:page.characters});
    if(!dryRun){
      const monitor={...old,previous_hash:status==="changed"?previous:(old.previous_hash||null),last_hash:page.hash,checked_at:new Date().toISOString(),last_status:status,last_change_detected_at:status==="changed"?new Date().toISOString():(old.last_change_detected_at||null)};
      const details={...(n.details||{}),source_monitor:monitor};
      const {error:updateError}=await admin.from("government_notices").update({details}).eq("id",n.id);
      if(updateError){results[results.length-1]={...results[results.length-1],save_error:updateError.message};}else stored++;
    }
  }
  return reply({ok:true,mode:dryRun?"dry_run":"apply",checked:results.length,changed,baselined,blocked,metadata_rows_saved:stored,results,note:dryRun?"Preview only. No database rows changed. Apply mode stores only content hashes and check timestamps in government_notices.details.source_monitor; it does not alter public notice text, verify new facts, create exam updates, or publish content. A changed source must be reviewed by a Super Admin.":"Source monitoring metadata saved only. No public notice content or exam dates were changed."});
});
