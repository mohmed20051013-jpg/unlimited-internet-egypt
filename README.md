# منصة حملة «إنترنت غير محدود في مصر»
#انترنت_غير_محدود_في_مصر

Next.js 14 (App Router) · TypeScript · Tailwind · Framer Motion · Recharts · PostgreSQL + Prisma · Upstash Redis · Zod · Cloudflare Turnstile.
واجهة عربية RTL بهوية Obsidian & Gold، تصويت من 3 خطوات، بطاقة مشاركة PNG مع QR، صفحة تحقق عامة، إحصائيات حية، ولوحة إدارة بصلاحيات.

> **الحالة (V2 — 20 ديسمبر 2026):** بُنيت بـ`next build` على Next 15.5.31 + React 19، وشُغّلت فعلياً
> ضد PostgreSQL 19 وRedis (واجهة Upstash REST). نتائج التشغيل: `tsc` نظيف، unit 23/23،
> integration 10/10، security 9/9، Playwright 9 ناجح و1 فاشل (تدفق التصويت على محاكاة Pixel 7).
> التفاصيل الصادقة لما لم يُختبر في `docs/V2_REPORT.md`.

## تشغيل محلي (Docker)
```bash
cp .env.example .env            # ثم عبّئ الأسرار: openssl rand -hex 32 لكل سر
npm install                     # ينتج package-lock.json (ثبّته في git)
npm run db:migrate:dev -- --name init   # مرة واحدة: يولّد مجلد prisma/migrations من schema.prisma (ثم commit)
docker compose up --build       # postgres + redis + upstash-rest + app + worker
```
بدون Docker: شغّل PostgreSQL، ثم:
```bash
npm install && npx prisma generate
npm run db:migrate:dev -- --name init && npm run db:constraints && npm run db:seed
npm run dev                      # الموقع على :3000
npm run worker:analytics         # (طرفية ثانية) يحدّث الإحصائيات كل 10 ثوانٍ
ADMIN_PASSWORD='ChangeMe-Long-Pass123' npm run admin:create -- you@example.com SUPER_ADMIN   # يطبع سر 2FA مرة واحدة
```
> `db:constraints` ضروري بعد كل ترحيل: يطبّق الفهارس الجزئية (منع التكرار) والمشغّلات (منع تعديل الإجابات/السجل).

## الأوامر
| الأمر | الوظيفة |
|---|---|
| `npm run test:unit` | اختبارات الوحدة (Node ≥ 22.6، بلا اعتماديات) |
| `npm run test:integration` | اختبارات قاعدة البيانات (تحتاج Postgres مهيّأ) |
| `BASE_URL=... npm run test:security` | فحوص أمنية على نسخة تعمل |
| `npm run test:e2e` | Playwright (جوال + سطح مكتب) |
| `k6 run -e SCENARIO=c1000 tests/load/vote-flow.js` | اختبار حمل (على staging فقط) |
| `npm run maintenance -- purge` / `delete <token>` | الاحتفاظ بالبيانات / حذف مشاركة |
| `npm run backup` / `restore` | نسخ احتياطي مشفّر / استعادة |

## V2 — ما الجديد

- **تصميم V2**: كحلي/أبيض/تركواز مع ذهبي محدود، نظام تصميم واحد، وRTL حقيقي بخصائص منطقية.
- **الإحصائيات بتبويبات**: `?tab=overview|map|problems|categories|about` — اللينك يفتح نفس القسم.
- **خريطة مصر الحقيقية**: 27 محافظة بحدود جغرافية (geoBoundaries ADM1، CC BY 4.0). لتوليدها من جديد:
  `python3 scripts/geo/build-map.py` (يحتاج ملف GeoJSON في `/tmp/egy_adm1.geojson`).
- **لوحة إدارة جديدة**: مودالات بدل `window.prompt`، تفاصيل مشاركة مع سجل إجراءاتها، إدارة مشرفين
  (إضافة/دور/تعطيل/إنهاء جلسات)، وتأكيد كل إجراء حساس برمز TOTP لا يُقبل مرتين.
- **أمان OTP**: حدود لكل رقم/بطاقة/IP + فترة انتظار + إبطال الرمز السابق + عدّاد محاولات ذري.

## التواصل قبل الإطلاق

- `NEXT_PUBLIC_CONTACT_EMAIL` مطلوب لصفحتي الخصوصية والشروط. لو لم يُضبط تظهر العبارة
  «قناة البريد قيد التجهيز» بدل عنوان مخترع.
- Telegram Login (اختياري): يجب أن يطابق `/setdomain` في BotFather نطاق `NEXT_PUBLIC_SITE_URL`.
  الموقع الحالي لا يحتوي زر تسجيل دخول بتيليجرام؛ التوكن والدومين محفوظان لاستخدامهما عند النشر.

## الهيكل
`src/app` (الصفحات وAPI) · `src/components` · `src/lib/{security,auth,cache,services,analytics,validation}` · `prisma/` · `workers/` · `scripts/` · `tests/` · `docs/`.

## التوثيق
`docs/DEPLOYMENT.md` النشر والإعداد · `docs/BACKUP_RESTORE.md` النسخ والاستعادة · `docs/SECURITY.md` نموذج التهديدات والقرارات · `docs/TEST_REPORT.md` تقرير الاختبار والفجوات.
