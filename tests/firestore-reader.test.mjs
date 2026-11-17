import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync} from 'node:crypto';
import {createFirestorePriceReader} from '../worker/firestore-reader.mjs';
const {privateKey}=generateKeyPairSync('rsa',{modulusLength:2048});
const account=JSON.stringify({client_email:'reader@example.test',private_key:privateKey.export({type:'pkcs8',format:'pem'}),project_id:'engineering-design-workload'});
const s=value=>({stringValue:value}),i=value=>({integerValue:String(value)}),d=value=>({doubleValue:value});
test('reader signs with a throwaway key, pages ospestimate and returns only normalized UI fields',async()=>{
 const calls=[],responses=[{access_token:'token',expires_in:3600},[{document:{name:'projects/p/databases/ospestimate/documents/material_prices/a',fields:{materialCode:s('MAT-1'),description:s('Cable'),qty:i(5),totalAmount:d(50),unitPrice:d(10),H001:i(5)}}}],[{document:{name:'projects/p/databases/ospestimate/documents/material_prices/b',fields:{Material:s('MAT-2'),'Unit Price':d(20),locations:{arrayValue:{values:[{mapValue:{fields:{Plant:s('P1'),Storage:s('S1'),Qty:i(2)}}}]}}}}}],[]];
 const fetch=async(url,init={})=>{calls.push([String(url),init]);return Response.json(responses.shift());};
 const reader=createFirestorePriceReader({serviceAccountJson:account,projectId:'engineering-design-workload',databaseId:'ospestimate',collectionId:'material_prices',fetch,now:()=>1_800_000_000_000,pageSize:1,maxDocuments:10});
 const result=await reader.prices();assert.equal(result.truncated,false);assert.deepEqual(Object.keys(result.items[0]).sort(),['description','locations','material','price','qty','sapDataUpdatedAt','totalAmount']);assert.deepEqual(result.items[0].locations,[{plant:'H001',storageLocation:'',qty:5}]);assert.equal(result.items[1].locations[0].storageLocation,'S1');
 assert.match(calls[1][0],/databases\/ospestimate\/documents:runQuery/);const second=JSON.parse(calls[2][1].body);assert.equal(second.structuredQuery.startAt.before,false);assert.equal(calls.filter(([url])=>url.includes('oauth2.googleapis.com')).length,1);
});
test('reader fails closed with generic errors',async()=>{assert.throws(()=>createFirestorePriceReader({serviceAccountJson:'{}',projectId:'p',databaseId:'d',collectionId:'c'}),/FIRESTORE_READER_CONFIGURATION/);const reader=createFirestorePriceReader({serviceAccountJson:account,projectId:'engineering-design-workload',databaseId:'ospestimate',collectionId:'material_prices',fetch:async()=>new Response('secret',{status:500})});await assert.rejects(reader.prices(),error=>error.message==='FIRESTORE_READER_UNAVAILABLE'&&!error.stack.includes('secret'));});
