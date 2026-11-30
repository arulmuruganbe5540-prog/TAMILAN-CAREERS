import { createClient } from "npm:@supabase/supabase-js@2";
import { isModuleEnabled, loadModuleControlSnapshot } from "../_shared/mangai-module-control.ts";

const cors={
  "Access-Control-Allow-Origin":"https://tamilancareers.in",
  "Vary":"Origin",
  "Access-Control-Allow-Headers":"authorization, apikey, content-type, x-client-info, x-cron-timestamp, x-cron-signature",
  "Access-Control-Allow-Methods":"POST, OPTIONS",
};
const reply=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...cors,"content-type":"application/json","cache-control":"no-store"}});
function aal2(token:string){try{const part=token.split(".")[1];if(!part)return false;const p=part.replace(/-/g,"+").replace(/_/g,"/");return JSON.parse(atob(p+"=".repeat((4-p.length%4)%4))).aal==="aal2";}catch{return false;}}
Deno.serve(async(req)=>{
  if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
  if(req.method!=="POST")return reply({error:"POST only"},405);
  const url=Deno.env.get("SUPABASE_URL"),service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"),anon=Deno.env.get("SUPABASE_ANON_KEY");
  if(!url||!service)return reply({error:"Server configuration missing"},500);
  const admin=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
  const token=(req.headers.get("authorization")||"").replace(/^Bearer\\s+/i,"");
  const ts=req.headers.get("x-cron-timestamp")||"",sig=req.headers.get("x-cron-signature")||"";
  let authorized=false;
  if(token===service&&ts&&sig){const {data,error}=await admin.rpc("tc_verify_job_source_scan_signature",{p_timestamp:ts,p_signature:sig});authorized=!error&&data===true;}
  if(!authorized&&token&&anon){
    const userClient=createClient(url,anon,{global:{headers:{Authorization:"Bearer "+token}},auth:{persistSession:false,autoRefreshToken:false}});
    const {data:{user},error}=await userClient.auth.getUser(token);
    if(!error&&user&&aal2(token)){const {data:roles}=await admin.from("user_roles").select("role").eq("user_id",user.id);authorized=!!roles?.some(x=>x.role==="super_admin");}
  }
  if(!authorized)return reply({error:"Signed scheduler or MFA-verified Super Admin required"},401);
  const moduleControls=await loadModuleControlSnapshot(admin,["global_automation","government_jobs"]);
  if(!moduleControls.ok)return reply({error:"Government automation control state is unavailable; expiry monitoring stopped safely."},503);
  if(!isModuleEnabled(moduleControls,"government_jobs"))return reply({ok:true,paused:true,note:"Government expiry monitoring is paused by the Owner. No expiry checks or job updates were run."},423);
  let body:{dry_run?:boolean};
  try{body=await req.json();}catch{return reply({error:"Valid JSON body required"},400);}
  const dryRun=body.dry_run!==false;
  const now=new Date();
  const {data:expired,error}=await admin.from("government_jobs")
    .select("id,job_title,application_deadline,status")
    .eq("status","published").lt("application_deadline",now.toISOString()).order("application_deadline",{ascending:true}).limit(500);
  if(error)return reply({error:"Unable to inspect Government job expiry",detail:error.message},500);
  const {data:soon,error:soonError}=await admin.from("government_jobs")
    .select("id,job_title,application_deadline,status")
    .eq("status","published").gte("application_deadline",now.toISOString()).lte("application_deadline",new Date(now.getTime()+48*60*60*1000).toISOString()).order("application_deadline",{ascending:true}).limit(500);
  if(soonError)return reply({error:"Unable to inspect upcoming deadlines",detail:soonError.message},500);
  let closed=0;
  if(!dryRun&&(expired||[]).length){
    const ids=expired!.map(x=>x.id);
    const {data,error:updateError}=await admin.from("government_jobs").update({status:"closed",updated_at:now.toISOString()}).in("id",ids).eq("status","published").select("id");
    if(updateError)return reply({error:"Expiry update failed",detail:updateError.message},500);
    closed=data?.length||0;
  }
  return reply({
    ok:true,mode:dryRun?"dry_run":"apply",
    expired_candidates:expired||[],expiring_within_48_hours:soon||[],
    closed_count:closed,
    note:dryRun?"Preview only; no Government job rows were changed. Send dry_run:false only from an explicitly approved scheduler or Super Admin action.":"Only published Government jobs with an elapsed application_deadline were changed to closed. Drafts and jobs without deadlines were untouched.",
  });
});
