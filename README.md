# SneakerHub (สนีกเกอร์ ฮับ) — PWA + Supabase

โปรเจกต์ถูกแยกโครงสร้างไฟล์เรียบร้อยและเชื่อมต่อ Supabase พร้อมใช้งาน

## โครงสร้างไฟล์
- `index.html` — หน้าโครงสร้างหลักของแอปและไลบรารี (Tailwind, Lucide, Chart.js, Supabase JS)
- `style.css` — สไตล์หน้าจอมือถือ, safe-area และ animation
- `app.js` — โค้ดทำงานทั้งหมด + การเชื่อมต่อ Supabase (CRUD + Realtime)
- `manifest.json` — ไฟล์ตั้งค่า PWA สำหรับติดตั้งบนมือถือ
- `sw.js` — Service Worker สำหรับแคชไฟล์หลักของแอป
- `schema.sql` — คำสั่ง SQL สำหรับสร้างตาราง `products` และ `orders` ใน Supabase
- `assets/` — รูปภาพรองเท้า (6 รุ่น)

## วิธีตั้งค่า Supabase (ทำครั้งเดียว)
1. เปิด **Supabase Dashboard** ของโปรเจกต์ `vnotkjuhcqqqoupqvnvx`
2. ไปที่เมนู **SQL Editor** → กด **New query**
3. คัดลอกเนื้อหาทั้งหมดในไฟล์ `schema.sql` ไปวางแล้วกด **Run**
4. เปิดไฟล์ `index.html` ผ่านเซิร์ฟเวอร์ (เช่น VS Code **Live Server**, `npx serve .`, Vercel หรือ Netlify) — แอปจะดึงข้อมูลและอัปเดตเรียลไทม์จาก Supabase ทันที
