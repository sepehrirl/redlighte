# REDLIGHTE BUTY — وضعیت پروژه

آخرین به‌روزرسانی: 2026-12-08

## وضعیت فعلی

- Milestone: BUTY Foundation + Design System + App Shell اولیه
- Branch: `feat/buty-foundation`
- Pull Request: [#64 — feat(buty): establish authenticated BUTY foundation](https://github.com/sepehrirl/redlighte/pull/64)
- آخرین commit کد: `e52f58b2284c5d4501edc92292485fbd20a0a190`
- آخرین commit تست‌ها: `ac73d874a1c74bec54ea69ff45168a475688b668`
- Production deploy: انجام نشده
- Merge: انجام نشده؛ PR همچنان Draft است.

## پیاده‌سازی موجود

### Foundation
- صفحه فارسی و واکنش‌گرای `/buty/`
- استفاده از نشست موجود Redlighte؛ بدون حساب مستقل
- API مستقل `POST /api/buty/chat` با احراز هویت سمت سرور
- استفاده از binding موجود Cloudflare Workers AI و مدل فعلی GLM-4.7 Flash
- محدودیت طول پیام، خطاهای کنترل‌شده و timeout نودثانیه‌ای
- پاسخ‌گویی غیرقضاوتی و غیرتشخیصی در prompt

### Design System و App Shell — پیاده‌سازی اولیه انجام شد
- توکن‌های namespaced برای رنگ، تایپوگرافی، فاصله، radius، سایه و motion در `buty/buty.css`
- بازطراحی CSS فعلی BUTY بر پایه توکن‌های معنایی؛ بدون تغییر CSS عمومی Redlighte
- پوسته صفحه با هدر و ناوبری دسکتاپ
- ناوبری پایین صفحه برای موبایل با درنظرگرفتن safe-area
- لینک پرش به محتوای اصلی، focus-visible، landmarkهای معنایی و وضعیت فعال صفحه
- مقصدهای ابزارها و کشف فعلاً غیرفعال و با برچسب «به‌زودی»؛ هیچ مسیر جعلی ساخته نشده
- حالت تاریک بر اساس تنظیم سیستم و حالت روشن برای سیستم‌های روشن
- breakpointهای موبایل/تبلت/دسکتاپ و پوشش عرض 320px
- رعایت prefers-reduced-motion و استفاده از ویژگی‌های منطقی CSS برای RTL
- نسخه‌بندی URL فایل‌های CSS/JS برای جلوگیری از cache قدیمی

## اسناد محصول، UX و طراحی

- [نقشه جامع محصول BUTY](BUTY_PRODUCT_BLUEPRINT.fa.md)
- [معماری تجربه کاربری و نقشه صفحات](BUTY_UX_INFORMATION_ARCHITECTURE.fa.md)
- [سیستم طراحی BUTY](BUTY_DESIGN_SYSTEM.fa.md)

توکن‌های رنگ، breakpointها و فونت تا زمان بررسی preview و اندازه‌گیری کنتراست، مقادیر اولیه‌اند و نهایی تلقی نمی‌شوند.

## محدودیت‌های فعلی

- تاریخچه چت ذخیره دائمی نمی‌شود.
- آپلود و تحلیل تصویر فعال نیست.
- تولید تصویر و provider پولی اضافه نشده است.
- حافظه، Collections، کاتالوگ، رزرو، جامعه و مدیریت پیاده‌سازی نشده‌اند.
- مقصدهای «ابزارها» و «کشف» در ناوبری صرفاً غیرفعال‌اند و route ندارند.
- هیچ تغییری در auth عمومی، secrets، Wrangler bindings، migrations، DNS یا محصولات دیگر انجام نشده است.

## تست و تأیید

آخرین اجرای کامل CI برای commit تست `ac73d874a1c74bec54ea69ff45168a475688b668` موفق بود:
- [Redlighte Worker Validation](https://github.com/sepehrirl/redlighte/actions/runs/48127846397): موفق
- [Redlighte Messenger Validation](https://github.com/sepehrirl/redlighte/actions/runs/48127846773): موفق
- تست‌های BUTY API: 11/11 موفق
- تست‌های BUTY routing/UI: 6/6 موفق
- تست‌های رگرسیون UI موجود: 89/89 موفق
- تست‌های دیگر Worker و سرویس‌ها در workflow: موفق

تست دستی مرورگر، preview امن، نشست واقعی و درخواست زنده Workers AI هنوز انجام نشده‌اند؛ بنابراین تأیید بصری یا پذیرش production اعلام نمی‌شود.

## موارد بعدی

1. اجرای preview امن و بازبینی واقعی در مرورگر در عرض‌های موبایل و دسکتاپ، حالت روشن و تاریک.
2. سنجش کنتراست رنگ‌ها و بررسی فونت assets قبل از تثبیت پالت/تایپوگرافی.
3. بهبود جزئیات UX براساس بازبینی؛ سپس ساخت قالب مشترک ابزارها.
4. توسعه ابزارهای متنی به‌صورت مرحله‌ای. Vision فقط پس از اثبات پشتیبانی تصویر و بررسی محدودیت/هزینه provider.

## مرحله ۱ — استودیوهای روزمره (در حال پیاده‌سازی)

- شاخه: `feat/buty-daily-studio`
- Pull Request: [#65 — feat(buty): build daily beauty studios](https://github.com/sepehrirl/redlighte/pull/65)
- چت چندمرحله‌ای با تاریخچه موقت در حافظه مرورگر؛ بدون ذخیره‌سازی دائمی.
- شش حالت متنی تخصصی Makeup، Nails، Skin Care، Hair، Style & Color و Fragrance در API با اعتبارسنجی سمت سرور.
- پنل راهنمای هر استودیو با ورودی اختیاری و prompt اختصاصی؛ کارت‌های هر شش استودیو فعال‌اند.
- شروع گفت‌وگوی تازه، تلاش مجدد برای خطا و کپی پاسخ.
- فضای شخصی My BUTY با ذخیره‌سازی محلیِ کاملاً اختیاری برای ترجیحات غیرحساس و ایده‌های منتخب؛ خروجی JSON و حذف داده‌ها در اختیار کاربر است. تاریخچه چت ذخیره نمی‌شود.
- پاک‌سازی زمینه گفتگو هنگام انقضای نشست.
- محدودیت متن: حداکثر ۱۶ پیام اخیر، ۶۰۰۰ نویسه برای هر پیام و ۱۸۰۰۰ نویسه برای مجموع زمینه.
- این مرحله همچنان متن‌محور است؛ Vision، تولید تصویر، تاریخچه دائمی، حافظه، کاتالوگ و رزرو هنوز فعال نیستند.
- تست‌های جدید API و UI نوشته شده‌اند؛ اجرای نهایی CI و بازبینی مرورگری این مرحله هنوز در انتظار است.

## محدوده و مجوز

تمام تغییرات این milestone فقط در فایل‌های BUTY و تست اختصاصی آن انجام می‌شوند. تغییر auth اصلی، صفحه اصلی Redlighte، CSS سراسری، Articles، Agents، Room، Game، Now، Vault، `redlighte-data`، تنظیمات عمومی Worker، secrets، DNS، merge و production deploy خارج از این مجوز هستند.
