let csrf='';
async function json(path,method='GET',body={}){const response=await fetch(path,{method,credentials:'include',headers:{...(method==='POST'?{'content-type':'application/json','x-csrf-token':csrf}:{})},body:method==='POST'?JSON.stringify(body):undefined});const data=await response.json().catch(()=>({}));if(!response.ok)throw Object.assign(new Error(data.code||'AUTH_UNAVAILABLE'),{code:data.code||'AUTH_UNAVAILABLE'});return data;}
export async function estimatorApiFetch(path,init={}){const method=init.method??'GET';return fetch(path,{...init,method,credentials:'include',headers:{...(init.headers||{}),...(method==='POST'?{'content-type':'application/json','x-csrf-token':csrf}:{})}});}
async function logout(){try{await json('/session/logout','POST');}finally{csrf='';}}
async function boot(){
 if(location.pathname!=='/callback'&&new URLSearchParams(location.search).get('from')==='central'){const status=await json('/session/status').catch(()=>null);if(status)csrf=status.csrf;await logout().catch(()=>{});history.replaceState({},'','/');sessionStorage.removeItem('estimator-auto-login');throw Object.assign(new Error('UNAUTHENTICATED'),{code:'UNAUTHENTICATED'});}
 if(location.pathname==='/callback'){const completed=await json('/session/oauth/complete','POST',{url:location.href});csrf=completed.csrf??csrf;history.replaceState({},'',completed.returnTo||'/');}
 const status=await json('/session/status');csrf=status.csrf;return status.profile;
}
async function startLogin(){const data=await json('/session/oauth/start','POST',{returnTo:'/'});if(typeof data.url!=='string')throw new Error('AUTH_UNAVAILABLE');location.assign(data.url);}
export async function estimatorCentralEntry(error){
 const code=error?.code||error?.message||'UNAUTHENTICATED',key='estimator-auto-login',recent=(()=>{try{const value=sessionStorage.getItem(key);return value!==null&&Date.now()-Number(value)<30000;}catch{return false;}})();
 if(code==='UNAUTHENTICATED'&&!recent){try{sessionStorage.setItem(key,String(Date.now()));await startLogin();return;}catch{}}
 let box=document.getElementById('estimator-central-entry');if(!box){box=document.createElement('div');box.id='estimator-central-entry';box.style.cssText='position:fixed;inset:0;z-index:999999;display:flex;align-items:center;justify-content:center;background:#071426;color:#fff;font-family:system-ui,sans-serif;padding:24px';box.innerHTML='<div style="max-width:440px;text-align:center;background:#10233c;border-radius:18px;padding:32px"><h1>Fiber Optic Cost Estimator</h1><p data-message></p><button type="button" style="min-height:44px;padding:10px 20px;border:0;border-radius:10px;background:#29c6a3;font-weight:700;cursor:pointer">เข้าสู่ระบบด้วย Central</button></div>';document.body.appendChild(box);box.querySelector('button').onclick=()=>startLogin().catch(()=>{});}box.querySelector('[data-message]').textContent=code==='FORBIDDEN'?'บัญชีนี้ยังไม่มีสิทธิ์ใช้งาน Estimator กรุณาติดต่อผู้ดูแลระบบ':'ยังเข้าสู่ระบบ Estimator ไม่ได้ในขณะนี้';
}
globalThis.estimatorApiFetch=estimatorApiFetch;
globalThis.estimatorCentralBoot=boot;
globalThis.estimatorCentralEntry=estimatorCentralEntry;
