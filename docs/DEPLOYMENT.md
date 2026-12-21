# دليل النشر والإعداد

## 1) متطلبات خارجية (لا يمكن إنجازها من الشيفرة)
1. **PostgreSQL** مُدار (Neon/Supabase/RDS…) مع **Connection Pooling**. `DATABASE_URL` = رابط الـ pooler، و`DIRECT_URL` = اتصال مباشر (للترحيل).
2. **Upstash Redis** (REST). متغيرا `UPSTASH_REDIS_REST_URL/TOKEN` **إلزاميان في الإنتاج** (التطبيق يرفض الإقلاع بدونهما).
3. **Cloudflare**: نطاق خلف البروكسي، WAF، قواعد Rate Limiting على `/api/vote*` و`/api/admin/login`، و**Turnstile** (Site key + Secret). راجع القسم 6 أدناه قبل ضبط `TRUST_CLOUDFLARE`.
4. **الأسرار** (كل منها `openssl rand -hex 32`، مختلفة بين staging وproduction): `DEDUPE_HMAC_SECRET`, `IP_HMAC_SECRET`, `PHONE_HMAC_SECRET`, `FORM_SIGNING_SECRET`, `ADMIN_TOTP_ENC_KEY`. خزّنها في Secret Manager. **تدوير `DEDUPE_HMAC_SECRET` يلغي منع التكرار للمشاركات السابقة** فلا تغيّره بعد الإطلاق.
5. **(اختياري) توثيق الهاتف**: حساب Twilio Verify (SID/Token/Service SID). بدونه تختفي واجهة التوثيق ويبقى مستوى «اجتازت التحقق الآلي» فقط.
6. بريد/Webhook للتنبيهات `ALERT_WEBHOOK_URL`.

## 2) البيئات
- **staging**: قاعدة وRedis ومفاتيح Turnstile **الاختبارية**، نطاق منفصل. كل اختبارات الحمل هنا فقط.
- **production**: نشر يدوي بموافقة (Protected environment في CI).

## 3) خطوات النشر
```bash
docker build --build-arg NEXT_PUBLIC_SITE_URL=https://example.com --build-arg NEXT_PUBLIC_TURNSTILE_SITE_KEY=... -t uie-web .
docker build --target tools -t uie-tools .
# ترحيل (job منفصل قبل التشغيل):
docker run --rm --env-file .env uie-tools sh -c "npx prisma migrate deploy && npm run db:constraints && npm run db:seed"
# إنشاء أول مدير:
docker run --rm --env-file .env -e ADMIN_PASSWORD='…' uie-tools npm run admin:create -- you@example.com SUPER_ADMIN
# التشغيل: عدة نسخ من uie-web خلف CDN/موازن حمل، ونسخة واحدة فقط من العمّال:
#   uie-tools npm run worker:analytics   (نسخة واحدة)
#   uie-tools npm run worker:notifications (نسخة واحدة)
```
جدولة يومية: `npm run maintenance -- purge` و`npm run backup`.

### قاعدة بيانات الإنتاج تبدأ فارغة
`npm run db:seed` يزرع **بيانات مرجعية فقط**: 27 محافظة، الفئات، وأدوار المديرين. لا يُنشئ أي مشاركة ولا أي إحصائية، وهو idempotent فيمكن تشغيله أكثر من مرة.

**لا تشغّل أي سكربت بيانات تجريبية على الإنتاج.** سكربت البيانات التجريبية في هذا المشروع هو `scripts/seed/demo.ts`، وهو غير مربوط بأي أمر من أوامر `package.json`، ويرفض العمل إلا إذا كان `DEMO_SEED=1` مضبوطاً صراحةً، ويرفض العمل أيضاً إذا كان `NODE_ENV=production`. الغرض منه تجربة شكل البطاقة وصفحة الإحصائيات محلياً فقط.

بعد الترحيل والزرع، تحقّق من أن الإنتاج فارغ فعلاً قبل فتح الموقع:
```sql
SELECT count(*) FROM votes;              -- يجب أن يكون 0
SELECT count(*) FROM governorates;       -- 27
SELECT count(*) FROM categories;         -- 6
SELECT count(*) FROM admin_roles;        -- 4
```
وإن ظهرت مشاركات، فقاعدة البيانات منسوخة من بيئة تطوير: أوقف النشر، وأفرغ جدول `votes` (ومعه `vote_verifications` و`verification_tokens` و`share_events` التابعة له) ثم أعد الفحص.

## 4) فحوص ما بعد النشر
`GET /api/health` → 200 · رؤوس الأمان (`npm run test:security`) · تجربة تصويت كاملة على staging · تأكد أن `/admin` لا يُفتح بدون جلسة · تأكد من وصول تنبيه Webhook تجريبي.

## 5) ملاحظات توسّع
- الصفحات ديناميكية (nonce لسياسة CSP). المسارات الثقيلة (الإحصائيات) تُخدم من Redis ومن الـCDN (`s-maxage=5`)، ومسار التصويت لا يجري أي تجميع.
- لا تعلن عن سعة محددة قبل نتائج `tests/load` على staging.

## 6) `TRUST_CLOUDFLARE`: اضبطها صح أو ينكسر تحديد المعدل
`TRUST_CLOUDFLARE` تحدّد من أين يقرأ التطبيق عنوان IP للزائر، وعليها يقوم تحديد المعدل ومنع التكرار لكل IP.

- **الموقع خلف Cloudflare (البروكسي مفعّل) ⟵ يجب أن تكون `true`.** التطبيق يأخذ العنوان من رأس `cf-connecting-ip` الذي تكتبه Cloudflare نفسها ولا يستطيع الزائر تزويره.
- **خلف Cloudflare وتركتها `false`** ⟵ التطبيق يقرأ أول قيمة في `x-forwarded-for`، وهذا الرأس يستطيع الزائر إرساله بنفسه. أي أحد يغيّر الرأس في كل طلب يبدو وكأنه زائر جديد، فيتجاوز حدود المعدل وحدود التكرار. هذا هو التسريب.
- **ليست خلف Cloudflare وضبطتها `true`** ⟵ لا يوجد `cf-connecting-ip` أصلاً، فيرجع التطبيق إلى `x-forwarded-for`، والأسوأ أن زائراً يرسل الرأس بنفسه يُصدَّق: يمكنه أن يوهم النظام بأن كل الطلبات من عنوان واحد فيقفل الجميع، أو أن كل طلب من عنوان جديد فيتجاوز الحدود.
- **ليست خلف Cloudflare وتركتها `false`** ⟵ الوضع الصحيح، بشرط أن يضبط موازن الحمل أو الـCDN أمامك `x-forwarded-for` بنفسه ويستبدل ما يرسله الزائر.

القاعدة: `TRUST_CLOUDFLARE=true` فقط عندما يكون الأصل لا يقبل اتصالات إلا من Cloudflare (أو من شبكة Cloudflare الموثوقة). غيّرها مع تغيير البنية، وأعد اختبار `npm run test:security` بعد التغيير.


## V2 — قبل الإطلاق

1. `NEXT_PUBLIC_CONTACT_EMAIL` — الافتراضي في `.env.example` هو `contact.netbilahdoud@gmail.com`
   (بريد شغّال ومحوّل). تستخدمه صفحتا الخصوصية والشروط لطلبات الحذف.
2. `NEXT_PUBLIC_SITE_URL=https://netbilahdoud.us.ci` — يُستخدم في الروابط و`assertSameOrigin`،
   فلازم يطابق النطاق الفعلي وإلا رُفضت كل طلبات POST.
3. **Telegram Login** (اختياري):
   - `TELEGRAM_BOT_TOKEN` (من الخزنة، لا يوضع في git) و`NEXT_PUBLIC_TELEGRAM_BOT_USERNAME`.
   - في BotFather: `/setdomain` يجب أن يكون `netbilahdoud.us.ci`، وإلا رفض تيليجرام العودة إلى `/auth/telegram`.
   - `REQUIRE_TELEGRAM_LOGIN=true` يحوّل الدخول إلى إلزامي؛ الافتراضي `false` (اختياري).
   - بدون التوكن يختفي الزر ويعمل الموقع عادياً.
4. بعد كل ترحيل: `npm run db:setup` (migrate + constraints). الترحيلات الجديدة في V2 غير مدمّرة
   (أعمدة وفهارس فقط).
5. تشغيل الإنتاج: `output: standalone` — استخدم `node .next/standalone/server.js` وليس `next start`.
