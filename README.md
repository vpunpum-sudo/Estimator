# Estimator

ต้นไม้ deploy สำหรับ Fiber Optic Cost Estimator ที่เข้าใช้งานผ่าน Central และอ่านราคา Firestore ผ่าน Cloudflare Worker ฝั่ง server เท่านั้น หน้า legacy ต้นฉบับอยู่ใน `legacy/` พร้อม SHA-256 และ build จะ patch แบบนับจุด/หยุดทันทีเมื่อ source เปลี่ยน

## ตรวจในเครื่อง

```bash
npm ci
npm run build
npm test
npm run deploy:dry-run
```

`npm run deploy:dry-run` ไม่ deploy จริง ก่อนเชื่อม repository กับ Cloudflare ให้แทน `ESTIMATOR_CLIENT_ID` ใน `wrangler.jsonc` และตั้ง Runtime secret ชื่อ `ESTIMATOR_READER_SERVICE_ACCOUNT_JSON` เท่านั้น ห้ามใส่ service-account JSON ในไฟล์, GitHub, Build variables หรือ log

ปุ่มอัปเดตราคาจาก Power BI: `/api/sync` ให้ Worker ลงชื่อเข้า Firebase ด้วยตัวตน `estimator-sync` แล้วเรียกฟังก์ชัน `syncOspPrices` เดิม ทุกคนที่มีสิทธิ์ Estimator กดได้ (`ESTIMATOR_SYNC_OPERATORS=["*"]`; ใส่รายการ user id แทนเพื่อจำกัด) ต้องตั้ง Runtime secret `ESTIMATOR_SYNC_SIGNER_SERVICE_ACCOUNT_JSON` (service account key ของโปรเจกต์ `engineering-design-workload` ที่ไม่ต้องมี role ใด ๆ) ก่อน ไม่เช่นนั้นจะตอบ `SYNC_NOT_CONFIGURED`

ไฟล์ `public/` เป็นผล build และไม่ commit การ deploy จาก GitHub ควรใช้ `npm ci && npm run build` เป็น build command และ `npx wrangler deploy` เป็น deploy command โดยเปิด `keep_vars: true` ไว้แล้ว
