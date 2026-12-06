# ARCHITECTURE — Redlighte Downloader

## جایگاه در سیستم
- Repository: `sepehrirl/redlighte`
- Public route: `/down`
- Frontend assets: `down/`
- Runtime: همان Cloudflare Worker موجود در `worker/index.js` و همان binding استاتیک `ASSETS`.
- هیچ Pages project یا hostname جدا برای Downloader ساخته نمی‌شود.

## مسیریابی و احراز هویت
- رابط از مسیر `/down` ارائه می‌شود.
- APIها زیر `/api/downloader/*` هستند و قبل از هر عملیات، نشست امضاشده موجود با `getPulseSession` در سمت Worker بررسی می‌شود.
- هیچ کوکی یا Authorization ردلایت به سایت مقصد ارسال نمی‌شود.

## اجزای backend
- `worker/downloader.js`: اعتبارسنجی اولیه URL، واکشی محدود صفحه، استخراج metadata و عناصر HTML، API و stream رسانه.
- `DownloaderQueueDurableObject`: صف FIFO جهانی، ذخیره jobها و نگهداری قفل انتقال فعال.
- Binding جدید `DOWNLOAD_QUEUE` و migration مستقل `v5-downloader-queue` اضافه شده‌اند.
- تاریخچه jobها در storage همان Durable Object و به تفکیک username نگهداری می‌شود؛ داده‌های Messenger، Articles و redlighte-data تغییر نمی‌کنند.

## API
- `POST /api/downloader/inspect`: بررسی URL و برگرداندن رسانه‌های مستقیم قابل‌تشخیص.
- `POST /api/downloader/jobs`: افزودن یک رسانه به صف جهانی.
- `GET /api/downloader/queue`: وضعیت صف و تاریخچه محدود به حساب فعلی.
- `GET /api/downloader/jobs/:id`: وضعیت job متعلق به کاربر.
- `POST /api/downloader/jobs/:id/cancel`: لغو job منتظر.
- `GET /api/downloader/jobs/:id/download`: دریافت نوبت و انتقال stream.

## صف و انتقال
- صف در یک Durable Object با شناسه ثابت global نگهداری می‌شود.
- فقط اولین job منتظر می‌تواند قفل انتقال را بگیرد؛ jobهای بعدی پاسخ انتظار دریافت می‌کنند.
- قفل در طول pipe شدن body نگه داشته می‌شود و در پایان، خطا یا قطع انتقال آزاد می‌شود.
- stream به صورت مستقیم از origin به مرورگر عبور می‌کند؛ فایل کامل در حافظه Worker ذخیره نمی‌شود.
- سقف هر انتقال ۵۱۲ MiB، سهمیه روزانه هر حساب ۱ GiB و سهمیه روزانه هر IP (مشترک بین حساب‌ها) ۵ GiB است؛ پیشرفت هر ۳۲ MiB در storage ثبت می‌شود.
- مهلت کلی انتقال ۱۵ دقیقه و مهلت بی‌فعالیتی ۳۰ ثانیه است.
- هر حساب حداکثر ۲ job منتظر/فعال و هر IP حداکثر ۵ job منتظر/فعال دارد؛ سقف سراسری ۱۰۰ job است. URL تکراری همان حساب در صف، job جدید ایجاد نمی‌کند. jobهای منتظر پس از ۶ ساعت منقضی می‌شوند؛ تاریخچه به ۵۰ مورد برای هر حساب و ۱۰۰۰ مورد در کل محدود است.
- history فقط برای کاربر صاحب job نمایش داده می‌شود. رابط وضعیت صف را هر ۱۰ ثانیه یک‌بار به‌روزرسانی می‌کند تا polling فشار اضافی روی Durable Object ایجاد نکند.

## امنیت و محدودیت‌های نسخه اول
- فقط HTTP/HTTPS؛ URLهای دارای credential، IP literal، localhost و hostnameهای محلی رد می‌شوند.
- redirect خودکار عمداً غیرفعال است؛ مقصدهای redirect در نسخه اول دنبال نمی‌شوند.
- درخواست صفحه با محدودیت ۱ مگابایت و timeout دوازده‌ثانیه‌ای انجام می‌شود؛ حداکثر ۳۰ رسانه از هر صفحه برگردانده می‌شود.
- بررسی هم‌زمان لینک‌ها به سه مورد سراسری، یک مورد برای هر حساب و یک مورد برای هر IP محدود است.
- برای هر حساب، IP و کل سامانه rate limit سخت در Durable Object وجود دارد؛ Worker Rate Limiting و یک قانون WAF محدود به `/api/downloader/*` نیز burst را در لبه کاهش می‌دهند.
- این پیاده‌سازی یک استخراج‌کننده عمومی HTML/metadata است، نه مرورگر headless؛ صفحه‌های JS-heavy و سرویس‌هایی که لینک رسانه را فقط بعد از اجرای اسکریپت می‌سازند ممکن است پشتیبانی نشوند.
- بررسی DNS و رد IPهای خصوصی/رزروشده دفاع اولیه است؛ DNS rebinding را به‌تنهایی pin نمی‌کند. کنترل egress/DNS و آزمون SSRF روی runtime واقعی پیش‌شرط انتشار عمومی است.
- DRM، CAPTCHA، paywall، ورود اجباری یا کنترل دسترسی دور زده نمی‌شوند.
- HLS/DASH، انتخاب کیفیت تطبیقی، Range/Resume و transcoding هنوز تضمین نشده‌اند.
- هیچ فایل دائمی در R2 ذخیره نمی‌شود.

## وضعیت
Backend و لایه‌های اولیه ضدسوءاستفاده پیاده‌سازی شده‌اند. ممیزی جزئی در `down/docs/SECURITY_AUDIT.md` قرار دارد. هنوز تست واقعی Cloudflare Preview، بررسی کامل DNS rebinding، تست فشار چند IP، تست قطع اتصال و browser flow باقی مانده‌اند؛ تا آن زمان production-ready اعلام نمی‌شود.
