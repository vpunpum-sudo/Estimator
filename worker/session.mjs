const encoder=new TextEncoder();
function randomToken(){const bytes=crypto.getRandomValues(new Uint8Array(32));return btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');}
function equal(a,b){if(typeof a!=='string'||typeof b!=='string'||a.length!==b.length)return false;const x=encoder.encode(a),y=encoder.encode(b);let diff=0;for(let i=0;i<x.length;i++)diff|=x[i]^y[i];return diff===0;}
function cookies(header){return Object.fromEntries(String(header??'').split(';').map(x=>x.trim().split('=')).filter(x=>x.length===2));}
function safeReturnTo(value){return typeof value==='string'&&/^\/(?!\/)[^\r\n]*$/.test(value)?value:'/';}
export function memorySessionStore(){const rows=new Map();return {get:async k=>rows.get(k),set:async(k,v)=>rows.set(k,v),delete:async k=>rows.delete(k)};}

export function createEstimatorSession({store,central,oauth,origin,now=Date.now,secure=true}={}){
 if(!store||!central||!oauth||!origin)throw new Error('SESSION_CONFIGURATION');
 const cookie=(name,value,maxAge,path='/')=>`${name}=${value}; HttpOnly; SameSite=Lax; Path=${path}; Max-Age=${maxAge}${secure?'; Secure':''}`;
 const reply=(status,body,headers={})=>({status,body,headers:{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...headers}});
 async function current(headers){const id=cookies(headers.cookie)['estimator-session'];const session=id?await store.get('session:'+id):null;if(!session||session.absoluteExpiresAt<=now())return {id,session:null};return {id,session};}
 // The Central access token lives much shorter than the 8 hour Estimator session, so it is renewed when Central rejects it.
 async function renew({id,session}){
  const used=session.tokens?.refresh_token;if(!used)throw new Error('UNAUTHENTICATED');
  let tokens;
  try{tokens=await central.refresh(used);if(typeof tokens?.access_token!=='string')throw new Error('CENTRAL_UPSTREAM');}
  catch(error){
   // A parallel request may already have used this refresh token and stored the new one.
   const latest=await store.get('session:'+id);if(latest&&latest.tokens?.refresh_token!==used)return latest;
   if([400,401,403].includes(error?.status))throw new Error('UNAUTHENTICATED');
   throw error;
  }
  const renewed={...session,tokens:{...session.tokens,...tokens}};await store.set('session:'+id,renewed);return renewed;
 }
 async function authorize(headers){const found=await current(headers);if(!found.session)throw new Error('UNAUTHENTICATED');let access;try{access=await central.estimatorEntitlement(found.session.tokens);}catch(error){if(error?.status!==401)throw error;found.session=await renew(found);access=await central.estimatorEntitlement(found.session.tokens);}if(access?.system_id!=='estimator'||access?.active!==true||typeof access?.sub!=='string'||!access.sub)throw new Error('FORBIDDEN');return {...found,access};}
 async function handle({method,path,headers={},body={}}={}){
  if(method==='POST'&&headers.origin!==origin)return reply(403,{code:'CSRF'});
  const jar=cookies(headers.cookie);
  try{
   if(method==='POST'&&path==='/session/oauth/start'){
    const flow=await oauth.begin(safeReturnTo(body.returnTo));if(!flow?.url||!flow?.state||!flow?.verifier)throw new Error('OAUTH_DENIED');
    const pending=randomToken();await store.set('oauth:'+pending,{...flow,returnTo:safeReturnTo(flow.returnTo),expiresAt:now()+300000});
    return reply(200,{url:flow.url},{'Set-Cookie':cookie('estimator-oauth',pending,300)});
   }
   if(method==='POST'&&path==='/session/oauth/complete'){
    const pendingId=jar['estimator-oauth'],pending=pendingId?await store.get('oauth:'+pendingId):null;if(!pending||pending.expiresAt<=now())throw new Error('OAUTH_DENIED');
    const callback=new URL(body.url,origin);if(callback.origin!==origin||!equal(callback.searchParams.get('state'),pending.state))throw new Error('OAUTH_DENIED');
    await store.delete('oauth:'+pendingId);const code=await oauth.complete(body.url,pending);const tokens=await central.exchangeCode({...code,verifier:pending.verifier});
    const fresh=randomToken(),csrf=randomToken();await store.set('session:'+fresh,{tokens,csrf,absoluteExpiresAt:now()+28800000});
    return reply(200,{csrf,returnTo:pending.returnTo},{'Set-Cookie':cookie('estimator-session',fresh,28800)});
   }
   const auth=await authorize(headers);
   if(method==='POST'&&!equal(headers['x-csrf-token'],auth.session.csrf))return reply(403,{code:'CSRF'});
   if(method==='GET'&&path==='/session/status')return reply(200,{csrf:auth.session.csrf,profile:{sub:auth.access.sub,name:auth.access.name??''}});
   if(method==='POST'&&path==='/session/logout'){try{await central.logout(auth.session.tokens);}finally{await store.delete('session:'+auth.id);}return reply(200,{ok:true},{'Set-Cookie':cookie('estimator-session','',0)});}
   return reply(404,{code:'NOT_FOUND'});
  }catch(error){if(error?.message==='UNAUTHENTICATED')return reply(401,{code:'UNAUTHENTICATED'},{'Set-Cookie':cookie('estimator-session','',0)});if(error?.message==='OAUTH_DENIED')return reply(403,{code:'OAUTH_DENIED'});if(error?.message==='FORBIDDEN')return reply(403,{code:'FORBIDDEN'});return reply(503,{code:'AUTH_UNAVAILABLE'});}
 }
 return {handle,authorize,reply,equal};
}
