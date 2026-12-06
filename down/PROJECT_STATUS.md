# Redlighte Downloader — وضعیت پروژه

- Repository: `sepehrirl/redlighte`
- Public route: `https://redlighte.ir/down`
- Branch: `feat/redlighte-downloader-down-route`
- Pull request: #51 (Draft; not merged)
- Production deployment: not performed

## پیاده‌سازی شاخه

- رابط فارسی، واکنش‌گرا و PWA در `down/`.
- مسیر `/down` و APIهای `/api/downloader/*` در Worker فعلی.
- استفاده از نشست امضاشده حساب فعلی Redlighte.
- استخراج محدود رسانه‌های مستقیم از HTML و متادیتا.
- صف FIFO سراسری با Durable Object و فقط یک انتقال فعال.
- انتقال جریانی، سهمیه حساب/IP، checkpoint، timeout و آزادسازی قفل.
- تاریخچه خصوصی هر حساب، لغو job منتظر و جلوگیری از enqueue تکراری.
- محدودیت درخواست در سطح حساب، IP و کل صف، به‌علاوه قانون WAF مخصوص Downloader.
- بررسی Content-Length و قطع upstream هنگام قطع اتصال کاربر.
- ۳۳ تست Downloader در شاخه.

## یافته‌های مهم ممیزی

1. DNS preflight آدرس IP مقصد را به socket نهایی pin نمی‌کند؛ DNS rebinding/SSRF هنوز کاملاً بسته نشده است. برای انتشار عمومی به controlled egress یا DNS-pinning واقعی نیاز است.
2. درخواست‌های Worker از سهمیه روزانه ۱۰۰٬۰۰۰ درخواست پلن Free در سطح حساب مشترک استفاده می‌کنند؛ حمله توزیع‌شده می‌تواند روی سرویس‌های دیگر همان حساب نیز اثر بگذارد.
3. Worker اصلی در Cloudflare هنوز Bindingهای `DOWNLOAD_QUEUE` و دو Worker Rate Limiter را ندارد. مهاجرت Durable Object جدید هم باید با `wrangler deploy` اعمال شود؛ آپلود نسخه‌ای به‌تنهایی این migration را اعمال نمی‌کند.
4. Cloudflare Preview، ورود واقعی، انتقال واقعی، قطع اتصال، بازیابی DO و تست موبایل هنوز تأیید نشده‌اند.

## وضعیت GitHub و Cloudflare

- آخرین دو اجرای قابل مشاهده Worker Validation و Messenger Validation موفق بودند، اما شواهد موجود نشان نمی‌دهد تست‌های جدید Content-Length و قطع اتصال در همان اجرا شده باشند.
- اجرای CI برای آخرین commitهای اصلاحی هنوز تأیید نشده است.
- قانون WAF مخصوص `/api/downloader/*` در Zone فعال است.
- Worker اصلی `redlighte` هنوز binding صف و Rate Limiterهای Downloader را ندارد.
- هیچ Worker production، DNS، secret یا سرویس نامرتبطی در این مرحله تغییر نکرده است.

## تصمیم انتشار

**فعلاً Deploy نکن.** تا بستن ریسک DNS rebinding و اجرای Preview/Runtime acceptance، انتشار عمومی ایمن نیست. PR #51 باید Draft باقی بماند.
