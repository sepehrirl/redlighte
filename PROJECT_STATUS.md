# REDLIGHTE BUTY — وضعیت پروژه

آخرین به‌روزرسانی: 2026-12-08

## وضعیت فعلی

- Milestone: BUTY Foundation + Design System + App Shell اولیه
- Branch: `feat/buty-foundation`
- Pull Request: [#64 — feat(buty): establish authenticated BUTY foundation](https://github.com/sepehrirl/redlighte/pull/64)
- آخرین کد: `e52f58b2284c5d4501edc92292485fbd20a0a190`
- Production deploy: انجام نشده
- Merge: انجام نشده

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
- حالت تاریک بر اساس تنظیم سیستم، حالت روشن برای سیستم‌های روشن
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
- مقصدهای «ابزارها» و «کشف» در ناوبری صرفاً نمایشی/غیرفعال‌اند و route ندارند.
- هیچ تغییری در auth عمومی، secrets، Wrangler bindings، migrations، DNS یا محصولات دیگر انجام نشده است.

## تست و تأیید

- تست‌های موجود قبلی: 11 تست BUTY و 87 تست رگرسیون UI در CI قبلی موفق بوده‌اند.
- در این milestone تست‌های جدید برای app shell، دسترس‌پذیری پایه، توکن‌ها، breakpoint 320px و dark mode اضافه شده‌اند.
- اجرای CI برای commit `e52f58b2284c5d4501edc92292485fbd20a0a190` آغاز شده؛ نتیجه نهایی هنوز باید بررسی شود.
- تست دستی مرورگر، preview امن، نشست واقعی و درخواست زنده Workers AI هنوز انجام نشده‌اند.

## موارد بعدی

1. بررسی نتیجه کامل GitHub Actions و اصلاح هر شکست.
2. بازبینی واقعی در مرورگر در عرض‌های موبایل و دسکتاپ، حالت روشن و تاریک.
3. سنجش کنتراست رنگ‌ها و بررسی فونت assets قبل از تثبیت پالت/تایپوگرافی.
4. بهبود جزئیات UX براساس بازبینی؛ سپس ساخت قالب مشترک ابزارها.
5. توسعه ابزارهای متنی به‌صورت مرحله‌ای. Vision فقط پس از اثبات پشتیبانی تصویر و بررسی محدودیت/هزینه provider.

## محدوده و مجوز

تمام تغییرات این milestone فقط در فایل‌های BUTY و تست اختصاصی آن انجام می‌شوند. تغییر auth اصلی، صفحه اصلی Redlighte، CSS سراسری، Articles، Agents، Room، Game، Now، Vault، `redlighte-data`، تنظیمات عمومی Worker، secrets، DNS، merge و production deploy خارج از این مجوز هستند.
