import { createClient } from "npm:@supabase/supabase-js@2";
const SITE_ORIGIN = "https://tamilancareers.in";
const corsHeaders = {"Access-Control-Allow-Origin":SITE_ORIGIN,"Access-Control-Allow-Headers":"authorization, apikey, x-client-info, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Vary":"Origin"};
const reply=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...corsHeaders,"Content-Type":"application/json"}});
const allowedRole=(role:unknown):role is "admin"|"moderator"=>role==="admin"||role==="moderator";
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:corsHeaders});
 if(req.method!=="POST")return reply({error:"POST only"},405);
 const origin=req.headers.get("Origin");if(origin&&origin!==SITE_ORIGIN)return reply({error:"Origin not allowed"},403);
 try{
  const url=Deno.env.get("SUPABASE_URL");
  const pkeys=JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS")||"{}");
  const skeys=JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS")||"{}");
  const pkey=pkeys.default||Deno.env.get("SUPABASE_ANON_KEY");
  const skey=skeys.default||Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if(!url||!pkey||!skey)return reply({error:"Supabase server configuration unavailable"},500);
  const auth=req.headers.get("Authorization");if(!auth?.startsWith("Bearer "))return reply({error:"Login required"},401);
  const jwt=auth.slice(7);
  const userClient=createClient(url,pkey,{global:{headers:{Authorization:`Bearer ${jwt}`}},auth:{persistSession:false,autoRefreshToken:false}});
  const adminClient=createClient(url,skey,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data:authData,error:authError}=await userClient.auth.getUser(jwt);const caller=authData?.user;
  if(authError||!caller)return reply({error:"Invalid session"},401);
  const {data:aal,error:aalError}=await userClient.auth.mfa.getAuthenticatorAssuranceLevel();
  if(aalError||aal?.currentLevel!=="aal2")return reply({error:"Authenticator MFA verification (AAL2) is required"},403);
  const {data:superRole,error:superError}=await userClient.from("user_roles").select("role").eq("user_id",caller.id).eq("role","super_admin").maybeSingle();
  if(superError||!superRole)return reply({error:"Super Admin access required"},403);
  const {data:quota,error:quotaError}=await adminClient.rpc("consume_edge_function_rate_limit",{p_user_id:caller.id,p_scope:"blogger_admin_invitations",p_limit:20,p_window_seconds:60});
  if(quotaError)return reply({error:"Rate limit service unavailable"},503);
  if(!quota?.allowed)return reply({error:"Too many requests. Retry later.",retry_after_seconds:quota.retry_after_seconds},429);
  const body=await req.json();const action=body?.action;
  if(action==="list"){
   const [{data:roles,error:rolesErr},{data:invites,error:invitesErr}]=await Promise.all([
    adminClient.from("user_roles").select("user_id,role,created_at").in("role",["admin","moderator"]).order("created_at",{ascending:false}),
    adminClient.from("blogger_admin_invitations").select("id,email,invited_role,invited_user_id,status,expires_at,created_at").order("created_at",{ascending:false}).limit(100)
   ]);
   if(rolesErr||invitesErr)return reply({error:"Unable to load admin access list"},500);
   const ids=[...new Set((roles||[]).map((r:any)=>r.user_id))];
   const {data:profiles,error:profileErr}=ids.length?await adminClient.from("profiles").select("id,email,full_name").in("id",ids):{data:[],error:null};
   if(profileErr)return reply({error:"Unable to load account profiles"},500);
   for(const invite of invites||[]){if(invite.status!=="pending"||!invite.invited_user_id)continue;const {data:u}=await adminClient.auth.admin.getUserById(invite.invited_user_id);if(u?.user?.email_confirmed_at){await adminClient.from("blogger_admin_invitations").update({status:"accepted",accepted_at:new Date().toISOString(),updated_at:new Date().toISOString()}).eq("id",invite.id).eq("status","pending");invite.status="accepted";}}
   const members=(roles||[]).map((r:any)=>{const p=(profiles||[]).find((x:any)=>x.id===r.user_id);const inv=(invites||[]).find((x:any)=>x.invited_user_id===r.user_id&&x.invited_role===r.role);return {user_id:r.user_id,role:r.role,email:p?.email||inv?.email||"Email unavailable",full_name:p?.full_name||"",status:inv?.status||"active",created_at:r.created_at};});
   return reply({success:true,members,invitations:invites||[]});
  }
  if(action==="invite"){
   const email=typeof body.email==="string"?body.email.trim().toLowerCase():"";const role=body.role;
   if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.length>254)return reply({error:"Enter a valid email address"},400);
   if(!allowedRole(role))return reply({error:"Only Admin or Moderator can be invited. Super Admin cannot be assigned here."},400);
   const {data:pending,error:pendingErr}=await adminClient.from("blogger_admin_invitations").select("id").eq("status","pending").eq("invited_role",role).ilike("email",email).maybeSingle();
   if(pendingErr)return reply({error:"Could not check existing invitations"},500);if(pending)return reply({error:"A pending invitation already exists for this email and role"},409);
   const {data:userList,error:listErr}=await adminClient.auth.admin.listUsers({page:1,perPage:1000});if(listErr)return reply({error:"Could not check existing accounts"},500);
   const existing=(userList.users||[]).find((u:any)=>u.email?.toLowerCase()===email);let invitedUser:any=existing||null;let status:"pending"|"accepted"="pending";
   if(existing?.email_confirmed_at)status="accepted";
   else if(existing)return reply({error:"An account already exists with this email but is not verified. Ask the user to complete email verification first."},409);
   else{const {data,error}=await adminClient.auth.admin.inviteUserByEmail(email,{redirectTo:SITE_ORIGIN+"/super-admin-login.html"});if(error||!data?.user)return reply({error:error?.message||"Supabase could not send the invitation email. Check Auth SMTP settings."},502);invitedUser=data.user;}
   const {error:grantErr}=await adminClient.from("user_roles").upsert({user_id:invitedUser.id,role},{onConflict:"user_id,role",ignoreDuplicates:true});
   if(grantErr)return reply({error:"Invitation was created but the role could not be assigned. Contact the project owner."},500);
   const {data:saved,error:saveErr}=await adminClient.from("blogger_admin_invitations").insert({email,invited_role:role,invited_by:caller.id,invited_user_id:invitedUser.id,status,accepted_at:status==="accepted"?new Date().toISOString():null,updated_by:caller.id}).select("id,email,invited_role,invited_user_id,status,expires_at,created_at").single();
   if(saveErr){await adminClient.from("user_roles").delete().eq("user_id",invitedUser.id).eq("role",role);return reply({error:"Could not record invitation. The assigned role was rolled back."},500);}
   return reply({success:true,invitation:saved,message:status==="accepted"?"Role access granted to the existing verified account.":"Invitation email sent. Access is pending email confirmation."});
  }
  if(action==="revoke"){
   const userId=typeof body.user_id==="string"?body.user_id:"";const role=body.role;
   if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(userId)||!allowedRole(role))return reply({error:"Valid user and Admin/Moderator role are required"},400);
   const {data:removed,error:removeErr}=await adminClient.from("user_roles").delete().eq("user_id",userId).eq("role",role).select("id");
   if(removeErr)return reply({error:"Could not revoke role access"},500);
   await adminClient.from("blogger_admin_invitations").update({status:"cancelled",revoked_at:new Date().toISOString(),updated_by:caller.id,updated_at:new Date().toISOString()}).eq("invited_user_id",userId).eq("invited_role",role).in("status",["pending","accepted"]);
   return reply({success:true,revoked:(removed||[]).length>0,message:"Role access revoked. The user account itself was not deleted."});
  }
  return reply({error:"Unknown action"},400);
 }catch(_e){return reply({error:"Invitation service encountered an unexpected error"},500);}
});