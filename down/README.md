# Redlighte Downloader

Redlighte Downloader داخل همان مخزن `sepehrirl/redlighte` و در مسیر عمومی `https://redlighte.ir/down` منتشر شده است. این محصول از نشست حساب فعلی Redlighte استفاده می‌کند و برای کاربران واردشده طراحی شده است.

## وضعیت انتشار

- PR #51 در `main` ادغام شده است.
- Worker اصلی `redlighte` در نسخه 1047 فعال است.
- Deployment فعال: `5d6c851b-4b2d-40b4-8196-9b2c46abaf2f`
- Worker خروجی `redlighte-downloader-egress` ابتدا مستقر شده و فقط از طریق Service Binding قابل‌دسترسی است.
- مهاجرت صف Durable Object با برچسب `v5-downloader-queue` اعمال شده است.
- تست‌های GitHub Actions روی commit انتشار موفق بوده‌اند.

## قابلیت‌ها

- بررسی URL و کشف رسانه‌های تصویری و ویدیوییِ قابل‌دسترسی از HTML و metadata.
- صف FIFO سراسری با یک انتقال فعال.
- انتقال مستقیم، محدودیت اندازه و سهمیه، لغو، timeout و تاریخچه خصوصی.
- محدودیت‌های نرخ در سطح حساب، IP و کل صف.
- استفاده از نشست حساب Redlighte؛ مهمان‌ها به صفحه ورود هدایت می‌شوند.
- رابط فارسی، واکنش‌گرا و PWA.

## مرز امنیتی

تمام fetchهای URLهای ورودی از Worker خروجی مجزا عبور می‌کنند. این Worker از `global_fetch_strictly_public` استفاده می‌کند، اما این قابلیت API پین‌کردن IP نیست. DNS پیش از fetch بررسی می‌شود ولی بین بررسی DNS و اتصال شبکه فاصله زمانی وجود دارد. بنابراین DNS rebinding هنوز به‌عنوان یک ریسک runtime کاملاً بسته‌شده اعلام نمی‌شود.

هیچ DRM، CAPTCHA، paywall، login یا access-control bypass پیاده‌سازی نشده است. سایت‌های JavaScript-heavy، انتخاب کیفیت HLS/DASH، transcoding و دانلود resumable تضمین نمی‌شوند.

## محدودیت سهمیه

Cloudflare Workers Free سقف ۱۰۰٬۰۰۰ درخواست روزانه در سطح حساب دارد. تمام Workerهای حساب از این سقف مشترک استفاده می‌کنند و rate-limitهای Cloudflare سراسری در کل دیتاسنترها نیستند. محدودیت‌های برنامه و WAF احتمال سوءاستفاده را کاهش می‌دهند، اما تضمین کامل در برابر حمله توزیع‌شده نمی‌دهند. تغییر به Workers Paid نیازمند تأیید صاحب حساب است و در این انتشار هیچ تغییری در Billing انجام نشده است.

## بررسی‌های پس از انتشار

تست‌های عملی signed-in، صف چندکاربره، قطع اتصال، بازیابی Durable Object، سناریوهای DNS/private destination و نصب PWA روی موبایل همچنان باید در محیط واقعی تکمیل شوند.


## هسته بومی در حال توسعه

توسعه در PR #52 و شاخه `feat/downloader-native-engine` انجام می‌شود؛ این بخش هنوز در `main` ادغام نشده است.

- Extractorهای TypeScript برای HTML5، YouTube محدود و Instagram محدود.
- HLS master/media manifest analyzer با کنترل URL و شناسایی ساختارهای رمزگذاری‌شده و پیچیده.
- انتقال ترتیبی HLS برای VOD ساده و بدون رمزگذاری با segmentهای MPEG-TS فعال است: حداکثر ۳۲ قطعه، ۵ دقیقه و ۱۲۸ MiB؛ خروجی `.ts` است، نه MP4.
- HLS master playlist، live، encrypted/DRM، fMP4، byte-range، alternate audio/rendition، discontinuity و Low-Latency فعلاً قابل انتقال نیستند.
- تست‌های پلتفرم با fixture کنترل‌شده هستند؛ تست زنده و end-to-end با YouTube/Instagram انجام نشده است.
- این موتور جایگزین کامل yt-dlp نیست و از DRM، CAPTCHA، paywall، ورود یا کنترل دسترسی عبور نمی‌کند.


## انتخاب کیفیت HLS

در فهرست‌های چندکیفیتی HLS، ردلایت حداکثر ۱۲ variant را تحلیل می‌کند و گزینه‌های کیفیت را در رابط کاربری نشان می‌دهد. انتخاب کاربر پیش از ورود به صف، سمت سرور دوباره با فهرست اصلی تطبیق داده می‌شود و playlist کیفیت انتخاب‌شده نیز از نظر انتقال امن بررسی می‌شود.

این مرحله فقط variantهایی را می‌پذیرد که به صدای جداگانه یا ساختارهای پشتیبانی‌نشده نیاز نداشته باشند و playlist نهایی همچنان در محدودهٔ VOD سادهٔ MPEG-TS باشد. رمزگذاری/DRM، Live، صدای جداگانه، fMP4، byte-range و موارد پیچیده همچنان پشتیبانی نمی‌شوند.
