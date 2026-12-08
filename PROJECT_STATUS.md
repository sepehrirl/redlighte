# REDLIGHTE BUTY — وضعیت پروژه

آخرین به‌روزرسانی: 2026-12-08

## وضعیت فعلی

- Milestone: BUTY Foundation / نخستین برش قابل اجرا
- Branch: `feat/buty-foundation`
- Pull Request: [#64 — feat(buty): establish authenticated BUTY foundation](https://github.com/sepehrirl/redlighte/pull/64)
- Base: `main` در commit `420df9cf8b8f0543e43f9e9a7af37e290b3e6424`
- Production deploy: انجام نشده
- Merge: انجام نشده

## تحویل‌های این مرحله

- صفحه فارسی و واکنش‌گرای `/buty/`
- طراحی اختصاصی صورتی/بنفش/سفید با CSS namespaced
- بررسی نشست از مسیر موجود `/api/auth/me`
- استفاده از نشست موجود Redlighte؛ بدون حساب مستقل
- API مستقل `POST /api/buty/chat`
- استفاده از binding موجود Cloudflare Workers AI و مدل فعلی GLM-4.7 Flash
- محدودیت طول پیام و پاسخ‌های کنترل‌شده برای خطاها
- timeout نودثانیه‌ای در رابط برای جلوگیری از انتظار نامحدود
- دستورالعمل پاسخ‌گویی محترمانه، غیرقضاوتی و غیرتشخیصی در prompt
- تست‌های API و route/UI برای BUTY

## تصمیم‌های آگاهانه

- تاریخچه چت در این milestone ذخیره نمی‌شود.
- آپلود و تحلیل تصویر هنوز فعال نیست.
- تولید تصویر و provider پولی اضافه نشده است.
- حافظه و Collections هنوز فعال نیستند.
- هیچ تغییری در auth عمومی، secrets، Wrangler bindings، migrations یا DNS ایجاد نشده است.

## شواهد تست

آخرین اجرای CI پس از افزودن timeout و بررسی syntax رابط:
- GitHub Actions — [Redlighte Worker Validation](https://github.com/sepehrirl/redlighte/actions/runs/48120438977): موفق
- GitHub Actions — [Redlighte Messenger Validation](https://github.com/sepehrirl/redlighte/actions/runs/48120438865): موفق
- تست‌های اختصاصی BUTY: 11 مورد، همگی موفق
- تست‌های رگرسیون UI موجود: 87 مورد، همگی موفق
- سایر تست‌های Worker و سرویس‌های موجود: همگی موفق
- نتیجه کل workflowها: سبز؛ هیچ تست شکست‌خورده‌ای در اجرای نهایی ثبت نشد.

در اجرای نهایی، 11 تست اختصاصی BUTY و 87 تست رگرسیون UI، به‌علاوه تست‌های موجود Worker و سرویس‌ها، همگی موفق بودند. این شواهد مربوط به CI است؛ تست دستی مرورگر و اتصال زنده به سرویس AI هنوز انجام نشده است.

## موارد هنوز تأییدنشده

- اجرای واقعی در مرورگر و بررسی ظاهری موبایل/دسکتاپ
- تست با نشست واقعی حساب کاربر
- تست درخواست واقعی به Workers AI در محیط Cloudflare
- تست عملکرد و محدودیت نرخ در محیط واقعی
- تست دستی دسترس‌پذیری و رفتار خطا در مرورگر

## گام بعدی

1. بازبینی UI در preview امن و بدون انتشار production.
2. اجرای تست دستی با حساب آزمایشی/مجاز.
3. ثبت پذیرش مالک برای پایان Milestone 1.
4. سپس برنامه‌ریزی Milestone بعدی؛ Vision فقط پس از اثبات پشتیبانی تصویر و بررسی محدودیت/هزینه provider.
