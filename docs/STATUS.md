# Estimator: สถานะการใช้งานจริง (อัปเดต 17 พฤศจิกายน 2026)

เอกสารอื่นในโฟลเดอร์นี้เขียนระหว่างออกแบบ ถ้าขัดกับไฟล์นี้ ให้ถือไฟล์นี้เป็นหลัก

## ใช้งานอยู่ (pilot แบบอ่านอย่างเดียว)
- ที่อยู่: https://estimator-app.vpunpum.workers.dev (Cloudflare Worker `estimator-app` build จาก repo นี้)
- เข้าจากปุ่ม "เปิด Estimator" ใน Central (`/?from=central`) ผู้ใช้ต้องได้สิทธิ์ระบบ `estimator` ใน Central
- หน้าเดิมทำงานเหมือนเดิม (คำนวณ แท็บ ส่งออก CSV พิมพ์) แต่ราคาอ่านผ่าน Worker `GET /api/prices` จากฐาน Firestore `ospestimate` collection `material_prices` ด้วยบัญชีบริการอ่านอย่างเดียว (`estimator-reader`, Cloud Datastore Viewer) หน้าเว็บไม่มีคีย์ Firebase และไม่ล็อกอินนิรนาม
- การ sync ราคาจาก Power BI **ปิดอยู่** (`ESTIMATOR_SYNC_ENABLED=false`, รายชื่อ `ESTIMATOR_SYNC_OPERATORS` ว่าง) เปิดได้หลังตรวจโค้ดฟังก์ชัน `syncOspPrices` (Phase 0)

## ตัวแปรและความลับ (Cloudflare Worker `estimator-app` ส่วน Runtime)
- ตัวแปรสาธารณะมาจาก `wrangler.jsonc` (`keep_vars: true`)
- Secret: `ESTIMATOR_READER_SERVICE_ACCOUNT_JSON` (ตั้งผ่านหน้าเว็บเท่านั้น ห้ามใส่ใน Build)
- Central ต้องมีรายการอนุญาต `SESSION_HOST_EXTRA_APPS` ที่ระบุ client id ของ Estimator และ callback `https://estimator-app.vpunpum.workers.dev/callback`

## ทางเก่า (ยังเปิดอยู่)
กฎของฐาน `ospestimate` ยังให้ผู้ใช้ที่ล็อกอิน (รวมนิรนาม) อ่าน `material_prices` ได้ เครื่องมือเดิมที่แจกเป็นไฟล์จึงยังใช้ได้ ปิดหลัง pilot ผ่านโดยเปลี่ยนเป็น `allow read: if false;` (บัญชีบริการของ Worker ไม่ผ่านกฎจึงไม่กระทบ)

## ค้าง
- โค้ดของ `syncOspPrices` และรายชื่อผู้มีสิทธิ์ sync
- จำกัดสิทธิ์อ่านของบัญชีบริการให้เฉพาะฐาน `ospestimate` (IAM condition)
- การตรวจผลคำนวณเทียบเครื่องมือเดิมกับข้อมูลจริงอย่างเป็นระบบ
