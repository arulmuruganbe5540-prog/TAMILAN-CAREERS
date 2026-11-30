import { createClient } from "npm:@supabase/supabase-js@2";
import { evaluateGovernmentPublicationGate } from "../_shared/government-job-publication-gates.ts";
type NoticeReview = Parameters<typeof evaluateGovernmentPublicationGate>[0];
type NoticeSource = NonNullable<Parameters<typeof evaluateGovernmentPublicationGate>[1]>;
import { isModuleEnabled, loadModuleControlSnapshot } from "../_shared/mangai-module-control.ts";

const ORIGIN="https://tamilancareers.in";
const H={"Access-Control-Allow-Origin":ORIGIN,"Vary":"Origin","Access-Control-Allow-Headers":"authorization, apikey, x-client-info, content-type, x-cron-timestamp, x-cron-signature","Access-Control-Allow-Methods":"POST, OPTIONS","Content-Type":"application/json","Cache-Control":"no-store"};
const reply=(v:unknown,s=200)=>new Response(JSON.stringify(v),{status:s,headers:H});
const PAGE_SIZE=500;

Deno.serve(async(req:Request)=>{
  if(req.method==="OPTIONS") return new Response("ok",{headers:H});
  if(req.method!=="POST") return reply({error:"POST only"},405);
  const origin=req.headers.get("origin"); if(origin&&origin!==ORIGIN) return reply({error:"Origin not allowed"},403);
  const url=Deno.env.get("SUPABASE_URL")||"", service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")||"", anon=Deno.env.get("SUPABASE_ANON_KEY")||"";
  if(!url||!service||!anon) return reply({error:"Server configuration missing"},500);
  const admin=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
  let body:Record<string,unknown>={}; try { const b=await req.json(); if(b&&typeof b==="object"&&!Array.isArray(b)) body=b; } catch { /* Invalid or empty body uses the safe preview default. */ }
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

  const moduleControls = await loadModuleControlSnapshot(admin, ["global_automation","government_jobs"]);
  if (!moduleControls.ok) return reply({error:"Government automation control state is unavailable; publication stopped safely."},503);
  if (!isModuleEnabled(moduleControls, "government_jobs")) return reply({ok:true,paused:true,published:0,note:"Government job automation is paused by the Owner. No records or queue cursor were changed."},423);

  const {data:cursorData,error:cursorError}=await admin.rpc("tc_get_government_notice_publisher_cursor");
  if(cursorError) return reply({error:"Could not load Government publisher scan cursor",detail:cursorError.message},500);
  const cursor=Array.isArray(cursorData)?cursorData[0]:cursorData;
  if(!cursor||typeof cursor.version!=="number") return reply({error:"Government publisher scan cursor is unavailable"},500);

  const {data:reviews,error}=await admin.rpc("tc_get_government_notice_queue_page",{
    p_after_verified_at:cursor.cursor_verified_at||null,
    p_after_review_id:cursor.cursor_review_id||null,
    p_page_size:PAGE_SIZE
  });
  if(error) return reply({error:"Could not load the next verified Government notice page",detail:error.message},500);
  const page=(reviews||[]) as NoticeReview[];
  const ids=[...new Set(page.map((r)=>r.source_id))];
  const {data:sources,error:sourceError}=ids.length
    ? await admin.from("government_notice_sources").select("id,enabled,authority,scope,state,base_url").in("id",ids)
    : {data:[],error:null};
  if(sourceError) return reply({error:"Could not load registered official sources",detail:sourceError.message},500);
  const sourceMap=new Map(((sources||[]) as NoticeSource[]).map((s)=>[s.id,s] as const));
  const results:Record<string,unknown>[]=[]; let eligible=0,published=0,blocked=0,failed=0,attempts=0;
  let lastProcessed: NoticeReview | null = null;
  let hasMoreCandidates = false;
  for(const review of page){
    const source=sourceMap.get(review.source_id)||null;
    const gate=evaluateGovernmentPublicationGate(review,source);
    if(!gate.allowed){
      blocked++;
      results.push({id:review.id,title:review.title,eligible:false,reasons:gate.reasons});
      lastProcessed=review;
      continue;
    }
    eligible++;
    if(!publish){results.push({id:review.id,title:review.title,eligible:true,published:false,note:"Preview only; no records changed."});continue;}
    if(attempts>=limit){
      hasMoreCandidates = true;
      results.push({id:review.id,title:review.title,eligible:true,published:false,note:"Eligible; per-run publication limit reached. Kept queued for the next scan cycle."});
      break;
    }
    attempts++;
    const {data,error:rpcError}=await admin.rpc("tc_publish_verified_government_notice",{p_review_id:review.id});
    if(rpcError||!data?.success){
      failed++;
      results.push({id:review.id,eligible:true,published:false,error:rpcError?.message||"Publisher did not confirm success"});
      // Keep this row at the cursor boundary so transient failures are retried.
      hasMoreCandidates = true;
      break;
    } else {
      published++;
      results.push({id:review.id,eligible:true,published:true,job_id:data.job_id,idempotent:data.idempotent===true});
    }
    lastProcessed=review;
  }

  // Advance only through rows actually processed. Never jump over eligible rows
  // left queued by the per-run publication limit.
  const resetCursor=page.length<PAGE_SIZE && !hasMoreCandidates;
  let cursorAdvanced=false;
  if(publish && (lastProcessed||resetCursor)){
    const {data:advanceData,error:advanceError}=await admin.rpc("tc_advance_government_notice_publisher_cursor",{
      p_expected_version:cursor.version,
      p_cursor_verified_at:resetCursor?null:lastProcessed?.verified_at??null,
      p_cursor_review_id:resetCursor?null:lastProcessed?.id??null,
      p_reset:resetCursor
    });
    if(advanceError) return reply({error:"Queue scan completed but cursor advancement failed; safe retry will re-scan this page",detail:advanceError.message,checked:results.length,published,blocked,failed},500);
    cursorAdvanced=advanceData===true;
  }
  return reply({ok:failed===0,publish_requested:publish,dry_run:!publish,checked:results.length,scan_limit:PAGE_SIZE,publish_limit:limit,
    has_more_candidates:hasMoreCandidates || page.length===PAGE_SIZE,scan_cycle_complete:publish && resetCursor,cursor_advanced:cursorAdvanced,
    eligible,published,blocked,failed,results,
    note:publish?"Only verified, gate-passing Government recruitment notices were sent to the atomic publisher. Queue scanning advances by a stable verified_at/id cursor; publication remains capped per run.":"Preview only. No Government jobs were published and the queue cursor is unchanged."});
});
