import { createClient } from "npm:@supabase/supabase-js@2";
import { evaluateGovernmentPublicationGate } from "../_shared/government-job-publication-gates.ts";

const ORIGIN="https://tamilancareers.in";
const H={"Access-Control-Allow-Origin":ORIGIN,"Vary":"Origin","Access-Control-Allow-Headers":"authorization, apikey, x-client-info, content-type, x-cron-timestamp, x-cron-signature","Access-Control-Allow-Methods":"POST, OPTIONS","Content-Type":"application/json","Cache-Control":"no-store"};
const reply=(v:unknown,s=200)=>new Response(JSON.stringify(v),{status:s,headers:H});

Deno.serve(async(req:Request)=>{
  if(req.method==="OPTIONS") return new Response("ok",{headers:H});
  if(req.method!=="POST") return reply({error:"POST only"},405);
  const origin=req.headers.get("origin"); if(origin&&origin!==ORIGIN) return reply({error:"Origin not allowed"},403);
  const url=Deno.env.get("SUPABASE_URL")||"", service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")||"", anon=Deno.env.get("SUPABASE_ANON_KEY")||"";
  if(!url||!service||!anon) return reply({error:"Server configuration missing"},500);
  const admin=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
  let body:Record<string,unknown>={}; try { const b=await req.json(); if(b&&typeof b==="object"&&!Array.isArray(b)) body=b; } catch {}
  const publish=body.publish===true;
  const limit=Math.max(1,Math.min(20,Number.isInteger(body.limit)?Number(body.limit):10));
  let superAdmin=false;
  const token=(req.headers.get("authorization")||"").replace(/^Bearer\s+/i,"");
  if(token){
    const userClient=createClient(url,anon,{global:{headers:{Authorization:"Bearer "+token}},auth:{persistSession:false,autoRefreshToken:false}});
    const {data,error}=await userClient.auth.getUser(token);
    if(!error&&data.user){
      const [roles,aal]=await Promise.all([
        admin.from("user_roles").select("role").eq("user_id",data.user.id).eq("role","super_admin").limit(1),
        userClient.auth.mfa.getAuthenticatorAssuranceLevel(token)
      ]);
      superAdmin=!roles.error&&!!roles.data?.length&&!aal.error&&aal.data?.currentLevel==="aal2";
    }
  }
  let cron=false;
  if(!superAdmin){
    const timestamp=req.headers.get("x-cron-timestamp")||"",signature=req.headers.get("x-cron-signature")||"";
    if(timestamp&&signature){const {data,error}=await admin.rpc("tc_verify_job_source_scan_signature",{p_timestamp:timestamp,p_signature:signature});cron=!error&&data===true;}
  }
  if(!superAdmin&&!cron) return reply({error:"Super Admin AAL2 or valid signed scheduler request required"},401);

  const {data:reviews,error}=await admin.from("government_notice_reviews")
    .select("id,source_id,title,official_url,category,notice_reference,notice_date,application_start,application_end,vacancies,eligibility_summary,details,verification,status,ai_extraction_status,verified_by,verified_at")
    .eq("status","pending").not("verified_by","is",null).order("verified_at",{ascending:true}).limit(500);
  if(error) return reply({error:"Could not load verified Government notices",detail:error.message},500);
  const ids=[...new Set((reviews||[]).map(r=>r.source_id))];
  const {data:sources,error:sourceError}=await admin.from("government_notice_sources").select("id,enabled,authority,scope,state,base_url").in("id",ids);
  if(sourceError) return reply({error:"Could not load registered official sources",detail:sourceError.message},500);
  const sourceMap=new Map((sources||[]).map(s=>[s.id,s]));
  const results:Record<string,unknown>[]=[]; let eligible=0,published=0,blocked=0,failed=0,attempts=0;
  for(const review of reviews||[]){
    const source=sourceMap.get(review.source_id)||null;
    const gate=evaluateGovernmentPublicationGate(review,source);
    if(!gate.allowed){blocked++;results.push({id:review.id,title:review.title,eligible:false,reasons:gate.reasons});continue;}
    eligible++;
    if(!publish){results.push({id:review.id,title:review.title,eligible:true,published:false,note:"Preview only; no records changed."});continue;}
    if(attempts>=limit){results.push({id:review.id,title:review.title,eligible:true,published:false,note:"Eligible; per-run publication limit reached. Kept queued for the next run."});continue;}
    attempts++;
    const {data,error:rpcError}=await admin.rpc("tc_publish_verified_government_notice",{p_review_id:review.id});
    if(rpcError||!data?.success){failed++;results.push({id:review.id,eligible:true,published:false,error:rpcError?.message||"Publisher did not confirm success"});continue;}
    published++;results.push({id:review.id,eligible:true,published:true,job_id:data.job_id,idempotent:data.idempotent===true});
  }
  return reply({ok:failed===0,publish_requested:publish,dry_run:!publish,checked:results.length,scan_limit:500,publish_limit:limit,has_more_candidates:(reviews||[]).length===500,eligible,published,blocked,failed,results,note:publish?"Only verified, gate-passing Government recruitment notices were sent to the atomic publisher.":"Preview only. No Government jobs were published."});
});
