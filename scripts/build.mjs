import {readFile,writeFile,mkdir,copyFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {applyViewerPatches} from '../viewer-patch/build-viewer.mjs';
const root=new URL('../',import.meta.url),legacy=new URL('legacy/index.html',root);
const expectedLine=(await readFile(new URL('legacy/index.html.sha256',root),'utf8')).trim(),expected=expectedLine.match(/^([a-f0-9]{64})  index\.html$/)?.[1];if(!expected)throw new Error('invalid legacy/index.html.sha256 format');
const source=await readFile(legacy,'utf8'),actual=createHash('sha256').update(source).digest('hex');if(actual!==expected)throw new Error(`legacy source SHA-256 drift: expected ${expected}, got ${actual}`);
const result=applyViewerPatches(source);if(result.report.length!==10||result.report.some(({applied})=>applied!==1))throw new Error('legacy patch count drift');
for(const banned of ['identitytoolkit.googleapis.com','securetoken.googleapis.com','firestore.googleapis.com','cloudfunctions.net','fiber-estimator-anonymous-auth-v1'])if(result.output.includes(banned))throw new Error(`built page still contains forbidden Firebase client marker: ${banned}`);
await mkdir(new URL('public/',root),{recursive:true});await writeFile(new URL('public/index.html',root),result.output);await copyFile(new URL('viewer-patch/estimator-central-auth.mjs',root),new URL('public/estimator-central-auth.mjs',root));console.log(`built public/index.html with ${result.report.length} counted patches`);
