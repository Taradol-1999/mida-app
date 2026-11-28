# MIDA App

เว็บแอปสำหรับเว็บไซต์อสังหาริมทรัพย์ MIDA และระบบจัดการหลังบ้าน โดยใช้ Next.js, TypeScript, Tailwind CSS, Prisma ORM และ MySQL

## สิ่งที่มีในเวอร์ชันนี้

- หน้าเว็บไซต์ MIDA: Hero, ค้นหา/กรองโครงการ, รายการโครงการ, ข่าวสาร, ทำเล และปุ่มนัดชมแบบ popup
- หน้ารายละเอียดโครงการ พร้อมส่วนแบบบ้าน ส่วนกลาง โปรโมชั่น OpenStreetMap และปุ่มนำทาง Google Maps
- หลังบ้าน `/admin` พร้อม dashboard และ CRUD สำหรับโครงการ, แบบบ้าน, ส่วนกลาง, โปรโมชั่น, ข่าวสาร, Leads, เนื้อหาเว็บ และผู้ใช้
- สิทธิ์มี 2 บทบาท: `SUPER_ADMIN` (Super Admin) เข้าถึงทุกโครงการและจัดการผู้ใช้ได้, `MARKETING` (Marketing) เห็นและจัดการเฉพาะโครงการที่ได้รับมอบหมาย โดย 1 บัญชีเลือกได้หลายโครงการ
- Prisma Schema/Model สำหรับโครงการ บ้าน สิ่งอำนวยความสะดวก โปรโมชั่น ข่าว Leads และข้อมูลสถิติ
- API รับ Lead และ API เข้าสู่ระบบ/ออกจากระบบ

## เริ่มใช้งาน

1. ติดตั้งแพ็กเกจด้วย `pnpm install`
2. เตรียม `.env.local` พร้อมค่าเชื่อมต่อ MySQL และ `AUTH_SECRET` สำหรับเครื่องพัฒนา
3. สร้าง Client ด้วย `pnpm db:generate` แล้วสร้างตารางในฐานข้อมูลใหม่ด้วย `pnpm db:init` สำหรับฐานข้อมูลที่มีข้อมูลแล้ว ให้ตรวจการเปลี่ยนแปลง Schema ก่อน
4. เติมข้อมูลจำลองทุกหมวดของโครงการ: `pnpm db:seed`
5. สร้างผู้ดูแลระบบ (ตัวอย่าง):

   ```bash
   pnpm db:create-admin "MIDA Admin" admin@mida.local "choose-a-strong-password"
   ```

6. เปิดเว็บ: `npm run dev:webpack`
7. เข้าเว็บที่ `http://localhost:3000` และเข้าหลังบ้านที่ `http://localhost:3000/login`

## ใช้งานด้วย VS Code

1. เปิดโฟลเดอร์ `mida-app` ใน VS Code แล้วติดตั้ง extension ที่โปรเจกต์แนะนำ
2. กด `Cmd+Shift+P` แล้วเลือก `Tasks: Run Task` > `MIDA: Install dependencies` เมื่อเปิดโปรเจกต์ครั้งแรก
3. เปิดแถบ Run and Debug (`Cmd+Shift+D`) แล้วเลือก `MIDA: Run Next.js (Webpack)` จากนั้นกด Start
4. เปิด `http://localhost:3000` ในเบราว์เซอร์

สามารถใช้ Terminal ใน VS Code โดยตรงด้วย `npm run dev:webpack` ได้เช่นกัน

## เข้าใช้งานหลังบ้าน

ใช้บัญชีและรหัสผ่านที่กำหนดตอนรัน `pnpm db:create-admin` การสร้าง Schema ไม่ได้สร้างบัญชีผู้ดูแลให้อัตโนมัติ จากนั้นใช้เมนู **ผู้ใช้งานและสิทธิ์** เพื่อเพิ่มบัญชีผู้ดูแลเพิ่มเติม

## ตัวแปรแวดล้อม

ตั้งค่าข้อมูลลับสำหรับเครื่องพัฒนาใน `.env.local` และสำหรับ production ใน `.env.production` โดยห้าม commit ไฟล์เหล่านี้

สคริปต์ seed/import/create-admin โหลด `.env.local` ผ่านคำสั่งใน `package.json` ส่วน Prisma CLI ปัจจุบันโหลด `.env` จาก `prisma.config.ts` หากใช้ `db:init` หรือ `db:studio` ให้ส่งค่าเชื่อมต่อผ่าน environment ของคำสั่ง หรือจัดเตรียม `.env` ที่ไม่ commit ให้ตรงกับฐานข้อมูลเป้าหมาย

## แนวทางสำหรับผู้พัฒนาและ Coding Agent

อ่าน [AGENTS.md](AGENTS.md) สำหรับข้อกำหนดหลัก และเลือกอ่าน [รายละเอียดโปรเจกต์](docs/PROJECT.md) หรือ [คู่มือหลังบ้าน](docs/ADMIN.md) ตามงานที่แก้

แนวทางนี้ปรับตาม [Rethinking skills and prompts for GPT-6 Astra](https://developers.openai.com/blog/rethinking-skills-and-prompts-for-gpt-6-astra): ลดคำแนะนำซ้ำ อ่านเอกสารตามงาน และกำหนดผลลัพธ์ที่ต้องตรวจสอบให้ชัดเจน

## Database

ไฟล์ `prisma/schema.prisma` เป็นแหล่งอ้างอิงโครงสร้างฐานข้อมูลหลัก ใช้ `pnpm db:generate` เพื่อสร้าง Type-safe Client และ `pnpm db:seed` เพื่อเติมข้อมูลจำลองให้โครงการ ครอบคลุมข้อมูลติดต่อ พิกัด สถานที่ใกล้เคียง แบบบ้าน สิ่งอำนวยความสะดวก โปรโมชั่น และข่าวสาร ราคาและสถานะเป็นข้อมูลตัวอย่างที่ต้องยืนยันกับฝ่ายขายก่อนเผยแพร่จริง

รูปภาพและวิดีโอที่อัปโหลดจากหลังบ้านเก็บเป็นไฟล์จริงในโฟลเดอร์ภายนอกโปรเจกต์ที่กำหนดด้วย `UPLOADS_DIRECTORY` (เครื่องนี้ใช้ `/Users/taradol/งาน/uploads/mida`) และ MySQL เก็บเฉพาะ metadata ใน `media_assets` เพื่อผูกไฟล์กับข้อมูลแต่ละรายการ

## โครงสร้าง

```text
src/app/              หน้าเว็บและ Route Handlers
src/components/       ส่วน UI ที่มี interaction
src/lib/prisma.ts     Prisma Client สำหรับ MySQL
prisma/schema.prisma  Schema และ Model ของฐานข้อมูล
scripts/              utility สำหรับสร้างบัญชีผู้ดูแล
```

## ก่อนนำขึ้น production

- เปลี่ยน `AUTH_SECRET` เป็น random secret ที่ยาวอย่างน้อย 32 ตัวอักษร
- ใช้รหัสผ่านฐานข้อมูลที่ไม่ใช่ root และจำกัดสิทธิ์ตามหลัก least privilege
- ตรวจสอบพิกัด OpenStreetMap, เชื่อมระบบส่งอีเมล/Google Sheets และ media storage ด้วยค่า production
- ตั้งค่า HTTPS และให้ reverse proxy เขียนทับ `X-Forwarded-For` ด้วย IP จริงของผู้ใช้ เพื่อให้ rate limit ทำงานถูกต้อง

## ตำแหน่งไฟล์บนเซิร์ฟเวอร์สำหรับรันด้วย Node.js / PM2

- ไฟล์ environment: `/home/midaadmin/mida-config/.env.production`
- ไฟล์อัปโหลด: `/home/midaadmin/mida-data/uploads`

เก็บไฟล์ environment แยกจากโค้ดเพื่อไม่ให้ถูกทับระหว่าง deploy และกำหนดสิทธิ์ไฟล์เป็น `600`
โดยให้ผู้ใช้ที่รันแอปเป็นเจ้าของไฟล์ ตั้งค่า `UPLOADS_DIRECTORY=/home/midaadmin/mida-data/uploads`
ในไฟล์นี้ เมื่อเตรียมโฟลเดอร์แอปแล้ว ให้สร้าง symlink ชื่อ `.env.production` ในโฟลเดอร์แอปไปยัง
`/home/midaadmin/mida-config/.env.production` เพื่อให้ Next.js โหลดค่าตอน build และเริ่มทำงาน
ตำแหน่งเหล่านี้เป็นแผนสำหรับ deploy ยังไม่ได้สร้างหรือคัดลอกไฟล์บนเซิร์ฟเวอร์

## แหล่งที่มาผู้เข้าชมจาก Google Analytics 4

Dashboard MD แสดงจำนวนเซสชันแยกตาม session source จาก GA4 ในเดือนที่เลือก ต้องเปิด Google Analytics Data API ใน Google Cloud และให้ service account มีสิทธิ์อ่าน GA4 property จากนั้นตั้งค่าฝั่งเซิร์ฟเวอร์ใน environment:

- `GA4_PROPERTY_ID`: Property ID ที่เป็นตัวเลข (ไม่ใช่ Measurement ID)
- `GA4_CLIENT_EMAIL`: อีเมลของ service account
- `GA4_PRIVATE_KEY`: private key ของ service account โดยแทนการขึ้นบรรทัดใหม่ด้วย `\n` และครอบค่าด้วยเครื่องหมายคำพูด

เก็บ private key เป็นความลับและไม่ commit ลง Git ส่วน `NEXT_PUBLIC_GA_MEASUREMENT_ID` ใช้ติดตั้งแท็กสำหรับส่งข้อมูลเข้า GA4 โดยแอปเปิดแท็กเฉพาะ production

## Deploy ด้วย Docker

โปรเจกต์เก็บไฟล์ที่อัปโหลดลงดิสก์ จึงต้องใช้ persistent volume และไม่ควร deploy แบบ serverless ที่ filesystem
หายเมื่อ instance restart ไฟล์ `docker-compose.prod.yml` เตรียมทั้งแอป, MySQL 8.4, volume ฐานข้อมูล และ volume รูปภาพไว้แล้ว

หากเคยใช้ MariaDB จาก Compose รุ่นก่อน ต้องสำรองและย้ายข้อมูลด้วยการ export/import ก่อนใช้งานจริง: MySQL ใช้ volume ใหม่ `mida-mysql-data` และจะไม่อ่านข้อมูลใน volume เดิมโดยอัตโนมัติ อย่าลบ volume เดิมจนกว่าจะตรวจสอบข้อมูลที่ย้ายแล้วครบถ้วน Prisma ใช้แพ็กเกจ `@prisma/adapter-mariadb` เป็นตัวเชื่อมต่อ MySQL ด้วย ชื่อแพ็กเกจจึงยังปรากฏอยู่แม้เซิร์ฟเวอร์ฐานข้อมูลเป็น MySQL

1. เตรียมค่า production:

   ```bash
   openssl rand -hex 32
   ```

   สุ่มค่าแยกกันสามครั้งเพื่อตั้ง `AUTH_SECRET`, `DB_PASSWORD` และ `DB_ROOT_PASSWORD` และใส่ Gmail app password ใหม่ใน `SMTP_PASSWORD` หากต้องการส่งอีเมล ห้าม commit `.env.production` ใน Compose ค่า `DB_PORT` ต้องเป็น 3306 และไฟล์อัปโหลดเก็บใน Docker volume ไม่ได้ใช้ path จากเครื่อง host

2. Build image และเปิดฐานข้อมูล:

   ```bash
   docker compose --env-file .env.production -f docker-compose.prod.yml build
   docker compose --env-file .env.production -f docker-compose.prod.yml up -d db
   ```

3. ครั้งแรกหรือหลังแก้ Prisma Schema ให้ตรวจการเปลี่ยนแปลงก่อน แล้วค่อยสร้าง/อัปเดตตาราง:

   ```bash
   docker compose --env-file .env.production -f docker-compose.prod.yml --profile tools run --rm db-init
   ```

   คำสั่งนี้ใช้ `prisma db push` และไม่ควรรันโดยไม่สำรองฐานข้อมูล production ก่อน

4. เปิดแอป:

   ```bash
   docker compose --env-file .env.production -f docker-compose.prod.yml up -d app
   docker compose --env-file .env.production -f docker-compose.prod.yml ps
   ```

5. ตรวจ Health Check ที่ `http://SERVER:3000/api/health` ต้องได้ HTTP 200 และ `database: connected`

Compose bind แอปไว้ที่ `127.0.0.1:3000` เท่านั้น ให้คัดลอก `deploy/nginx.conf.example` ไปตั้งค่า Nginx เปลี่ยน
`server_name` เป็นโดเมนจริง แล้วเพิ่ม HTTPS ด้วย Certbot หรือระบบ TLS ของผู้ให้บริการ ตัวอย่าง Nginx ตั้ง upload limit ไว้ 55 MB
และเขียนทับ IP header เพื่อให้ rate limit เชื่อถือได้ ห้ามเปิด port 3000 ต่ออินเทอร์เน็ตโดยตรง

สำรอง volume `mida-mysql-data` กับ `mida-uploads` เป็นประจำ หากใช้ฐานข้อมูลภายนอกให้เปลี่ยน `DB_HOST` และนำ service
`db`/`depends_on` ออกจากไฟล์ Compose ตามระบบปลายทาง Rate limit ปัจจุบันเก็บใน memory ของ app instance เดียว หากขยายหลาย
instance ให้ย้าย state ไป Redis หรือ rate limit ที่ reverse proxy

ตรวจความพร้อมก่อน deploy โดยไม่แก้ข้อมูล:

```bash
pnpm deploy:check
```
