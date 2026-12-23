const encoder=new TextEncoder();
const b64=bytes=>btoa(String.fromCharCode(...new Uint8Array(bytes))).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');
const random=()=>b64(crypto.getRandomValues(new Uint8Array(32)));
const TIMEOUT_MS=10000;
async function responseJson(response){const data=await response.json().catch(()=>({}));if(!response.ok)throw Object.assign(new Error('CENTRAL_UPSTREAM'),{status:response.status});return data;}

export function createCentralOAuthClient({supabaseUrl,publishableKey,redirectUri,fetch=globalThis.fetch,clientId}={}){
  if(!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(supabaseUrl??'')||!/^https:\/\//.test(redirectUri??'')||typeof fetch!=='function'||typeof clientId!=='string'||!clientId.trim()||typeof publishableKey!=='string'||!publishableKey.trim()||/\s/.test(publishableKey))throw new Error('CENTRAL_CONFIGURATION');
  const issuer=supabaseUrl+'/auth/v1';
  const call=(url,init={})=>fetch(url,{...init,signal:AbortSignal.timeout(TIMEOUT_MS)});
  const rpc=async(name,tokens,body={})=>responseJson(await call(supabaseUrl+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:publishableKey,authorization:`Bearer ${tokens.access_token}`,'content-type':'application/json','content-profile':'central'},body:JSON.stringify(body)}));
  return {
    async begin(returnTo='/'){
      const state=random(),verifier=random();
      const challenge=b64(await crypto.subtle.digest('SHA-256',encoder.encode(verifier)));
      const url=new URL(issuer+'/oauth/authorize');
      for(const [key,value] of Object.entries({response_type:'code',client_id:clientId,redirect_uri:redirectUri,scope:'openid profile',state,code_challenge:challenge,code_challenge_method:'S256'}))url.searchParams.set(key,value);
      return {url:String(url),state,verifier,returnTo};
    },
    async complete(callbackUrl){const url=new URL(callbackUrl,redirectUri);const code=url.searchParams.get('code');if(!code||url.searchParams.get('error'))throw new Error('OAUTH_DENIED');return {code};},
    async exchangeCode({code,verifier}){const body=new URLSearchParams({grant_type:'authorization_code',client_id:clientId,redirect_uri:redirectUri,code,code_verifier:verifier});return responseJson(await call(issuer+'/oauth/token',{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},body:String(body)}));},
    async refresh(refreshToken){const body=new URLSearchParams({grant_type:'refresh_token',client_id:clientId,refresh_token:refreshToken});return responseJson(await call(issuer+'/oauth/token',{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},body:String(body)}));},
    async estimatorEntitlement(tokens){
      const lease=await rpc('issue_lease',tokens),profile=await rpc('resource_profile',tokens);
      const user=await responseJson(await call(issuer+'/user',{headers:{apikey:publishableKey,authorization:`Bearer ${tokens.access_token}`}}));
      const confirmed=typeof user?.email==='string'&&user.email.trim()&&(user.email_confirmed_at||user.confirmed_at);
      const same=typeof lease?.subject==='string'&&lease.subject===user?.id;
      return {system_id:lease?.system,active:lease?.entitled===true&&lease?.accountStatus==='active'&&Boolean(confirmed)&&same,sub:user?.id,name:typeof profile?.displayName==='string'?profile.displayName:(user?.user_metadata?.display_name??user?.user_metadata?.name??'')};
    },
    async logout(tokens){await rpc('revoke_resource_grant',tokens,{scope:'current'});},
  };
}
