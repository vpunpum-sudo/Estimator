export class SessionStore{
 constructor(state){this.storage=state.storage;}
 async fetch(request){
  try{
   const {op,key,row}=await request.json();if(typeof key!=='string'||key.length>256)return Response.json({code:'BAD_REQUEST'},{status:400});
   if(op==='get')return Response.json({row:await this.storage.get(key)});
   if(op==='set'){await this.storage.put(key,row);return Response.json({ok:true});}
   if(op==='delete'){await this.storage.delete(key);return Response.json({ok:true});}
   return Response.json({code:'BAD_REQUEST'},{status:400});
  }catch{return Response.json({code:'UNAVAILABLE'},{status:503});}
 }
}
