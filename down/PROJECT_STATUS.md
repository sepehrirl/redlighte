# Redlighte Downloader — وضعیت پروژه

- مخزن: `sepehrirl/redlighte`
- مسیر محصول: `/down`
- شاخه: `feat/redlighte-downloader-down-route`
- PR: #51، Draft و Merge نشده
- Production Deploy: انجام نشده

## تغییرات جدید این مرحله

- ساخت Worker خروجی جداگانه `redlighte-downloader-egress`.
- فعال‌کردن `global_fetch_strictly_public` فقط روی Worker خروجی، نه Worker اصلی ردلایت.
- انتقال fetch صفحه و فایل رسانه از Worker اصلی به Service Binding خروجی.
- غیرفعال‌کردن workers.dev و preview URL برای Worker خروجی؛ بدون route عمومی.
- اعتبارسنجی دوباره URL و DNS در Worker خروجی و رد IPهای خصوصی/رزروشده.
- اضافه‌کردن تست‌های URL/IP برای Worker خروجی و مرحله CI برای بررسی Binding و تنظیمات.

## مانع اول: DNS Rebinding / SSRF

این معماری سطح حمله را کم می‌کند و رفتار strict-public را از Worker اصلی جدا می‌کند. بااین‌حال Cloudflare این compatibility flag را API پین‌کردن IP معرفی نمی‌کند. DNS preflight و fetch همچنان دو مرحله‌اند. بنابراین تا تست Runtime روی Cloudflare و تأیید رفتار برای مقصدهای خصوصی/تغییر DNS، نمی‌توانیم ادعا کنیم DNS rebinding کاملاً بسته شده است.

## مانع دوم: سهمیه رایگان Workers

Cloudflare Free محدودیت ۱۰۰٬۰۰۰ درخواست روزانه را در سطح حساب اعمال می‌کند و تمام Workerهای حساب از همان سهمیه استفاده می‌کنند. شمارنده‌های Rate Limiting Cloudflare هم سراسری در کل شبکه نیستند؛ هر دیتاسنتر شمارنده‌های جداگانه دارد.

در نتیجه با کدنویسی داخل همین حساب Free راه تضمین‌شده‌ای برای جلوگیری از مصرف سهمیه توسط حمله توزیع‌شده وجود ندارد. محدودیت‌های WAF، IP، حساب و صف فقط احتمال سوءاستفاده را کم می‌کنند. حذف این سقف نیازمند Workers Paid است و تغییر Billing بدون تأیید صاحب حساب انجام نمی‌شود.

## ترتیب انتشار لازم

1. رفع اختلاف شاخه با main و گرفتن CI سبز روی آخرین commit.
2. Deploy Worker خروجی با `npx wrangler deploy --config down/egress.wrangler.jsonc`.
3. Deploy Worker اصلی با migration صف و Service Binding جدید.
4. تست واقعی signed-in، DNS/private destinations، قطع اتصال، چند کاربر و دانلود موبایل.
5. تصمیم صریح صاحب حساب درباره باقی‌ماندن روی Free یا ارتقای Workers.

## تصمیم فعلی

**هنوز Deploy عمومی نکن.** Worker خروجی و اتصال آن در شاخه آماده شده‌اند، اما تست Cloudflare Runtime و اجرای CI روی آخرین commit در دسترس نیست. سقف Free نیز با کد قابل حذف نیست.
