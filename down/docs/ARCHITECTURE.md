# ARCHITECTURE — Redlighte Downloader

## جایگاه در سیستم
- Repository: `sepehrirl/redlighte`
- Public route: `/down`
- Frontend assets: `down/`
- Runtime: همان Cloudflare Worker موجود در `worker/index.js` و همان binding استاتیک `ASSETS`.
- هیچ Pages project یا hostname جدا برای Downloader ساخته نمی‌شود.

## مسیریابی
Worker مسیرهای `/down` و `/down/` را به `/down/index.html` نگاشت می‌کند. فایل‌های زیرمسیر از همان asset binding سرو می‌شوند. الگوهای `/down` و `/down/*` در `assets.run_worker_first` ثبت می‌شوند.

## احراز هویت
فرانت‌اند از same-origin endpoint موجود `GET /api/auth/me` استفاده می‌کند. APIهای Downloader در فاز backend باید نشست را در سمت Worker اعتبارسنجی کنند؛ اعتبارسنجی صرفاً در مرورگر کافی نیست. کد `worker/pulse-auth.js` تابع `getPulseSession` را دارد که نشست امضاشده Redlighte را با secret سمت سرور بررسی می‌کند؛ پیش از استفاده در API جدید، قرارداد دقیق session باید با تست بررسی شود.

## اجزای آتی backend
- `worker/downloader.js`: API و استخراج رسانه.
- `worker/downloader-queue.js`: هماهنگ‌کننده FIFO و lease سراسری با Durable Object مستقل.
- binding و migration جدید فقط هنگام پیاده‌سازی queue و پس از بررسی پیکربندی اضافه می‌شوند.
- metadata/history باید مرز داده اختصاصی داشته باشند؛ به `redlighte-data` و داده‌های فعلی کاربران دست زده نشود مگر با تصمیم صریح جداگانه.

## امنیت
فقط HTTP/HTTPS؛ مسدودسازی loopback، private، link-local، reserved و مقصدهای داخلی؛ بررسی DNS و هر redirect برای SSRF و DNS rebinding؛ عدم forward کردن cookie یا Authorization ردلایت به origin ثالث؛ عدم bypass کنترل‌های دسترسی سایت؛ عدم ثبت token، query حساس، cookie یا محتوای خصوصی در log.

## Streaming
انتقال باید stream واقعی باشد، نه buffer کامل فایل در حافظه. lease تا پایان واقعی انتقال نگه داشته شود و در پایان، خطا، لغو یا قطع اتصال آزاد شود. Range/Resume و محدودیت حجم/مدت تا زمان تست روی runtime واقعی تضمین نمی‌شوند.

## مرز تغییر
فقط `down/` و فایل‌های حداقلی routing/config/tests مربوط به این محصول تغییر می‌کنند. هیچ سرویس موجود یا محصول دیگر بازطراحی نمی‌شود.
