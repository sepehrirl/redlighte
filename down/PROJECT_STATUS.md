# Redlighte Downloader — وضعیت پروژه

- مخزن: `sepehrirl/redlighte`
- مسیر محصول: `https://redlighte.ir/down`
- شاخه نهایی: `main`
- PR: #51، Merge شده
- Commit انتشار: `f1bfb1bea7dde92e1c32fa210c033e7295e370b9`

## وضعیت انتشار

**منتشر شده**

- Worker اصلی `redlighte` با نسخه `1047` فعال است و ۱۰۰٪ ترافیک را دریافت می‌کند.
- شناسه نسخه: `ae2ed8d5-2738-428d-bbe2-fe1f5520ce5c`
- شناسه Deployment: `5d6c851b-4b2d-40b4-8196-9b2c46abaf2f`
- مهاجرت Durable Object با برچسب `v5-downloader-queue` ثبت شده و namespace صف ساخته شده است.
- Service Binding با نام `DOWNLOADER_EGRESS` به Worker خروجی متصل است.
- Rate Limitهای کاربر و IP روی Worker اصلی فعال‌اند.
- صفحه و فایل‌های PWA مسیر `/down` از ماژول Worker پاسخ داده می‌شوند؛ assetهای قبلی سایت حفظ شده‌اند.
- Worker خروجی `redlighte-downloader-egress` با `global_fetch_strictly_public` فعال است و workers.dev، preview URL و route عمومی ندارد.
- GitHub Actions روی commit نهایی، Worker Validation و Messenger Validation را با موفقیت گذرانده‌اند.

## تغییرات اصلی

- استخراج رسانه‌های تصویری و ویدیوییِ مستقیماً قابل‌دسترسی از HTML و metadata.
- صف FIFO سراسری با یک انتقال فعال، تاریخچه خصوصی، لغو، محدودیت حجم و سهمیه.
- استفاده از حساب فعلی Redlighte؛ مهمان‌ها باید ابتدا وارد حساب شوند.
- محافظت‌های CSRF، اعتبارسنجی URL، محدودیت نرخ، کنترل اندازه و timeout.
- درخواست‌های خروجی فقط از Service Binding ایزوله عبور می‌کنند.

## محدودیت امنیتی مهم: DNS Rebinding / SSRF

این معماری سطح حمله را کم می‌کند، اما DNS rebinding کاملاً بسته‌شده فرض نمی‌شود. Cloudflare پرچم `global_fetch_strictly_public` را API پین‌کردن IP معرفی نمی‌کند و DNS preflight و fetch دو مرحله جدا هستند. تا زمان تست runtime روی مقصدهای خصوصی و تغییر DNS، نباید ادعای «IP pinning» یا بسته‌شدن قطعی DNS rebinding مطرح شود.

## محدودیت Cloudflare Free

Cloudflare Free سقف ۱۰۰٬۰۰۰ درخواست روزانه را در سطح حساب اعمال می‌کند و همه Workerهای حساب از همان سهمیه استفاده می‌کنند. محدودیت‌های برنامه و WAF احتمال سوءاستفاده را کم می‌کنند، اما در برابر حمله توزیع‌شده تضمین سراسری نمی‌دهند. ارتقای Workers Paid نیازمند تأیید صاحب حساب است؛ هیچ تغییر Billing انجام نشده است.

## بررسی‌های باقی‌مانده پس از انتشار

- تست signed-in واقعی با حساب Redlighte.
- تست چند کاربر هم‌زمان و ترتیب FIFO.
- تست لغو و قطع اتصال هنگام انتقال و بازیابی پس از restart شدن Durable Object.
- تست runtime برای مقصد خصوصی، redirect و سناریوهای تغییر DNS.
- تست نصب PWA و دانلود روی موبایل.

## مرزهای محصول

- فقط رسانه‌هایی که مستقیماً و با مجوز قابل‌دسترسی‌اند.
- هیچ bypass برای DRM، CAPTCHA، paywall، login یا access control وجود ندارد.
- استخراج سایت‌های JavaScript-heavy، انتخاب کیفیت HLS/DASH، transcoding و دانلود resumable تضمین نمی‌شود.

## هسته بومی در حال توسعه — PR #52

این بخش روی شاخه feat/downloader-native-engine توسعه داده می‌شود و هنوز وارد main یا انتشار Production نشده است.

- هسته ماژولار TypeScript و رجیستری انتخاب Extractor اضافه شده‌اند.
- Extractor عمومی HTML5 اکنون از طریق رجیستری اجرا می‌شود و ترتیب attributeها، مسیرهای نسبی، src و data-src را بررسی می‌کند.
- HLS parser اکنون master/media playlist را تحلیل می‌کند: کیفیت و bandwidth variantها، مدت و تعداد segmentها، VOD/live، کلیدهای رمزگذاری، initialization map، byte-range، alternate rendition، discontinuity و Low-Latency HLS را تشخیص می‌دهد. URL تمام resourceها با سیاست ایمنی caller بررسی می‌شود؛ manifest حداکثر ۲ MiB، ۲۰٬۰۰۰ خط و ۹٬۰۰۰ segment پذیرفته می‌شود.
- انتقال واقعی HLS برای زیرمجموعه‌ای محدود اضافه شده: فقط Media Playlist از نوع VOD، بدون رمزگذاری/DRM، با قطعه‌های مستقیم `.ts`، بدون discontinuity/alternate rendition/byte-range/init map/Low-Latency، حداکثر ۳۲ قطعه و ۵ دقیقه. قطعه‌ها به‌ترتیب و به‌صورت streaming منتقل می‌شوند؛ کل خروجی در حافظه جمع نمی‌شود.
- سقف مجموع انتقال HLS برابر ۱۲۸ MiB است تا تعداد درخواست‌های بیرونی و checkpointها در محدوده Worker Free باقی بماند. خروجی با پسوند `.ts` تحویل می‌شود؛ MP4 remux/merge انجام نمی‌شود. Master Playlist فعلاً فقط تحلیل می‌شود و انتخاب کیفیت/variant هنوز در مرحله بعد است.
- تست‌های HTML5، رجیستری، YouTube و Instagram به Worker Validation اضافه شده‌اند؛ Worker Validation روی commit `68311e5f33ca2b96f8f9b490415796de131f8fa0` با موفقیت کامل شد؛ تست‌های انتقال ترتیبی قطعه‌ها، سقف بایت، رد پاسخ partial، پاسخ ناموفق segment، محدودیت تعداد/مدت و سایر تست‌های Downloader در CI سبز هستند.
- Extractor اولیه YouTube اضافه شده و فقط فرمت‌های ویدیویی مستقیم و muxed را که در پاسخ عمومی صفحه موجود باشند فهرست می‌کند؛ فرمت‌های cipher، adaptive-only، DRM یا نیازمند ورود عمداً پشتیبانی نمی‌شوند. تست‌ها از fixture کنترل‌شده استفاده می‌کنند و هنوز تست end-to-end با YouTube زنده انجام نشده است. این محدودیت به این معناست که بسیاری از ویدیوهای YouTube هنوز قابل دانلود نیستند.
- Extractor اولیه Instagram اضافه شده و URLهای مستقیم عمومی در Open Graph/Twitter metadata و HTML5 source را می‌خواند؛ اگر لینک رسانه افشا نشود، پیام عدم پشتیبانی می‌دهد. صفحه‌های نیازمند JavaScript یا دسترسی اختصاصی همچنان پشتیبانی نمی‌شوند.
- این پیاده‌سازی جایگزین کامل yt-dlp نیست و هیچ ادعای پشتیبانی از همه سایت‌ها ندارد.


## انتخاب کیفیت HLS — منتشر شده در PR #52

- فهرست Master حداکثر ۱۲ variant را می‌پذیرد و کیفیت/پهنای‌باند را به رابط کاربری می‌دهد.
- رابط کاربری برای variantهای مجاز دکمهٔ انتخاب کیفیت نشان می‌دهد.
- هنگام افزودن به صف، سرور Master Playlist را دوباره دریافت می‌کند، URL انتخابی را با variantهای همان فهرست تطبیق می‌دهد و Media Playlist آن کیفیت را دوباره تحلیل می‌کند.
- فقط variantهای بدون رمزگذاری و بدون ساختارهای جانبی/alternate rendition که با انتقال محدود MPEG-TS VOD سازگار باشند پذیرفته می‌شوند.
- این انتخاب کیفیت، تبدیل به MP4 یا پشتیبانی از صدای جداگانه را اضافه نمی‌کند.
- PR #52 با commit ادغام `62098bffca9056b1d32a178b63c6daeab7ef5208` در `main` ادغام شد.
- GitHub Actions Worker Validation روی commit ادغام با موفقیت گذشت (Run ID: `47716241989`).
- Worker اصلی `redlighte` با نسخهٔ `1086` و Version ID `2c5fb164-7a3f-492f-97bd-e588f339a041` منتشر شد.
- Deployment ID: `7e17f8cf-70b0-46ed-8f43-125cceea3d00`؛ Cloudflare گزارش می‌کند ۱۰۰٪ ترافیک به این نسخه هدایت می‌شود. نسخهٔ 1086 پس از ادغام PR #52 از طریق انتشار خودکار main فعال شد؛ نسخهٔ 1084 انتشار دستی اولیهٔ همان کد بود.
- نسخهٔ منتشرشده bindingهای فعلی `ARTICLES_DB`، `MESSENGER_DB`، `DOWNLOAD_QUEUE`، `DOWNLOADER_EGRESS`، rate limiterها و مسیرهای asset شامل `/down` را حفظ می‌کند.
- بررسی HTTP زندهٔ صفحه از محیط اجرای فعلی ممکن نشد؛ بنابراین فعال‌بودن deployment از Cloudflare تأیید شده، اما تست مرورگر/کاربر واردشده هنوز باید انجام شود.
