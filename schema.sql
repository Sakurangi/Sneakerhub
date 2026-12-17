-- =========================================================
-- SneakerHub (สนีกเกอร์ ฮับ) — Supabase Database Schema
-- วิธีใช้: คัดลอกทั้งหมดไปวางใน Supabase Dashboard > SQL Editor > กด Run
-- =========================================================

-- 1. ตารางสินค้า (products)
create table if not exists public.products (
  id text primary key,
  name text not null,
  brand text not null,
  category text not null,
  price integer not null check (price > 0),
  image_key text not null default 'panda',
  description text default '',
  stock jsonb not null default '{"38":0,"39":0,"40":0,"41":0,"42":0,"43":0,"44":0}'::jsonb,
  created_at timestamptz not null default now()
);

-- 2. ตารางคำสั่งซื้อ (orders)
create table if not exists public.orders (
  id text primary key,
  created_at timestamptz not null default now(),
  customer_name text not null,
  phone text not null,
  delivery_type text not null default 'pickup',
  address text default '',
  payment_method text not null default 'พร้อมเพย์ QR',
  status text not null default 'pending' check (status in ('pending','preparing','shipping','completed')),
  items jsonb not null default '[]'::jsonb,
  subtotal integer not null default 0,
  shipping_fee integer not null default 0,
  total integer not null default 0
);

-- 3. เปิด Row Level Security (RLS) และตั้ง Policy สำหรับใช้งานผ่าน publishable key (โหมดเดโม)
-- หมายเหตุ: หากนำขึ้นระบบจริง ควรเพิ่ม Supabase Auth และจำกัดสิทธิ์เจ้าของร้านเฉพาะ role admin
alter table public.products enable row level security;
alter table public.orders enable row level security;

drop policy if exists "Allow public read products" on public.products;
create policy "Allow public read products" on public.products for select using (true);
drop policy if exists "Allow public insert products" on public.products;
create policy "Allow public insert products" on public.products for insert with check (true);
drop policy if exists "Allow public update products" on public.products;
create policy "Allow public update products" on public.products for update using (true) with check (true);
drop policy if exists "Allow public delete products" on public.products;
create policy "Allow public delete products" on public.products for delete using (true);

drop policy if exists "Allow public read orders" on public.orders;
create policy "Allow public read orders" on public.orders for select using (true);
drop policy if exists "Allow public insert orders" on public.orders;
create policy "Allow public insert orders" on public.orders for insert with check (true);
drop policy if exists "Allow public update orders" on public.orders;
create policy "Allow public update orders" on public.orders for update using (true) with check (true);
drop policy if exists "Allow public delete orders" on public.orders;
create policy "Allow public delete orders" on public.orders for delete using (true);

-- 4. เปิดใช้งาน Realtime เพื่อให้หน้าลูกค้าและเจ้าของร้านอัปเดตสดพร้อมกัน
alter publication supabase_realtime add table public.products;
alter publication supabase_realtime add table public.orders;

-- 5. ข้อมูลตัวอย่างเริ่มต้น (Seed Data)
insert into public.products (id, name, brand, category, price, image_key, description, stock) values
  ('snk-01', 'Court Classic Low (Panda)', 'StreetX', 'สตรีท', 2890, 'panda', 'ทรงคลาสสิกหนังเรียบสีขาว-ดำ แมตช์ง่ายทุกลุค พื้นยางยึดเกาะดี ใส่เดินได้ทั้งวัน', '{"38":3,"39":5,"40":6,"41":2,"42":4,"43":1,"44":0}'::jsonb),
  ('snk-02', 'AeroStride Runner (Coral)', 'AeroRun', 'วิ่ง', 3490, 'coral', 'ผ้าตาข่ายระบายอากาศน้ำหนักเบา พื้นโฟมซับแรงกระแทก เหมาะสำหรับวิ่งและออกกำลังกาย', '{"38":4,"39":3,"40":5,"41":6,"42":2,"43":2,"44":1}'::jsonb),
  ('snk-03', 'Retro Mesh 900 (Silver)', 'NovaLab', 'ไลฟ์สไตล์', 3990, 'silver', 'ดีไซน์เรโทร Y2K ผสมหนังกลับและเมชสีเทาเงิน โครงสร้างกระชับ นุ่มสบายตลอดวัน', '{"38":2,"39":1,"40":4,"41":3,"42":5,"43":0,"44":2}'::jsonb),
  ('snk-04', 'Canvas High 70 (Navy)', 'UrbanSole', 'สตรีท', 2290, 'navy', 'ผ้าใบหุ้มข้อสีกรมท่าคลาสสิก ขอบยางสีครีมวินเทจ เย็บตะเข็บแน่นหนา ทนทาน', '{"38":5,"39":4,"40":3,"41":2,"42":3,"43":4,"44":2}'::jsonb),
  ('snk-05', 'Emerald Dunk Pro (Green)', 'CourtPeak', 'บาสเกตบอล', 4290, 'emerald', 'รองเท้าบาสเกตบอลซัพพอร์ตข้อเท้าเต็มรูปแบบ สีเขียวมรกต-ขาว พื้นกันลื่นทรงพลัง', '{"38":0,"39":1,"40":2,"41":4,"42":3,"43":2,"44":1}'::jsonb),
  ('snk-06', 'Suede Loft Low (Mocha)', 'NovaLab', 'ไลฟ์สไตล์', 3190, 'mocha', 'หนังกลับโทนเบจตัดน้ำตาลเอสเพรสโซ ให้ลุคมินิมอลอบอุ่น พื้นยางธรรมชาติสีน้ำผึ้ง', '{"38":2,"39":3,"40":4,"41":2,"42":1,"43":2,"44":0}'::jsonb)
on conflict (id) do nothing;

insert into public.orders (id, customer_name, phone, delivery_type, address, payment_method, status, items, subtotal, shipping_fee, total) values
  ('SH-261201', 'กิตติพงศ์ ใจดี', '081-456-7890', 'pickup', 'รับที่หน้าร้าน SneakerHub (ไม่ต้องรอคิว)', 'พร้อมเพย์ QR', 'shipping', '[{"productId":"snk-01","name":"Court Classic Low (Panda)","size":"41","qty":1,"price":2890,"imageKey":"panda"}]'::jsonb, 2890, 0, 2890),
  ('SH-261202', 'นภาวรรณ สุขสันต์', '089-234-5612', 'delivery', '124/8 ถ.สุขุมวิท กรุงเทพฯ 10110', 'บัตรเครดิต/เดบิต', 'preparing', '[{"productId":"snk-02","name":"AeroStride Runner (Coral)","size":"39","qty":1,"price":3490,"imageKey":"coral"}]'::jsonb, 3490, 0, 3490),
  ('SH-261203', 'ธนากร รุ่งเรือง', '062-887-3319', 'pickup', 'รับที่หน้าร้าน SneakerHub (ไม่ต้องรอคิว)', 'พร้อมเพย์ QR', 'pending', '[{"productId":"snk-05","name":"Emerald Dunk Pro (Green)","size":"42","qty":1,"price":4290,"imageKey":"emerald"}]'::jsonb, 4290, 0, 4290)
on conflict (id) do nothing;

-- สิทธิ์ระดับตารางสำหรับ publishable key (anon / authenticated)
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on table public.products to anon, authenticated;
grant select, insert, update, delete on table public.orders to anon, authenticated;
notify pgrst, 'reload schema';
