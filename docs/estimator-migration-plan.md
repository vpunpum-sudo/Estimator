# แผนนำ Fiber Optic Cost Estimator เข้า Central

วันที่ตรวจ: 17 พฤศจิกายน 2026  
ขอบเขต: discovery จาก `Fiber_Optic_Cost_Estimator.original.html` และออกแบบเท่านั้น ยังไม่มี production code และไม่ได้เข้าถึงระบบ hosted ใด ๆ

## บทสรุป

Estimator เป็นเว็บหน้าเดียวที่รวม HTML, CSS และ JavaScript ไว้ในไฟล์เดียว ไม่มี dependency หรือ CDN ภายนอก ตัวคำนวณทำงานใน browser ส่วนข้อมูลราคาและ stock อ่านจาก Firestore collection เดียวคือ `material_prices` ในฐานข้อมูลชื่อ `ospestimate` และมีปุ่มเรียก Cloud Function เพื่อซิงก์ Power BI ไป Firebase

แนวทางที่แนะนำคือ **A: ใช้ Cloudflare Worker/session host เป็นประตู Central และเป็น backend บาง ๆ** เพราะระบบนี้อ่าน collection เดียวและมีคำสั่ง server-side เพียงหนึ่งคำสั่ง จึงใช้ส่วนประกอบน้อยกว่าการนำ Firebase Auth custom token, token refresh และ Firestore Rules ชุดใหม่มาวางใน browser แบบ Circuit หน้าเดิมและสูตรคำนวณอยู่ฝั่ง browser ต่อได้ แต่ browser จะไม่เห็น embedded web API key, anonymous Firebase token หรือ endpoint Firebase โดยตรง

Central รองรับหลายระบบแล้ว การเพิ่ม Estimator ใช้ `central.system_catalog` แถว `estimator`, OAuth client/callback และ entitlement `estimator`; เจ้าของเป็นผู้ activate และให้ entitlement ภายหลัง

## ผล Task 2 — แบบที่จะนำไป pilot (17 พฤศจิกายน 2026)

เจ้าของอนุมัติตัวเลือก A และสร้างต้นไม้ deployable local ที่ `./estimator/` แล้ว โดยยังไม่มีการ deploy หรือเรียก hosted service ใด ๆ:

1. Worker `estimator-app` ทำ Central OAuth Authorization Code + PKCE, เก็บ session ใน Durable Object และตรวจ lease ว่า `system_id` เป็น `estimator`, entitlement ยัง active, account active, e-mail confirmed และ subject ตรงกันก่อน `GET /api/prices`, `POST /api/sync` และ status
2. `GET /api/prices` ใช้ Runtime secret `ESTIMATOR_READER_SERVICE_ACCOUNT_JSON` แลก Google OAuth token ฝั่ง server แล้วอ่าน `ospestimate/material_prices` แบบเรียง document name และแบ่งหน้าครั้งละ 300 รายการ สูงสุด 3,000 รายการ คืนเฉพาะ `material`, `description`, `qty`, `totalAmount`, `price`, `locations`, `sapDataUpdatedAt`; upstream error ถูกแปลงเป็นรหัสทั่วไป
3. `POST /api/sync` ตรวจ exact origin, CSRF, Central entitlement, `ESTIMATOR_SYNC_ENABLED` และ user id ใน JSON array `ESTIMATOR_SYNC_OPERATORS` แต่ยังไม่มี code เรียก Cloud Function: ต่อให้เปิด flag/allowlist ก็คืน `SYNC_PHASE_0_REQUIRED` จนกว่าจะยืนยัน Phase 0
4. build ตรวจ SHA-256 ของ legacy และ patch 6 จุดแบบนับจำนวน/ต้องตรงจุดละหนึ่งครั้ง: bridge, Firebase client config, anonymous auth, sync endpoint, price endpoint และ authenticated bootstrap จากนั้นสแกนไม่ให้ marker ของ Identity Toolkit, Secure Token, Firestore, Cloud Functions หรือ anonymous-auth localStorage เหลือใน built page
5. หน้าเดิมยังเก็บทุก tab, สูตร PEA/MEA, fallback prices, local quantity/provider settings, print และ CSV; title ยังเป็น `Fiber Optic Cost Estimator` และไม่แสดง local login
6. test local ใช้ fake fetch และ RSA key ชั่วคราวเท่านั้น ผ่าน 9/9: session/entitlement, CSRF/sync gates, Firestore pagination/normalization, generic errors, callback shell, immutable legacy, ไม่มี direct Google request, golden calculation `2 × 100 + 2 × 15 = 230` และ CSV export

### Cache ที่ตัดสินใจใช้

รุ่น pilot ส่ง `Cache-Control: private, max-age=30` ให้ browser ของ session เดียวเก็บ price response สั้น ๆ; ยังไม่ใช้ shared cross-user cache เพราะยังไม่มีหลักฐาน Phase 0 ว่าราคา/stock ทุก field เป็นข้อมูลที่แชร์กับผู้มี entitlement ทุกคนได้อย่างปลอดภัย

### สิ่งที่ Phase 0 ต้องพิสูจน์ก่อนเพิ่ม upstream sync code

- source revision จริงของ `syncOspPrices`, วิธีตรวจ token/identity, accepted header และ service identity
- request method/body, response schema (`count`), timeout, retry/idempotency, concurrency/rate limit และขอบเขต collection/field ที่เขียน
- Firestore Rules จริงของ database `ospestimate`, anonymous access ปัจจุบัน และแผนปิด path เดิมหลัง pilot ผ่าน
- เมื่อพิสูจน์แล้วให้เพิ่ม adapter เฉพาะทางและ fake contract tests; ห้ามส่ง anonymous token, embedded API key หรือ raw upstream error

### สถานะการพิสูจน์

พิสูจน์แล้วเฉพาะ source/build/test local synthetic ไม่ได้พิสูจน์ Central OAuth จริง, lease/RPC จริง, IAM ของ service account, Firestore REST จริง, Durable Object/Workers runtime จริง, Workers Builds, production data shape/จำนวนเอกสาร, Rules หรือ Cloud Function และยังไม่ได้ปิด anonymous path เดิม

## หลักฐานและข้อจำกัดของการตรวจ

- อ่านไฟล์ต้นฉบับครบ 704 บรรทัด รวม minified Vite bundle ขนาดใหญ่ในบรรทัด 528 โดยไม่แก้ไฟล์
- ตรวจโค้ด local เท่านั้น ไม่เรียก endpoint ของ Estimator, Firebase, Cloud Function, Central, Cloudflare หรือ Supabase
- ไม่อ่านหรือบันทึกค่าความลับ คีย์ในไฟล์นี้เรียกว่า “embedded web API key” เท่านั้น
- เทียบแนวทาง Central/Circuit จากเอกสารและ source local แบบอ่านอย่างเดียว
- ข้อสรุปเกี่ยวกับสิ่งที่ browser “พยายามเรียกได้” มาจาก client code ส่วนสิ่งที่ backend “อนุญาตจริง” ยังขึ้นกับ rules และ Cloud Function ที่ยังมองไม่เห็น

## Inventory ของแอป

### โครงสร้างทั่วไป

- เว็บหน้าเดียวชื่อ **Fiber Optic Cost Estimator** ภาษาไทย/อังกฤษ ไม่มี router
- มี summary ด้านบน 4 ค่า: ค่าวัสดุ, ค่าติดตั้ง, ค่าพาดสายปีแรก และรวมทั้งหมดก่อน VAT
- มีปุ่มซิงก์ราคาจาก Power BI, พิมพ์/บันทึก PDF ผ่าน `window.print()`, ค้นหา, ล้างจำนวน และส่งออก CSV
- responsive และมี print stylesheet; เมื่อพิมพ์จะแสดงเฉพาะ OSP Estimate
- ไม่มี `<script src>`, stylesheet, font, image หรือ CDN ภายนอก ทุกอย่างฝังในไฟล์เดียว
- network host ที่พบในโค้ดมีเพียง Google Identity Toolkit, Secure Token, Firestore REST และ Cloud Function เดิม

### แท็บ 1: OSP Estimate

- มี 121 แถวใน source data: 9 แถวหัวหมวดและ 112 รายการคำนวณ
- 9 หมวดคือ OFC 216C, 144C, 60C, 24C, 12C, 2C, Duct/Conduit & Building, Remove/Other และ Survey
- แต่ละรายการมี item, description, unit, quantity, material part, material multiplier, material unit price, service code, service unit price, remark และสถานะหัวหมวด
- ค้นหาจาก description, material part, service code และชื่อหมวด; เลือกแสดงเฉพาะรายการที่ quantity มากกว่า 0 ได้
- ราคาวัสดุเริ่มจากราคา fallback ที่ฝังในไฟล์ แล้วแทนด้วยราคาจาก Firebase เมื่อจับคู่ material สำเร็จ
- มี mapping ชื่อ material legacy ไป material Firebase 11 ค่า และมี multiplier พิเศษอย่างน้อย 2 รายการ: ODF ของ 216C คูณ 3 และของ 144C คูณ 2
- quantity ทุกแถวและผลรวมคำนวณใน browser ไม่มีการบันทึก estimate ไป server

### สูตรค่าวัสดุและค่าติดตั้ง

สำหรับแถวทั่วไป:

- `material amount = quantity × material unit price`
- `service amount = quantity × service unit price`
- ถ้า remark เป็น “เฉพาะค่าแรง” ให้ material amount เป็น 0
- ถ้า remark เป็น “เฉพาะค่าอุปกรณ์” ให้ service amount เป็น 0
- `row total first year = material amount + service amount + permission year 1`
- summary รวม material, service, permission year 1 และ grand total จากทุกแถว; ไม่รวม permission year 2 และไม่รวม VAT

กรณีพิเศษรายการ 6.1/6.2:

- 6.1 รับ “ระยะติดตั้งรวม” และคิดวัสดุสูงสุด 600 เมตร
- service ของ 6.1 คิดหนึ่งหน่วยเมื่อระยะมากกว่า 0 ไม่ได้คูณตามเมตร
- quantity ของ 6.2 คำนวณอัตโนมัติเป็น `max(ระยะ 6.1 - 600, 0)`

### แท็บ 2: Stock

- ใช้ข้อมูล collection เดียวกับราคา แบ่งรายการอัตโนมัติเป็น Enclosure, Cable, ODF และ Accessory จาก material code/description
- แสดงจำนวนรายการ, stock quantity รวม, unit price และ total amount รวม พร้อมเวลารอบ SAP Data Update
- ค้นหา material code หรือ description ได้
- คลิกรายการเพื่อดู stock ตาม Plant และ Storage Location; ค้นหาและกรองสองมิตินี้ได้
- รองรับ location แบบ array/map และ field legacy รูป `H` ตามด้วยตัวเลขสามหลัก; ตัด location ที่ quantity เป็น 0 และรวม location ซ้ำด้วย key `plant|storageLocation`

### แท็บ 3: ค่าพาดสายสื่อสาร

- ผู้ใช้เลือก PEA, MEA หรือไม่คิด เป็นรายแถวที่เข้าเงื่อนไขสาย aerial หน่วยเมตร
- ไม่เสนอค่าพาดสายให้ Duct/Conduit/Building, แถว 6.2 หรือรายการที่หา fiber type/diameter ไม่ได้
- ตาราง diameter ฝังในไฟล์ รองรับ ADSS 12–144C, Drop OFC 2C และ ARSS 12–216C
- `จำนวนช่วง = ceil(ระยะทาง ÷ ระยะต่อช่วง)`
- ค่าเริ่มต้น PEA: ระยะต่อช่วง 30 เมตร, cable rate 900, install rate 40, annual rate 55
- PEA ปีแรก = `(ระยะทาง ÷ 1,000 × diameter × cable rate) + (จำนวนช่วง × install rate) + (จำนวนช่วง × annual rate)`
- PEA ปีถัดไป = `จำนวนช่วง × annual rate`
- ค่าเริ่มต้น MEA: ระยะต่อช่วง 25 เมตร, fixed rate 46, diameter rate 4.5
- MEA ปีแรก = `(จำนวนช่วง × fixed rate) + (จำนวนช่วง × diameter × diameter rate)`
- MEA ปีถัดไป = `จำนวนช่วง × diameter × diameter rate`
- ผู้ใช้แก้อัตราทั้งหมดได้ และค่าที่แก้มีผลกับ estimate ทันที แต่บันทึกเฉพาะอุปกรณ์นั้น

### แท็บ 4: การจับคู่ราคา Firebase

- สรุปจำนวน material part ที่ไม่ซ้ำ, จำนวนที่จับคู่ Firebase ได้ และจำนวนที่ยังใช้ราคา fallback
- แสดง material part เดิม, material ที่ map, description, ราคาเดิม, ราคา Firebase และสถานะ
- ถ้าไม่พบ material ที่ตรงกัน แอปใช้ราคาเดิมที่ฝังในไฟล์ ไม่ทำให้การคำนวณหยุด

### Firestore data contract ที่ client ใช้

ตำแหน่งที่อ่าน:

- project: `engineering-design-workload`
- database id: `ospestimate` ซึ่งไม่ใช่ default database
- collection: `material_prices`
- REST method: `POST .../documents:runQuery`
- request body: structured query ที่เลือก collection `material_prices` ทั้งหมด ไม่มี filter, order หรือ limit

Field ที่ client ยอมรับ (Firestore value ถูกแปลงจาก null/string/integer/double/boolean/timestamp/array/map):

| ความหมาย | ชื่อ field ที่ยอมรับ | ชนิดที่นำไปใช้ |
|---|---|---|
| Material code | `materialCode`, `material`, `Material`; fallback เป็น document ID | string |
| Description | `description`, `Description` | string |
| Stock quantity | `qty`, `quantity`, `Qty` | number |
| Total amount | `totalAmount`, `amount`, `Total Amount` | number |
| Unit price | `unitPrice`, `price`, `Unit Price` | number และต้อง finite จึงรับแถว |
| SAP update time | `sapDataUpdatedAt`, `lastupdated`, `Lastupdated` | string; UI พยายาม parse เป็น date |
| Location list | `locations`, `stockLocations`, `locationBreakdown` | array/map |
| Plant ใน location | `plant`, `Plant`, `plantCode`, `Plant Code`, `plant_code` | string |
| Storage location | `storageLocation`, `StorageLocation`, `Storage Location`, `storage`, `Storage`, `sloc`, `SLoc`, `location` | string |
| Quantity ใน location | `qty`, `Qty`, `quantity`, `Quantity`, `stockQty`, `Stock Qty`, `unrestrictedStock`, `Unrestricted Stock` | number |
| Legacy location | field ชื่อ `H` + ตัวเลข 3 หลัก | number; field name ใช้เป็น Plant |

### Cloud Function sync

- endpoint: Cloud Function เดิมชื่อ `syncOspPrices`
- method: `POST`
- CORS mode, ไม่ส่ง browser credentials, `Content-Type: application/json`, `cache: no-store`
- header เฉพาะแอป: `X-Firebase-Token: <anonymous ID token>`
- payload เป็น JSON object ว่าง `{}`
- response ที่ client ใช้คือ JSON `count` เพื่อแสดงจำนวน material แล้วอ่าน Firestore ใหม่
- จากชื่อปุ่ม/ข้อความและ flow เห็นว่า function ดึง Mat Unit Price จาก Power BI แล้วบันทึก Firebase แต่ **ยังไม่เห็น source จึงไม่ทราบ** query, credential, validation, collections/fields ที่เขียน, atomicity, rate limit หรือ authorization จริง

### localStorage และ output

แอปใช้ localStorage 4 key:

1. `fiber-estimator-anonymous-auth-v1`: anonymous ID token, refresh token และ expiry
2. `fiber-estimator-permission-settings-v1`: อัตราและสูตร PEA/MEA ที่ผู้ใช้แก้
3. `fiber-estimator-permission-providers-v1`: ค่า PEA/MEA/ไม่คิดของแต่ละแถว
4. `fiber-estimator-qty`: quantity ของทุกแถว

Output:

- CSV แบบ UTF-8 BOM ชื่อ `OSP_Estimate_YYYY-MM-DD.csv` เฉพาะรายการ quantity มากกว่า 0 มี 16 คอลัมน์ รวม provider, fiber type, permission สองปี, material, service และ total ปีแรก
- พิมพ์หรือ Save as PDF ผ่าน browser print
- ไม่มีการ upload CSV/PDF และไม่มีการบันทึก estimate ไป Firestore

### สิ่งที่เขียนหรือเปลี่ยน state

- browser เขียนเฉพาะ localStorage, สร้างไฟล์ CSV ชั่วคราว และเปิด print dialog
- Firestore query จากหน้าเว็บเป็น read-only
- ปุ่ม sync อาจทำให้ Cloud Function เขียน `material_prices` หรือข้อมูลอื่น แต่ยืนยันขอบเขตไม่ได้จนกว่าจะเห็น source
- ไม่มี code สำหรับแก้ราคา, stock หรือ permission ที่ server โดยตรง

## Security analysis ของแบบปัจจุบัน

### สิ่งที่พิสูจน์ได้จาก client

- ผู้ที่ได้ไฟล์/URL สามารถเห็น endpoint, project/database/collection และ embedded web API key แล้วพยายามสมัคร anonymous Firebase user ได้ทันที; Firebase web API key ไม่ควรถูกใช้เป็น authorization boundary
- anonymous ID/refresh token ถูกเก็บใน localStorage จึงเข้าถึงได้โดย JavaScript ใด ๆ ที่รันใน origin เดียวกัน และคงอยู่ข้ามการเปิดหน้าใหม่
- browser ส่ง anonymous bearer token เพื่ออ่าน collection ทั้ง collection และส่ง anonymous token เดียวกันไปขอ sync
- UI ไม่มี Central login, entitlement หรือ server-enforced role; “permission” ที่มีอยู่เป็นเพียงการเลือกผู้ให้บริการ/อัตราค่าพาดสาย local ไม่ใช่ access control
- หาก Firebase Anonymous Authentication, rules และ function ยอมรับ flow นี้ ผู้เยี่ยมชมทั่วไปก็อ่านราคา/stock และ trigger sync ได้โดยไม่ต้องเป็นพนักงาน Central
- ปุ่มซ่อนหรือ localStorage ไม่สามารถป้องกันการเรียก endpoint โดยตรงได้
- estimate quantity และอัตราค่าพาดสายอยู่ในเครื่อง จึงแชร์ข้ามผู้ใช้ของ browser profile เดียวกันได้ และอาจค้างในอุปกรณ์ส่วนกลาง

### สิ่งที่ยังสรุปไม่ได้

- ไม่เห็น Firestore Rules ของ database `ospestimate`; rules ที่ publish ให้ default database ไม่ได้พิสูจน์ว่าใช้กับฐานนี้
- ไม่รู้ว่า rules อนุญาต authenticated anonymous, ผู้ใช้ประเภทอื่น หรือ public read/write จริงหรือไม่
- ไม่เห็น Cloud Function source; ไม่รู้ว่าตรวจ token อย่างไร, ตรวจ anonymous/claim/role หรือไม่, มี App Check/rate limit หรือไม่ และเขียนอะไรบ้าง
- ไม่ได้ทดสอบ production endpoint จึงไม่อ้างว่า anonymous call สำเร็จจริง ณ วันที่ตรวจ

### เมื่อบังคับเข้าผ่าน Central

- Central entitlement `estimator` จะเป็นเงื่อนไขเข้าใช้งาน: signed-out, user ที่ inactive/pending/revoked หรือไม่มี entitlement ต้องถูกปฏิเสธแบบ fail closed
- การป้องกันจะมีผลจริงต่อข้อมูลก็ต่อเมื่อ browser ไม่สามารถข้าม Worker ไปอ่าน Firebase หรือเรียก function เดิมได้ ดังนั้นต้องปิด anonymous path/rules เดิมหลัง pilot ผ่าน ไม่ใช่เพียงซ่อน URL
- session ควรอยู่ใน cookie `HttpOnly; Secure; SameSite` ของ host; browser ไม่ควรเก็บ Central token, Firebase token หรือ service-account credential ใน localStorage
- Worker ต้องตรวจ entitlement/สิทธิ์ใหม่ทุกคำขอสำคัญ โดยเฉพาะ sync และต้องมี CSRF/origin check, rate limit และ audit metadata ที่ไม่เก็บ token/payload ลับ

## ตัวเลือกสถาปัตยกรรม

### A — Central session host + server-side Firebase endpoints (แนะนำ)

Flow:

1. Worker/session host serve หน้า Estimator และทำ Central OAuth Authorization Code + PKCE
2. Worker ตรวจ Central session และ entitlement `estimator` ก่อนส่งหน้า/asset และก่อนทุก API request
3. `GET /api/prices` อ่าน `material_prices` ด้วย service account เฉพาะที่มีสิทธิ์อ่านฐาน `ospestimate` เท่านั้น แล้วคืนเฉพาะ field ที่ UI ต้องใช้
4. `POST /api/sync` ตรวจสิทธิ์ `estimator_sync_prices`, exact origin/CSRF และ rate limit ก่อน invoke sync ด้วย service identity ที่กำหนดไว้ ไม่ส่ง anonymous Firebase token จาก browser
5. browser คงสูตร, table, search, mapping, CSV และ print เดิม แต่เปลี่ยน network codeให้เรียก same-origin `/api/*`
6. หลัง pilot ให้ปิด anonymous read/invoke path ที่เดิม หากไม่มี consumer อื่นที่ได้รับอนุมัติ

ข้อดี:

- เหมาะกับข้อมูลเพียง collection เดียวและคำสั่ง sync หนึ่งคำสั่ง
- browser ไม่ต้องมี embedded web API key, Firebase Auth, refresh token หรือ Firestore REST contract
- บังคับ entitlement, sync permission, field allowlist, rate limit และ audit ที่จุดเดียว
- แยก read กับ sync ได้จริง และเปลี่ยนหน้าเดิมน้อย
- ไม่ต้องแก้ Firestore Rules เพื่อรองรับ Central custom claims ใน browser; rules/IAM สามารถปิด direct client access

ข้อเสีย/สิ่งที่เพิ่ม:

- Worker เป็น data proxy จึงรับ traffic และต้องดูแล cache/timeout/error handling
- ต้องมี service-account credential เป็น Worker secret และมี rotation/revocation procedure
- ต้องตรวจ Cloud Function code/contract และปรับ function authentication ให้ service-to-service ก่อนปิด anonymous path
- ถ้าอนาคตข้อมูลโตหรือ realtime มาก การ proxy ทั้งหมดอาจต้องออกแบบ pagination/cache เพิ่ม

ข้อกำหนด least privilege:

- identity อ่านราคาให้เฉพาะ read access ต่อ `ospestimate/material_prices`; ห้าม write
- identity invoke sync ให้เฉพาะ function ที่กำหนด หรือแยก identity สำหรับ invoke หาก IAM ทำให้ขอบเขตชัดกว่า
- Worker response ใช้ schema allowlist ไม่ส่ง field อื่นจาก document

### B — แบบ Circuit: Central-minted Firebase custom token + Rules บน `ospestimate`

Flow:

1. ยังต้องมี Worker/session host สำหรับ Central OAuth และ endpoint mint token
2. Worker ตรวจ entitlement แล้วเซ็น Firebase custom token; browser แลก tokenด้วย `signInWithCustomToken`
3. Firestore Rules ของ database `ospestimate` ตรวจ `central`, `central_sub`, `central_exp` และ estimator permissions
4. browser อ่าน `material_prices` จาก Firestore โดยตรง; sync function ตรวจ custom claims/permission เดียวกัน
5. browser remint ก่อน `central_exp`; logout/expiry ต้อง Firebase sign-out และล้าง cache/token

ข้อดี:

- browser อ่าน Firebase โดยตรง Worker ไม่ proxy ข้อมูล
- เหมาะกว่าเมื่อมีหลาย collection, realtime listener หรือ traffic สูง
- ใช้ pattern ทางเทคนิคเดียวกับ Circuit ทำให้แนวคิด identity สอดคล้องกัน

ข้อเสีย:

- สำหรับ collection เดียวมี moving parts มากกว่า: mint/exchange/refresh, service-account signing key, client auth state, custom claims, Rules merge/test และ function claim validation
- ต้องได้ rules จริงของ `ospestimate` และ regression-test ทุก legacy path ก่อน publish
- revocation ต้องมี claim expiry สั้น เช่น 15 นาที เพราะ Firebase refresh token อาจยืด session ได้
- ผู้มี read permission สามารถนำข้อมูลที่อ่านได้ออกเอง ดังนั้น “export” แยกจาก “view” ไม่ใช่ security boundary ที่ Rules บังคับได้
- browser ยังรู้ Firebase project/database endpoint แม้ไม่ใช้ anonymous auth

### เปรียบเทียบและคำแนะนำ

| ประเด็น | A: Worker proxy | B: Custom token + Rules |
|---|---|---|
| งานหน้าเดิม | เปลี่ยน fetch 2 จุดหลัก | เปลี่ยน auth + fetch + refresh/logout |
| ส่วนประกอบ auth | Central session เท่านั้นใน browser | Central session + Firebase session |
| Firestore Rules ใหม่ | ไม่จำเป็นสำหรับ Central direct client | จำเป็นและต้องทดสอบกับ rules จริง |
| แยก sync permission | ชัดที่ Worker | ต้องตรวจทั้ง Function และ claims |
| export เป็น boundary | ทำ endpoint export แยกได้ถ้าจำเป็น | แยกไม่ได้เมื่อ client อ่านข้อมูลเดียวกันได้ |
| เหมาะกับ collection เดียว | สูง | ต่ำกว่า |
| scalability/realtime | ต้อง proxy/cache | Firebase direct เหมาะกว่า |

**คำแนะนำ: เลือก A สำหรับ Phase 1** เพราะหน้าปัจจุบันอ่าน collection เดียวแบบ full query ไม่มี realtime และมี server action เดียว การมี Worker host เป็นสิ่งที่ต้องใช้กับ Central อยู่แล้ว จึงเพิ่มเพียง API บาง ๆ โดยตัด Firebase Auth ฝั่ง browser ออกทั้งหมด ใช้ B เฉพาะหากยืนยันภายหลังว่าจะเพิ่มหลาย collection/realtime จน proxy กลายเป็นภาระจริง

## Permission model ที่เสนอ

### ระดับเข้าใช้งาน

- Central entitlement: `estimator` — อนุญาตเข้า host เท่านั้น เจ้าของ activate catalog/OAuth client และให้หรือถอน entitlement

### สิทธิ์ละเอียดขั้นต่ำ

1. `estimator_view_prices` — อ่านรายการราคาและ mapping ที่ API allowlist ส่งกลับ
2. `estimator_view_stock` — อ่าน qty, total amount และ location/Plant/Storage Location
3. `estimator_sync_prices` — เรียก Power BI sync; เป็นสิทธิ์พิเศษ ไม่ให้ผู้ใช้ทั่วไป
4. `estimator_export` — แสดงปุ่ม CSV/print และบันทึก audit event หากต้องการ

ข้อเสนอที่ง่ายและปลอดภัยใน Phase 1:

- role `viewer`: view prices + view stock + export
- role `sync_operator`: สิทธิ์ viewer ทั้งหมด + sync
- Central entitlement เป็น authority สำหรับ entry; fine rights เก็บเป็น app policy ฝั่ง Worker ที่ผูกกับ stable Central subject และ default deny โดย sync ใช้ explicit allowlist
- หาก Central เพิ่ม permission/role ต่อระบบอย่างเป็นทางการภายหลัง ให้ย้าย policy ไป Central โดยคงชื่อสิทธิ์และ Worker enforcement เดิม
- `estimator_export` เป็น UX/audit control ไม่ใช่การกันข้อมูลอย่างแท้จริง เพราะผู้ที่ view ข้อมูลเดียวกันย่อมคัดลอกได้ หากต้องการ export ที่มีข้อมูลมากกว่าหน้าจอ ต้องทำ server endpoint แยกและตรวจสิทธิ์จริง
- การแก้สูตร PEA/MEA เป็น local preference ไม่จำเป็นต้องมี server permission เว้นแต่จะเพิ่ม “อัตรากลางองค์กร” ในอนาคต

## แผนดำเนินงานหลังเจ้าของอนุมัติ

### Phase 0 — เก็บหลักฐานที่ยังขาด

- เจ้าของจัดให้ตรวจ source/config ของ `syncOspPrices` แบบไม่เปิดเผย credential
- เจ้าของ export/แสดง Rules ที่ใช้งานจริงของ database `ospestimate` เพื่อระบุ anonymous path และ consumer อื่น
- ยืนยัน field contract, จำนวนเอกสารสูงสุด, ขนาด response, timeout และผู้ใช้/ระบบอื่นที่เรียก function

### Phase 1 — Local implementation และ tests

- สร้าง repository/host ของ Estimator แยกตามขอบเขตที่เจ้าของอนุมัติ
- แยกหน้าเดิมออกโดยรักษา UI/formula พร้อม test สูตรและ CSV จาก fixture สังเคราะห์
- สร้าง Central OAuth/session flow ตาม pattern Workload: PKCE, exact callback, state/nonce, HttpOnly cookie, CSRF, fail closed และ logout
- ทำ `/api/prices` พร้อม field allowlist, timeout, response limit และ error ที่ไม่รั่ว upstream detail
- ทำ `/api/sync` พร้อม permission, idempotency/concurrency guard, rate limit และ audit
- test matrix: signed out, ไม่มี entitlement, entitlement revoked, viewer, sync operator, expired session, CSRF/origin ผิด, upstream timeout และ malformed Firebase data

### Phase 2 — Owner provisioning และ read-only pilot

- เจ้าของเพิ่ม catalog row `estimator`, ลงทะเบียน OAuth client/exact callback และ grant entitlement ให้กลุ่ม pilot
- เจ้าของสร้าง/ตั้ง least-privilege service identity และ Worker secrets; agent ไม่เห็น credential
- deploy host โดยเจ้าของหรือขั้นตอนที่ได้รับอนุมัติแยกต่างหาก
- pilot เปิด read prices/stock, calculation, CSV/print ก่อน แต่ยังไม่เปิด sync
- เทียบผลราคา, stock, สูตรและ CSV กับ production page เดิมโดยใช้ข้อมูลที่เจ้าของตรวจเอง

### Phase 3 — เปิด sync และปิดทาง anonymous

- หลังตรวจ source/function auth แล้ว จึงเปิด sync เฉพาะ `sync_operator`
- ทดสอบ concurrency, failure/rollback และยืนยันว่า function เขียนเฉพาะ scope ที่อนุมัติ
- ตรวจ access log แบบไม่เก็บ token/ข้อมูลส่วนบุคคล แล้วจึงปิด anonymous Firestore read และ anonymous function invocation เดิม
- คง Estimator เดิมเป็น production/rollback จนเจ้าของประกาศเปลี่ยน

## ขั้นตอนของเจ้าของโดยสรุป

1. อนุมัติสถาปัตยกรรมและ permission model
2. ให้ source/authorization contract ของ Cloud Function และ Rules จริงของ `ospestimate` สำหรับ review
3. เลือก URL/callback ของ Estimator
4. เพิ่ม/activate `estimator` ใน Central, ลงทะเบียน OAuth client และกำหนด entitlement
5. สร้าง least-privilege identities/secrets และตั้งใน Cloudflare ด้วยตนเอง
6. ตรวจผล pilot และอนุมัติเปิด sync
7. อนุมัติปิด anonymous path หลังพิสูจน์ว่าไม่มี consumer อื่นและ rollback พร้อม
8. ประกาศ cutover เมื่อพร้อม; ก่อนหน้านั้นหน้าเดิมยังเป็น production

## การตัดสินใจที่ต้องการจากเจ้าของ

1. **เลือกสถาปัตยกรรม:** แนะนำ A (Worker proxy) สำหรับ Phase 1; เลือก B เฉพาะถ้ามีแผน realtime/หลาย collection ที่ชัดเจน
2. **ขอบเขต pilot:** แนะนำเริ่ม read-only ได้แก่ view prices, view stock, calculation และ export แล้วเปิด sync รอบถัดไป
3. **ผู้มีสิทธิ์ sync:** แนะนำ explicit allowlist/role `sync_operator` จำนวนน้อย ไม่ให้ทุกคนที่มี entitlement
4. **export:** แนะนำให้ viewer export CSV/print ได้ เพราะข้อมูลเดียวกับที่เห็นอยู่แล้ว; หากมี export ชุดใหญ่กว่าหน้าจอให้แยก server permission
5. **สูตร PEA/MEA:** แนะนำคงเป็น local preference ใน Phase 1 และไม่ย้ายเข้า server จนกว่าจะต้องมีอัตรากลาง
6. **การปิด anonymous path:** แนะนำปิดหลัง pilot + sync verification เท่านั้น และต้องยืนยันก่อนว่าไม่มี consumer อื่น
7. **แหล่งข้อมูลที่ขาด:** ขออนุมัติให้ตรวจ Rules จริงของ `ospestimate` และ Cloud Function source/config ในรอบ implementation โดยยังห้ามอ่าน secret/ข้อมูลจริง

## ความเสี่ยงและการลดความเสี่ยง

- **ปิด anonymous แล้วกระทบ consumer อื่น:** inventory caller และทำ staged cutover/rollback ก่อนเปลี่ยน rules/function auth
- **service-account secret รั่ว:** least privilege, Worker secret เท่านั้น, redaction, rotation และห้ามอยู่ใน source/response/log
- **sync ซ้ำหรือชนกัน:** rate limit, single-flight/idempotency, timeout และ audit result โดยไม่ log payload ลับ
- **response ใหญ่จาก full collection query:** วัดจำนวน/ขนาดจริง, กำหนด limit/cache/ETag และเพิ่ม pagination หากจำเป็น
- **ราคา fallback ทำให้ผู้ใช้เข้าใจว่าเป็นราคาล่าสุด:** UI ต้องแยก source/status/updated-at และแจ้ง unmatched ชัดเจนเหมือนเดิม
- **localStorage ค้างในเครื่องส่วนกลาง:** ย้าย token ออกทั้งหมด; พิจารณาปุ่มล้างงาน local และ policy shared device โดยไม่ลบค่าระหว่าง migration โดยพลการ
- **authorization อยู่แค่ UI:** ทุก data/sync endpoint ต้องตรวจ session, entitlement และ permission ฝั่ง Worker ทุกครั้ง
- **Central หรือ Firebase ล่ม:** fail closed สำหรับข้อมูล/sync แต่สูตร local อาจเปิดได้เฉพาะเมื่อ policy เจ้าของอนุมัติ; Phase 1 แนะนำไม่ serve app หากไม่มี valid Central session

## ประมาณ effort หลังได้ข้อมูลที่ขาด

สำหรับตัวเลือก A: ประมาณ **5–8 วันทำงาน** ไม่รวมเวลารอ owner provisioning/deploy และ observation window

- ตรวจ contract/rules/function: 0.5–1 วัน
- Central session host และ security tests: 1.5–2.5 วัน
- prices API + schema/fixture tests: 1–1.5 วัน
- sync API + authorization/rate/concurrency tests: 1–1.5 วัน
- patch หน้าเดิม, formula/CSV regression: 1–1.5 วัน
- pilot/rollback rehearsal: 0.5–1 วัน

ตัวเลือก B: ประมาณ **7–10 วันทำงาน** เพราะเพิ่ม custom-token mint/exchange/refresh/logout, Rules merge/emulator matrix และ function claim validation

## สิ่งที่ยังไม่พิสูจน์

- Rules production ของ database `ospestimate`
- source, IAM, token validation, CORS, App Check, rate limit และ write scope ของ `syncOspPrices`
- Anonymous Authentication และ endpoint เดิมยังเปิด/สำเร็จจริงใน production หรือไม่
- จำนวน/ขนาดเอกสารจริง, performance, quota และ schema field ที่พบจริงทั้งหมด
- consumer อื่นของ `material_prices` หรือ sync function
- Central production contract/URL สำหรับ Estimator, callback และ permission transport
- Cloudflare service-account signing/invocation path ใน runtime จริง
- สูตรธุรกิจและค่า default ได้รับการรับรองจากเจ้าของข้อมูลหรือไม่; รอบนี้พิสูจน์เฉพาะสิ่งที่โค้ดคำนวณ

## Rollback

- หน้า Estimator เดิมคงเป็น production จนเจ้าของอนุมัติ cutover
- หาก pilot มีปัญหา ให้ disable catalog/OAuth client หรือ route ของ Estimator ใหม่ และกลับไป URL เดิม โดยไม่แก้ข้อมูล
- อย่าปิด anonymous rules/function path จนกว่าจะผ่าน pilot และยืนยัน consumer; หากปิดแล้วพบผลกระทบ ให้คืน policy เวอร์ชันที่บันทึกและตรวจสอบแล้ว ไม่แก้ข้อมูลใน collection
