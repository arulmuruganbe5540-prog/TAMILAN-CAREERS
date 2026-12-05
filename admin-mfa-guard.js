/* Shared Super Admin MFA gate. Enforces AAL2 whenever a verified TOTP factor exists. */
(function(){
  window.tcRequireAdminMfa = async function(sb){
    try{
      const {data:factors,error:factorError}=await sb.auth.mfa.listFactors();
      if(factorError)throw factorError;
      const verified=(factors?.totp||[]).some(f=>f.status==='verified');
      if(!verified)return true;
      const {data:assurance,error:assuranceError}=await sb.auth.mfa.getAuthenticatorAssuranceLevel();
      if(assuranceError)throw assuranceError;
      if(assurance?.currentLevel==='aal2')return true;
      location.replace('super-admin-login.html?returnTo='+encodeURIComponent(location.pathname.split('/').pop()+location.search+location.hash));
      return false;
    }catch(error){
      console.error('Super Admin MFA verification failed',error);
      location.replace('super-admin-login.html?returnTo='+encodeURIComponent(location.pathname.split('/').pop()+location.search+location.hash));
      return false;
    }
  };
})();