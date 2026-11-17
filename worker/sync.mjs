export function parseOperators(value){try{const parsed=JSON.parse(value??'[]');return new Set(Array.isArray(parsed)?parsed.filter(id=>typeof id==='string'&&id.trim()).map(id=>id.trim()):[]);}catch{return new Set();}}
export function createSyncGate({enabled,operators}={}){
 const allow=parseOperators(operators);
 return {run(userId){if(String(enabled).toLowerCase()!=='true')return {status:503,body:{code:'SYNC_NOT_ENABLED',message:'การซิงก์ยังไม่เปิดใช้งาน'}};if(!allow.has(userId))return {status:403,body:{code:'SYNC_FORBIDDEN'}};
 // Phase 0 gate: even when the flag and allowlist are set, no upstream call exists until the function source,
 // accepted service identity/header, payload, response schema and failure semantics have been verified.
 return {status:503,body:{code:'SYNC_PHASE_0_REQUIRED',message:'ต้องตรวจ source และ contract ของ syncOspPrices ก่อนเปิดใช้งาน'}};}};
}
