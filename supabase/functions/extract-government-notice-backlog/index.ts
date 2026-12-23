import { createClient } from "npm:@supabase/supabase-js@2";
const cors={"Access-Control-Allow-Origin":"https://tamilancareers.in","Vary":"Origin","Access-Control-Allow-Headers":"authorization, apikey, content-type, x-client-info, x-cron-timestamp, x-cron-signature","Access-Control-Allow-Methods":"POST, OPTIONS"};
const reply=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...cors,"content-type":"application/json","cache-control":"no-store"}});
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 if(req.method!=="POST")return reply({error:"POST only"},405);
 const url=Deno.env.get("SUPABASE_URL"),service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
 if(!url||!service)return reply({error:"Server configuration missing"},500);
 const admin=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
 const timestamp=req.headers.get("x-cron-timestamp")||"",signature=req.headers.get("x-cron-signature")||"";
 if(!timestamp||!signature)return reply({error:"Scheduled extraction signature required"},401);
 const {data:valid,error:signatureError}=await admin.rpc("tc_verify_job_source_scan_signature",{p_timestamp:timestamp,p_signature:signature});
 if(signatureError||valid!==true)return reply({error:"Invalid scheduled extraction signature"},401);
 const {data:modules,error:moduleError}=await admin.from("mangai_control_modules").select("module_key,enabled").in("module_key",["global_automation","government_jobs"]);
 if(moduleError)return reply({error:"Government automation control state unavailable"},503);
 const controls=new Map((modules||[]).map((item:any)=>[item.module_key,item.enabled]));
 if(controls.get("global_automation")!==true||controls.get("government_jobs")!==true)return reply({ok:true,paused:true,attempted:0,succeeded:0,failed:0},423);
 // Extraction eligibility is independent from editorial review status. A notice held in
 // needs_edit may still need a first extraction pass; keep it in human review after extraction.
 const {data:rows,error}=await admin.from("government_notice_reviews").select("id,official_url")
  .in("status",["pending","needs_edit"]).eq("ai_extraction_status","pending")
  .order("created_at",{ascending:true}).limit(3);
 if(error)return reply({error:"Could not load pending official notices",detail:error.message},500);
 let attempted=0,succeeded=0,failed=0;
 for(const row of rows||[]){
  attempted++;
  const pdf=/\.pdf(?:$|[?#])/i.test(row.official_url);
  const slug=pdf?"extract-government-notice-pdf":"extract-government-notice-html";
  try{
   const response=await fetch(url+"/functions/v1/"+slug,{method:"POST",headers:{"Authorization":"Bearer "+service,"apikey":service,"Content-Type":"application/json","x-cron-timestamp":timestamp,"x-cron-signature":signature},body:JSON.stringify({review_id:row.id}),signal:AbortSignal.timeout(pdf?35000:28000)});
   let payload:any={};try{payload=await response.json()}catch{}
   if(response.ok&&payload?.ok===true){succeeded++;continue}
   failed++;const message=[payload?.code,payload?.error,payload?.detail,payload?.upstream_status ? "upstream HTTP "+payload.upstream_status : null].filter(Boolean).join(": ").toString().slice(0,420);
   await admin.from("government_notice_reviews").update({ai_extraction_status:"failed",ai_extraction_error:message,ai_extracted_at:new Date().toISOString(),updated_at:new Date().toISOString()}).eq("id",row.id).eq("ai_extraction_status","pending");
  }catch(e){
   failed++;const message=("EXTRACTION_REQUEST_FAILED: "+String(e)).slice(0,420);
   await admin.from("government_notice_reviews").update({ai_extraction_status:"failed",ai_extraction_error:message,ai_extracted_at:new Date().toISOString(),updated_at:new Date().toISOString()}).eq("id",row.id).eq("ai_extraction_status","pending");
  }
 }
 return reply({ok:true,attempted,succeeded,failed,remaining_note:"Only official source documents are processed; extracted facts remain unverified and are never auto-published."});
});