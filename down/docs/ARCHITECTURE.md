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
- مهلت انتقال ۱۵ دقیقه است و jobهای قدیمی‌تر از هفت روز در زمان ورود job جدید پاکسازی می‌شوند.
- history فقط برای کاربر صاحب job نمایش داده می‌شود.

## امنیت و محدودیت‌های نسخه اول
- فقط HTTP/HTTPS؛ URLهای دارای credential، IP literal، localhost و hostnameهای محلی رد می‌شوند.
- redirect خودکار عمداً غیرفعال است؛ مقصدهای redirect در نسخه اول دنبال نمی‌شوند.
- درخواست صفحه با محدودیت ۲ مگابایت و timeout انجام می‌شود.
- این پیاده‌سازی یک استخراج‌کننده عمومی HTML/metadata است، نه مرورگر headless؛ صفحه‌های JS-heavy و سرویس‌هایی که لینک رسانه را فقط بعد از اجرای اسکریپت می‌سازند ممکن است پشتیبانی نشوند.
- بررسی URL و رد IP literal دفاع اولیه است؛ DNS rebinding را به‌تنهایی به‌صورت رمزنگاری‌شده pin نمی‌کند. پیش از انتشار عمومی، کنترل egress/DNS و آزمون SSRF روی runtime واقعی باید تکمیل شود.
- DRM، CAPTCHA، paywall، ورود اجباری یا کنترل دسترسی دور زده نمی‌شوند.
- HLS/DASH، انتخاب کیفیت تطبیقی، Range/Resume و transcoding هنوز تضمین نشده‌اند.
- هیچ فایل دائمی در R2 ذخیره نمی‌شود.

## وضعیت
Milestone backend اولیه: API نشست‌محور، استخراج‌کننده HTML/metadata، صف FIFO با Durable Object، stream مستقیم، تاریخچه محدود کاربر و UI متصل شده‌اند. هنوز نیازمند تست واقعی Cloudflare Preview، بررسی SSRF/DNS، تست قطع اتصال/قفل و بررسی browser flow است؛ تا آن زمان production-ready اعلام نمی‌شود.
