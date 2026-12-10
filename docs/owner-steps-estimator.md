# ขั้นตอนเปิด Estimator ผ่าน Central

ทำตามลำดับและหยุดเมื่อข้อใดไม่ผ่าน ระหว่าง pilot ห้ามแก้/ปิดหน้า Estimator เดิม ห้ามวาง service-account JSON, token, OAuth code, cookie, e-mail หรือข้อมูลจริงใน chat, Git, SQL history, Build variables หรือ log

## 1. Phase 0 — ส่งหลักฐานให้ตรวจแบบ read-only

1. Export Firestore Rules ของ database `ospestimate` และ source revision ที่ deploy จริงของ `syncOspPrices` เก็บใน private folder นอก repository
2. อย่าแก้ Rules หรือ Function ตอนนี้ ให้ตรวจ auth header/identity, request/response, writes, timeout, retry, idempotency และ rate limit ก่อน
3. รุ่นที่เตรียมไว้จะอ่านราคาได้ แต่ sync จะคืน `SYNC_PHASE_0_REQUIRED` เสมอจนกว่าข้อนี้ผ่าน

## 2. สร้าง service account อ่านอย่างเดียว

1. ใน Google Cloud project `engineering-design-workload` สร้าง service account ชื่อ `estimator-reader`
2. Grant เฉพาะ role **Cloud Datastore Viewer** (`roles/datastore.viewer`) ไม่ให้ Editor, Owner หรือสิทธิ์เขียน
3. สร้าง JSON key หนึ่งชุด เก็บใน secret manager ส่วนตัว กำหนดผู้ถือ key/วัน rotate และดาวน์โหลดครั้งเดียว
4. ห้ามเปิดไฟล์ใน editor ที่ sync cloud, ห้าม copy ลง repository และห้ามส่งทาง chat/e-mail; ถ้าสงสัยว่ารั่วให้ revoke แล้วสร้างใหม่

## 3. สร้าง OAuth app ใน Central

1. สร้าง app ชื่อ `Estimator`
2. Redirect URI ต้องตรงทั้งหมด: `https://estimator-app.vpunpum.workers.dev/callback`
3. เลือก Public client และ Authorization Code + PKCE S256; ไม่มี client secret
4. คัดลอก client id ไว้แทน `REPLACE_WITH_ESTIMATOR_OAUTH_CLIENT_ID` ในข้อถัดไป

## 4. เพิ่มและ activate `estimator` ใน catalog

แทน placeholder ทั้งสองจุดด้วย client id เดียวกัน แล้วรัน SQL นี้ครั้งเดียว:

```sql
begin;
insert into central.system_catalog (system_id, status, oauth_client_id)
values ('estimator', 'ACTIVE', 'REPLACE_WITH_ESTIMATOR_OAUTH_CLIENT_ID')
on conflict (system_id) do update
set status = 'ACTIVE', oauth_client_id = excluded.oauth_client_id;

do $$
begin
  if not exists (
    select 1 from central.system_catalog
    where system_id = 'estimator' and status = 'ACTIVE'
      and oauth_client_id = 'REPLACE_WITH_ESTIMATOR_OAUTH_CLIENT_ID'
  ) then raise exception 'Estimator activation failed'; end if;
end $$;
commit;
```

อย่า insert entitlement ด้วย SQL ให้ grant ผ่าน Central dashboard ในข้อ 8

## 5. ขยาย allowlist ของ Central consent

ตั้ง Runtime variable `SESSION_HOST_EXTRA_APPS` ของ Central Worker เป็น JSON บรรทัดเดียวด้านล่าง โดยแทน placeholder ด้วย client id เดียวกับข้อ 3/4 ค่านี้รวม Circuit เดิมไว้แล้ว ห้ามเขียนทับให้เหลือ Estimator อย่างเดียว:

```json
[{"system":"circuit","clientId":"d70e589c-eb57-4868-b74d-fb0927d323a1","redirectUri":"https://circuit-app.vpunpum.workers.dev/callback"},{"system":"estimator","clientId":"REPLACE_WITH_ESTIMATOR_OAUTH_CLIENT_ID","redirectUri":"https://estimator-app.vpunpum.workers.dev/callback"}]
```

Deploy Central Worker ตาม change control แล้วทดสอบว่า Workload และ Circuit เดิมยังเปิดได้ก่อนทำต่อ

## 6. Push ต้นไม้ไป GitHub

```bash
cd ~/Documents/estimator-work/estimator
npm ci
npm run build
npm test
npm run deploy:dry-run
```

เมื่อทุกคำสั่งผ่าน ให้เจ้าของสร้าง/ใช้ repository `https://github.com/vpunpum-sudo/Estimator.git`, stage เฉพาะไฟล์ใน `./estimator/`, ตรวจว่าไม่มี `node_modules/`, `public/`, `.env*`, `.dev.vars`, `*.log`, JSON key หรือข้อมูลจริง แล้วจึง commit/push เอง งาน Task 2 นี้ไม่ได้ commit หรือ push

## 7. สร้าง Cloudflare Worker จาก repository

1. Workers & Pages → Create → Import repository `vpunpum-sudo/Estimator`
2. Worker name `estimator-app`; Build command `npm ci && npm run build`; Deploy command `npx wrangler deploy`
3. ตรวจ `ESTIMATOR_CLIENT_ID` เป็น client id จริง และค่าจาก `wrangler.jsonc` ตรงกับ production; ห้าม deploy ถ้ายังมี placeholder
4. Settings → Variables and Secrets → **Runtime** → เพิ่ม Secret `ESTIMATOR_READER_SERVICE_ACCOUNT_JSON` แล้ว paste JSON key ทั้งก้อน ห้ามใส่ใน Build variables
5. คง `ESTIMATOR_SYNC_ENABLED=false` และ `ESTIMATOR_SYNC_OPERATORS=[]` ระหว่าง read-only pilot
6. ตรวจ Durable Object binding `SESSIONS`, migration `v1`, `workers_dev=true` และ `keep_vars=true`

### เชื่อม Cloudflare กับ GitHub (Workers Builds)

1. เปิด Workers & Pages → `estimator-app` → Settings → Builds → Connect แล้วเลือก GitHub
2. ติดตั้ง Cloudflare Workers & Pages GitHub App และให้สิทธิ์เฉพาะ repository `vpunpum-sudo/Estimator`
3. เลือก production branch `main` ปล่อย Root directory ว่าง และใช้ Build/Deploy command ตามข้อ 2 ด้านบน
4. หลังเชื่อมแล้ว push/merge เข้า `main` จะ deploy อัตโนมัติ ส่วน Pull Request และ branch อื่นจะได้ preview build พร้อมสถานะในหน้า PR
5. ตรวจว่า secret `ESTIMATOR_READER_SERVICE_ACCOUNT_JSON` ตั้งเป็น Runtime Secret แล้ว ก่อน merge ครั้งแรก

## 8. Grant entitlement และเปิด read-only pilot

1. ใน Central ให้ grant entitlement `estimator` เฉพาะผู้ pilot ที่ผ่านอนุมัติ
2. ผู้มี entitlement ดูราคา/stock, คำนวณ, print และ export CSV ได้; ผู้ไม่มี entitlement ต้องถูกปฏิเสธ
3. อย่าใส่ user id ใน `ESTIMATOR_SYNC_OPERATORS` และอย่าเปิด sync จน Phase 0 ผ่าน

## 9. Acceptance checklist

- [ ] `npm ci`, build, test 9/9 และ Wrangler dry-run ผ่าน
- [ ] ไม่มี secret หรือข้อมูลจริงใน GitHub/Build/log และ built page ไม่มี embedded web API key หรือ Google/Firebase endpoint เดิม
- [ ] เปิดจาก Central ด้วย `?from=central` แล้วบังคับ fresh sign-in; callback, refresh page และ logout ทำงาน
- [ ] signed-out, account disabled/pending/revoked หรือไม่มี `estimator` entitlement เข้า `/api/prices` ไม่ได้
- [ ] viewer เห็น tabs, ราคา, stock, สูตรเดิม, print และ CSV; golden samples เท่ากับเครื่องมือเดิม
- [ ] `/api/sync` คืน not enabled/Phase 0 required และไม่เรียก Function
- [ ] log ไม่มี e-mail, cookie, OAuth code/token, document, private key หรือ raw upstream error
- [ ] Estimator หน้าเดิมยังทำงานเหมือนเดิมตลอด pilot

## 10. หลัง pilot และ rollback

หลัง pilot ผ่านและ Phase 0 ยืนยันครบ จึงวาง change เพื่อปิด anonymous path เดิมโดยไม่ย้าย data หากต้อง rollback ให้ตั้ง `central.system_catalog.estimator` เป็น `DISABLED`, rollback/ปิด Worker deployment และ revoke service-account key ถ้าสงสัยว่ารั่ว หน้าเดิมต้องคงอยู่จนเจ้าของสั่งเปลี่ยน

## สิ่งที่ยังไม่พิสูจน์

- ยังไม่ deploy/เรียก Central, Supabase, Cloudflare, Google OAuth, Firestore หรือ Cloud Function จริง
- ยังไม่ยืนยัน IAM/key wiring, Workers Builds, Durable Object persistence และ production latency/quota
- ยังไม่เห็น Rules จริงของ `ospestimate` หรือ source ที่ deploy จริงของ `syncOspPrices`; จึงยังไม่รู้ anonymous access และ write contract
- ยังไม่ยืนยัน production field shape, จำนวนเอกสารเกิน limit 3,000 หรือความปลอดภัยของ shared cache; รุ่นนี้ใช้ private browser cache 30 วินาทีเท่านั้น
- jsdom/fake fetch พิสูจน์สูตรตัวอย่างและ CSV ไม่ได้แทน acceptance comparison กับข้อมูลจริงทุกสูตร/ทุก tab
- การแก้ Central `system_catalog`, `SESSION_HOST_EXTRA_APPS` และ system link สำหรับ `estimator` เป็นขั้นตอนของเจ้าของ/ทีม Central และยังไม่ได้ทำ
