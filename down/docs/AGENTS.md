# AGENTS — قوانین توسعه Downloader

## محدوده
محصول در همان ریپوی `sepehrirl/redlighte` و مسیر عمومی `/down` قرار دارد. مخزن جدا و زیردامنه جدا ممنوع است.

## اسناد
پیش از هر task این اسناد را بخوان: `down/README.md`، `down/docs/PRODUCT.md`، `down/docs/ARCHITECTURE.md`، `down/docs/ACCEPTANCE.md` و این فایل.

## قوانین
- فقط فایل‌های `down/**` و حداقل فایل‌های integration ضروری را تغییر بده.
- ساختار HTML/CSS/JS ساده فعلی ریپو را حفظ کن؛ framework یا dependency جدید بدون دلیل اضافه نکن.
- از نشست موجود Redlighte استفاده کن؛ auth جدید نساز.
- به `redlighte-data`، حساب‌ها، داده‌های فعلی، سایر محصولات و تنظیمات نامرتبط دست نزن.
- قبل از تغییر Worker یا Wrangler، فایل کامل را بررسی کن و diff کوچک نگه دار.
- هر API باید سمت سرور احراز هویت و مالکیت job را بررسی کند.
- SSRF protection، redirect validation و rate limits اجباری‌اند.
- DRM/CAPTCHA/paywall/login/access control را دور نزن.
- کیفیت ساختگی، دانلود نامحدود یا پشتیبانی تمام سایت‌ها را ادعا نکن.
- فایل کامل را در حافظه Worker buffer نکن و secretها را در کد یا log قرار نده.

## تست
تست‌های موجود با Node built-in test runner اجرا می‌شوند؛ فرمان دقیق را از workflow موجود بررسی کن. برای فایل‌های Worker از `node --input-type=module --check` استفاده کن. برای UI، route، auth gate و محدودیت‌های امنیتی تست اضافه کن.

## توقف اجباری
برای secret واقعی، تغییر auth/session، تغییر داده کاربر، سرویس پولی، migration مخرب، DNS، binding production یا deploy تولیدی توقف کن و مجوز بگیر.

## تکمیل task
تغییرات، فایل‌ها، تست‌های اجراشده و نتیجه واقعی، موارد تست‌نشده، محدودیت‌ها و task بعدی را گزارش کن. بعد از هر milestone معنادار `down/PROJECT_STATUS.md` را به‌روز کن.
