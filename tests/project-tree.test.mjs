import test from 'node:test';
import assert from 'node:assert/strict';
import {access,readFile} from 'node:fs/promises';
const root=new URL('../',import.meta.url);
test('deployable tree pins scripts, public Central values, safe defaults and immutable legacy hash',async()=>{
 for(const path of ['legacy/index.html','legacy/index.html.sha256','scripts/build.mjs','viewer-patch/build-viewer.mjs','viewer-patch/estimator-central-auth.mjs','worker/index.mjs','.gitignore','README.md'])await access(new URL(path,root));
 const pkg=JSON.parse(await readFile(new URL('package.json',root),'utf8'));assert.equal(pkg.scripts.build,'node scripts/build.mjs');assert.match(pkg.devDependencies.wrangler,/^\d+\.\d+\.\d+$/);
 const config=await readFile(new URL('wrangler.jsonc',root),'utf8');for(const value of ['"name": "estimator-app"','"workers_dev": true','"keep_vars": true','"ESTIMATOR_CLIENT_ID": "d6db612b-6116-4acc-9c5d-9ed49710236e"','"ESTIMATOR_SYNC_ENABLED": "true"','"ESTIMATOR_SYNC_OPERATORS": "[\\"*\\"]"','"FIRESTORE_DATABASE_ID": "ospestimate"'])assert.ok(config.includes(value));assert.doesNotMatch(config,/ESTIMATOR_(READER|SYNC_SIGNER)_SERVICE_ACCOUNT_JSON"?\s*:/);
 assert.match((await readFile(new URL('legacy/index.html.sha256',root),'utf8')).trim(),/^[a-f0-9]{64}  index\.html$/);
});
