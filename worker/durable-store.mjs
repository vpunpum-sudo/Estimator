export function durableSessionStore({namespace}){
 if(!namespace||typeof namespace.idFromName!=='function'||typeof namespace.get!=='function')throw Error('SESSION_CONFIGURATION');
 async function call(key,op,row){
  const stub=namespace.get(namespace.idFromName(`estimator-session:${key}`));
  const response=await stub.fetch(new Request('https://session.internal/',{method:'POST',body:JSON.stringify({op,key,row})}));
  if(!response.ok)throw Error('SESSION_UNAVAILABLE');return response.json();
 }
 return {get:async key=>(await call(key,'get')).row,set:async(key,row)=>{await call(key,'set',row);},delete:async key=>{await call(key,'delete');}};
}
