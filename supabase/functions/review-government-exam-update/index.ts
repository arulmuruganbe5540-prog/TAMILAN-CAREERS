import { createClient } from "npm:@supabase/supabase-js@2";

const cors={"Access-Control-Allow-Origin":"https://tamilancareers.in","Vary":"Origin","Access-Control-Allow-Headers":"authorization, apikey, content-type, x-client-info","Access-Control-Allow-Methods":"POST, OPTIONS"};
const reply=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...cors,"content-type":"application/json","cache-control":"no-store"}});
function aal2(token:string){try{const p=token.split(".")[1];if(!p)return false;const s=p.replace(/-/g,"+").replace(/_/g,"/");return JSON.parse(atob(s+"=".repeat((4-s.length%4)%4))).aal==="aal2";}catch{return false;}}
function sameOfficialHost(url:string,base:string){try{const a=new URL(url),b=new URL(base);return a.protocol==="https:"&&a.hostname===b.hostname;}catch{return false;}}
function validDate(v:unknown){if(typeof v!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(v))return false;const d=new Date(v+"T00:00:00Z");return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===v;}
const allowedFields=["update_title","description","published_date","exam_date"] as const;
Deno.serve(async(req)=>{
  if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
  if(req.method!=="POST")return reply({error:"POST only"},405);
  const url=Deno.env.get("SUPABASE_URL"),service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"),anon=Deno.env.get("SUPABASE_ANON_KEY");
  if(!url||!service||!anon)return reply({error:"Server configuration missing"},500);
  const token=(req.headers.get("authorization")||"").replace(/^Bearer\s+/i,"");
  if(!token||!aal2(token))return reply({error:"MFA AAL2 is required"},401);
  const userClient=createClient(url,anon,{global:{headers:{Authorization:"Bearer "+token}},auth:{persistSession:false,autoRefreshToken:false}});
  const {data:{user},error:userError}=await userClient.auth.getUser(token);
  if(userError||!user)return reply({error:"Valid signed-in Super Admin session required"},401);
  const admin=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data:roles,error:roleError}=await admin.from("user_roles").select("role").eq("user_id",user.id);
  if(roleError||!roles?.some(r=>r.role==="super_admin"))return reply({error:"Super Admin role required"},403);
  let body:any;try{body=await req.json();}catch{return reply({error:"Valid JSON body required"},400);}
  if(body.action==="submit"){
    if(body.notice_opened!==true||body.facts_compared!==true||body.confirmed_official_source!==true)return reply({error:"Open the official notice and explicitly confirm the source and fact comparison before submitting."},400);
    const {data:item,error:itemError}=await admin.from("government_exam_updates").select("id,exam_name,authority,update_type,update_title,description,published_date,exam_date,official_url,is_official,verification_status,status").eq("id",body.exam_update_id).eq("is_official",true).eq("verification_status","verified").eq("status","published").maybeSingle();
    if(itemError||!item)return reply({error:"Only verified, published official exam updates can enter this review workflow."},404);
    const {data:sources,error:sourceError}=await admin.from("government_notice_sources").select("base_url").eq("enabled",true);
    if(sourceError)return reply({error:"Could not verify registered official sources"},500);
    const source=(sources||[]).find(s=>sameOfficialHost(item.official_url,s.base_url));
    if(!source||typeof body.evidence_url!=="string"||!sameOfficialHost(body.evidence_url,source.base_url))return reply({error:"Evidence URL must be HTTPS on the same registered official source host."},400);
    if(!body.proposed_values||typeof body.proposed_values!=="object"||Array.isArray(body.proposed_values))return reply({error:"Proposed values object is required"},400);
    const keys=Object.keys(body.proposed_values);
    if(!keys.length||keys.some(k=>!allowedFields.includes(k as any)))return reply({error:"Only update title, description, published date, and exam date may be proposed."},400);
    for(const k of ["published_date","exam_date"])if(k in body.proposed_values&&body.proposed_values[k]!==null&&!validDate(body.proposed_values[k]))return reply({error:k+" must be a valid YYYY-MM-DD date or null."},400);
    for(const k of ["update_title","description"])if(k in body.proposed_values&&(typeof body.proposed_values[k]!=="string"||!body.proposed_values[k].trim()))return reply({error:k+" must be non-empty text."},400);
    const previous_values=Object.fromEntries(keys.map(k=>[k,(item as any)[k]??null]));
    const review_id=crypto.randomUUID();
    const {data:event,error:insertError}=await admin.from("government_exam_update_review_events").insert({review_id,exam_update_id:item.id,event_type:"review_submitted",actor_user_id:user.id,evidence_url:body.evidence_url,previous_values,proposed_values:body.proposed_values,decision_reason:"Submitted for explicit Super Admin review; public content remains unchanged."}).select("id,review_id,event_type,created_at").single();
    if(insertError)return reply({error:"Could not record review submission",detail:insertError.message},500);
    return reply({ok:true,event,public_record_changed:false,note:"Proposal and evidence recorded. The published exam update was not changed."},201);
  }
  if(body.action==="decide"){
    const reviewId=body.review_id,decision=body.decision,reason=typeof body.reason==="string"?body.reason.trim():"";
    if(typeof reviewId!=="string"||!["approved","rejected"].includes(decision)||reason.length<10)return reply({error:"A review ID, approved/rejected decision, and reason of at least 10 characters are required."},400);
    const {data:events,error:eventError}=await admin.from("government_exam_update_review_events").select("id,event_type,exam_update_id,review_id").eq("review_id",reviewId).order("created_at",{ascending:false}).limit(10);
    if(eventError)return reply({error:"Could not load review history"},500);
    if(!events?.length||events[events.length-1].event_type!=="review_submitted"||events.some(e=>e.event_type==="review_approved"||e.event_type==="review_rejected"))return reply({error:"Review is missing, already decided, or not in a pending state."},409);
    const submitted=events.find(e=>e.event_type==="review_submitted");
    const {data:event,error:insertError}=await admin.from("government_exam_update_review_events").insert({review_id:reviewId,exam_update_id:submitted!.exam_update_id,event_type:decision==="approved"?"review_approved":"review_rejected",actor_user_id:user.id,decision_reason:reason}).select("id,review_id,event_type,created_at").single();
    if(insertError)return reply({error:"Could not append review decision",detail:insertError.message},500);
    return reply({ok:true,event,public_record_changed:false,note:decision==="approved"?"Review approved and recorded. A separate explicit publishing action is still required; no public data was changed.":"Review rejected and recorded. No public data was changed."},201);
  }
  if(body.action==="history"){
    const {data:history,error}=await admin.from("government_exam_update_review_events").select("id,review_id,exam_update_id,event_type,actor_user_id,evidence_url,previous_values,proposed_values,decision_reason,created_at").order("created_at",{ascending:false}).limit(50);
    if(error)return reply({error:"Could not load review audit history",detail:error.message},500);
    return reply({ok:true,history:history||[],count:history?.length||0});
  }
  return reply({error:"action must be submit or decide"},400);
});
