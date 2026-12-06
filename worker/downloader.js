const MAX_PAGE_BYTES = 2_000_000;
const MAX_MEDIA_ITEMS = 30;
const MAX_QUEUE_ITEMS = 100;
const STREAM_TIMEOUT_MS = 15 * 60 * 1000;

export function isSafeDownloaderUrl(value) {
  let url;
  try { url = new URL(value); } catch { return false; }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return false;
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '');
  if (!host || host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal')) return false;
  if (host.includes(':')) return false; // Reject IPv6 literals; DNS hostnames remain supported.
  if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(host)) return false; // Reject all IPv4 literals, including public ones.
  if (!/^[a-z0-9.-]+$/.test(host) || host.startsWith('.') || host.includes('..')) return false;
  return true;
}

export function isPublicIPv4(value) {
  const parts = value.split('.').map(Number);
  if (parts.length !== 4 || parts.some(part => !Number.isInteger(part) || part < 0 || part > 255)) return false;
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127 || a >= 224) return false;
  if (a === 169 && b === 254) return false;
  if (a === 172 && b >= 16 && b <= 31) return false;
  if (a === 192 && (b === 168 || (b === 0 && parts[2] === 0) || (b === 0 && parts[2] === 2) || (b === 51 && parts[2] === 100))) return false;
  if (a === 100 && b >= 64 && b <= 127) return false;
  if (a === 198 && (b === 18 || b === 19 || (b === 51 && parts[2] === 100))) return false;
  if (a === 203 && b === 0 && parts[2] === 113) return false;
  return true;
}
export function isPublicIPv6(value) {
  const input = value.toLowerCase().split('%')[0];
  if (input.includes('.')) {
    const last = input.slice(input.lastIndexOf(':') + 1);
    if (!isPublicIPv4(last)) return false;
  }
  const halves = input.split('::');
  if (halves.length > 2) return false;
  const left = halves[0] ? halves[0].split(':') : [];
  const right = halves[1] ? halves[1].split(':') : [];
  const groups = [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill('0'), ...right];
  if (groups.length !== 8 || groups.some(group => !/^[0-9a-f]{1,4}$/.test(group))) return false;
  const first = parseInt(groups[0], 16);
  if (groups.every(group => group === '0')) return false;
  if (groups.slice(0, 7).every(group => group === '0') && groups[7] === '1') return false;
  if ((first & 0xfe00) === 0xfc00 || (first & 0xffc0) === 0xfe80 || (first & 0xff00) === 0xff00) return false;
  if (first === 0x2001 && parseInt(groups[1], 16) === 0x0db8) return false;
  if (groups.slice(0, 5).every(group => group === '0') && groups[5] === 'ffff') {
    const v4 = [parseInt(groups[6], 16) >> 8, parseInt(groups[6], 16) & 255, parseInt(groups[7], 16) >> 8, parseInt(groups[7], 16) & 255].join('.');
    return isPublicIPv4(v4);
  }
  return true;
}
async function assertPublicDestination(value) {
  const url = new URL(value);
  if (!isSafeDownloaderUrl(url.href)) throw new Error('آدرس مقصد برای امنیت قابل‌دسترسی نیست.');
  const host = url.hostname;
  const query = async type => {
    const endpoint = 'https://cloudflare-dns.com/dns-query?name=' + encodeURIComponent(host) + '&type=' + type;
    const response = await fetch(endpoint, { headers: { Accept: 'application/dns-json' }, signal: AbortSignal.timeout(4000) });
    if (!response.ok) throw new Error('بررسی DNS مقصد انجام نشد.');
    const data = await response.json();
    if (data.Status !== 0) throw new Error('نام دامنه قابل resolve نیست.');
    return (data.Answer || []).filter(answer => answer.type === (type === 'A' ? 1 : 28)).map(answer => answer.data);
  };
  const [ipv4, ipv6] = await Promise.all([query('A'), query('AAAA')]);
  if (!ipv4.length && !ipv6.length) throw new Error('برای این دامنه IP عمومی پیدا نشد.');
  if (ipv4.some(address => !isPublicIPv4(address)) || ipv6.some(address => !isPublicIPv6(address))) {
    throw new Error('این دامنه به یک مقصد خصوصی یا رزروشده اشاره می‌کند و مسدود شد.');
  }
}
export function createDownloadFilename(value) {
  try {
    const url = new URL(value);
    const raw = decodeURIComponent(url.pathname.split('/').filter(Boolean).pop() || '');
    const safe = raw.normalize('NFKC').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').replace(/\s+/g, ' ').trim().slice(0, 120);
    return safe || 'redlighte-download';
  } catch { return 'redlighte-download'; }
}

export function extractMediaCandidates(html, pageUrl) {
  const found = new Map();
  const add = (raw, kind, source) => {
    if (typeof raw !== 'string' || !raw.trim()) return;
    try {
      const url = new URL(raw.trim().replaceAll('&amp;', '&'), pageUrl);
      if (!isSafeDownloaderUrl(url.href)) return;
      if (!/\.(?:mp4|webm|mov|m4v|m3u8|mp3|m4a|aac|ogg|wav|jpg|jpeg|png|gif|webp|avif)(?:$|[?#])/i.test(url.href) && !['video', 'image'].includes(kind)) return;
      const key = url.href;
      if (!found.has(key)) found.set(key, { url: key, kind, source });
    } catch {}
  };
  const patterns = [
    [/<meta\b[^>]*(?:property|name)=["'](?:og:video(?::url)?|twitter:player:stream)["'][^>]*content=["']([^"']+)["'][^>]*>/gi, 'video', 'metadata'],
    [/<meta\b[^>]*content=["']([^"']+)["'][^>]*(?:property|name)=["'](?:og:video(?::url)?|twitter:player:stream)["'][^>]*>/gi, 'video', 'metadata'],
    [/<meta\b[^>]*(?:property|name)=["'](?:og:image|twitter:image)["'][^>]*content=["']([^"']+)["'][^>]*>/gi, 'image', 'metadata'],
    [/<meta\b[^>]*content=["']([^"']+)["'][^>]*(?:property|name)=["'](?:og:image|twitter:image)["'][^>]*>/gi, 'image', 'metadata'],
    [/<(?:video|source)\b[^>]*src=["']([^"']+)["'][^>]*>/gi, 'video', 'html'],
    [/<img\b[^>]*src=["']([^"']+)["'][^>]*>/gi, 'image', 'html'],
    [/<(?:video|source)\b[^>]*src=["']([^"']+)["'][^>]*>/gi, 'video', 'html']
  ];
  for (const [pattern, kind, source] of patterns) {
    let match;
    while ((match = pattern.exec(html)) && found.size < MAX_MEDIA_ITEMS) add(match[1], kind, source);
  }
  return [...found.values()].slice(0, MAX_MEDIA_ITEMS);
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
}
function queueStub(env) {
  if (!env.DOWNLOAD_QUEUE) throw new Error('Downloader queue is not configured.');
  return env.DOWNLOAD_QUEUE.get(env.DOWNLOAD_QUEUE.idFromName('global'));
}
async function queueCall(env, path, body) {
  const stub = queueStub(env);
  return stub.fetch('https://downloader-queue.internal' + path, {
    method: body ? 'POST' : 'GET',
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined
  });
}
function cors(request) {
  const origin = request.headers.get('Origin');
  const allowed = origin && /^https:\/\/(?:www\.)?redlighte\.ir$/.test(origin) ? origin : 'https://redlighte.ir';
  return { 'Access-Control-Allow-Origin': allowed, 'Access-Control-Allow-Credentials': 'true', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Allow-Methods': 'GET,POST,DELETE,OPTIONS', Vary: 'Origin' };
}
function reply(data, status, request) {
  return new Response(JSON.stringify(data), { status, headers: { ...cors(request), 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
}
async function inspectPage(pageUrl) {
  await assertPublicDestination(pageUrl);
  const response = await fetch(pageUrl, {
    method: 'GET',
    redirect: 'manual',
    headers: { Accept: 'text/html,application/xhtml+xml,video/*,image/*;q=0.9,*/*;q=0.5', 'User-Agent': 'RedlighteDownloader/1.0' },
    signal: AbortSignal.timeout(12000)
  });
  if (response.status >= 300 && response.status < 400) throw new Error('این صفحه به آدرس دیگری هدایت می‌شود؛ برای امنیت، دنبال‌کردن خودکار تغییرمسیر غیرفعال است.');
  if (!response.ok) throw new Error('دریافت صفحه ناموفق بود (' + response.status + ').');
  const type = (response.headers.get('content-type') || '').toLowerCase();
  if (type.startsWith('video/') || type.startsWith('image/')) {
    return [{ url: pageUrl, kind: type.startsWith('video/') ? 'video' : 'image', source: 'direct' }];
  }
  if (!type.includes('html') && !type.includes('text/plain')) throw new Error('نوع محتوای این آدرس پشتیبانی نمی‌شود.');
  const declared = Number(response.headers.get('content-length') || 0);
  if (declared > MAX_PAGE_BYTES) throw new Error('حجم صفحه برای بررسی بیش از حد مجاز است.');
  const reader = response.body?.getReader();
  if (!reader) throw new Error('محتوای صفحه قابل خواندن نیست.');
  const chunks = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_PAGE_BYTES) { await reader.cancel(); throw new Error('حجم صفحه برای بررسی بیش از حد مجاز است.'); }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  const html = new TextDecoder().decode(bytes);
  const candidates = extractMediaCandidates(html, pageUrl);
  if (!candidates.length) throw new Error('رسانه قابل‌دسترسی پیدا نشد. ممکن است صفحه به JavaScript یا دسترسی خاص نیاز داشته باشد.');
  return candidates;
}

export async function handleDownloader(request, env, url, getSession) {
  const headers = cors(request);
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
  const origin = request.headers.get('Origin');
  const fetchSite = request.headers.get('Sec-Fetch-Site');
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(request.method) && ((origin && !/^https:\/\/(?:www\\.)?redlighte\\.ir$/.test(origin)) || fetchSite === 'cross-site')) return reply({ error: 'درخواست از مبدأ مجاز پذیرفته نمی‌شود.' }, 403, request);
  const session = await getSession(request, env);
  if (!session?.username) return reply({ error: 'برای استفاده از Downloader وارد حساب ردلایت شو.' }, 401, request);
  try {
    if (url.pathname === '/api/downloader/inspect' && request.method === 'POST') {
      const body = await request.json().catch(() => ({}));
      const sourceUrl = String(body.url || '').trim();
      if (!isSafeDownloaderUrl(sourceUrl)) return reply({ error: 'آدرس معتبر و عمومی HTTP یا HTTPS وارد کن.' }, 400, request);
      const media = await inspectPage(sourceUrl);
      return reply({ media, sourceUrl }, 200, request);
    }
    if (url.pathname === '/api/downloader/jobs' && request.method === 'POST') {
      const body = await request.json().catch(() => ({}));
      const mediaUrl = String(body.mediaUrl || '').trim();
      if (!isSafeDownloaderUrl(mediaUrl)) return reply({ error: 'آدرس رسانه معتبر نیست.' }, 400, request);
      const kind = body.kind === 'image' ? 'image' : 'video';
      const job = { id: crypto.randomUUID(), username: session.username, url: mediaUrl, kind, filename: createDownloadFilename(mediaUrl), createdAt: Date.now() };
      const response = await queueCall(env, '/enqueue', job);
      const result = await response.json();
      return reply(result, response.status, request);
    }
    if (url.pathname === '/api/downloader/queue' && request.method === 'GET') {
      const response = await queueCall(env, '/queue', { username: session.username });
      return reply(await response.json(), response.status, request);
    }
    const match = url.pathname.match(/^\/api\/downloader\/jobs\/([0-9a-f-]{36})(?:\/(download|cancel))?$/i);
    if (match) {
      const [, id, action] = match;
      if (action === 'cancel' && request.method === 'POST') {
        const response = await queueCall(env, '/cancel', { id, username: session.username });
        return reply(await response.json(), response.status, request);
      }
      if (!action && request.method === 'GET') {
        const response = await queueCall(env, '/job', { id, username: session.username });
        return reply(await response.json(), response.status, request);
      }
      if (action === 'download' && request.method === 'GET') {
        const response = await queueCall(env, '/claim', { id, username: session.username });
        const claim = await response.json();
        if (!response.ok) return reply(claim, response.status, request);
        let upstream;
        try {
          await assertPublicDestination(claim.url);
          upstream = await fetch(claim.url, { method: 'GET', redirect: 'manual', headers: { Accept: '*/*' }, signal: AbortSignal.timeout(STREAM_TIMEOUT_MS) });
          if (upstream.status >= 300 && upstream.status < 400) throw new Error('تغییرمسیر رسانه به دلایل امنیتی پشتیبانی نمی‌شود.');
          if (!upstream.ok || !upstream.body) throw new Error('دریافت رسانه ناموفق بود.');
          const type = (upstream.headers.get('content-type') || 'application/octet-stream').split(';')[0].trim().toLowerCase();
          if (!(type.startsWith('video/') || type.startsWith('image/') || type.startsWith('audio/') || type === 'application/octet-stream')) throw new Error('آدرس انتخاب‌شده فایل رسانه‌ای مستقیم برنگرداند.');
          const stream = new TransformStream({
            async flush() { await queueCall(env, '/release', { id, username: session.username, status: 'completed' }); }
          });
          upstream.body.pipeTo(stream.writable).catch(() => queueCall(env, '/release', { id, username: session.username, status: 'interrupted' }).catch(() => {}));
          const outHeaders = new Headers(cors(request));
          outHeaders.set('Content-Type', type);
          outHeaders.set('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(claim.filename)}`);
          outHeaders.set('Cache-Control', 'no-store');
          const length = upstream.headers.get('content-length');
          if (length && /^\d+$/.test(length)) outHeaders.set('Content-Length', length);
          return new Response(stream.readable, { status: 200, headers: outHeaders });
        } catch (error) {
          await queueCall(env, '/release', { id, username: session.username, status: 'interrupted' }).catch(() => {});
          return reply({ error: error.message || 'خطا در انتقال رسانه.' }, 502, request);
        }
      }
    }
    return reply({ error: 'مسیر Downloader پیدا نشد.' }, 404, request);
  } catch (error) {
    console.error('DOWNLOADER_API_ERROR', error);
    return reply({ error: error.message || 'خطای داخلی Downloader.' }, 500, request);
  }
}

export class DownloaderQueueDurableObject {
  constructor(state) { this.state = state; }
  async fetch(request) {
    const url = new URL(request.url);
    const body = request.method === 'POST' ? await request.json().catch(() => ({})) : {};
    return this.state.storage.transaction(async txn => {
      const now = Date.now();
      const jobs = await txn.get('jobs') || [];
      let active = await txn.get('active') || null;
      if (active && now - active.startedAt > STREAM_TIMEOUT_MS + 60000) {
        const stale = jobs.find(job => job.id === active.id);
        if (stale) stale.status = 'interrupted';
        active = null;
        await txn.delete('active');
      }
      if (url.pathname === '/enqueue' && request.method === 'POST') {
        const retained = jobs.filter(item => item.status === 'queued' || item.status === 'downloading' || now - item.createdAt < 7 * 24 * 60 * 60 * 1000);
        jobs.splice(0, jobs.length, ...retained);
        if (jobs.filter(item => ['queued', 'downloading'].includes(item.status)).length >= MAX_QUEUE_ITEMS) return json({ error: 'صف دانلود فعلاً پر است. کمی بعد دوباره تلاش کن.' }, 429);
        const job = { ...body, status: 'queued', position: jobs.length + 1 };
        jobs.push(job);
        await txn.put('jobs', jobs);
        return json({ job: publicJob(job), position: job.position }, 201);
      }
      if (url.pathname === '/queue' && request.method === 'POST') {
        const own = jobs.filter(job => job.username === body.username && ['queued', 'downloading', 'completed', 'cancelled', 'interrupted'].includes(job.status));
        const waiting = jobs.filter(job => job.status === 'queued');
        return json({ active: Boolean(active), nextJobId: waiting[0]?.id || null, queuedCount: waiting.length, jobs: own.map(job => ({ ...publicJob(job), position: job.status === 'queued' ? waiting.findIndex(item => item.id === job.id) + 1 : null })) });
      }
      const job = jobs.find(item => item.id === body.id && item.username === body.username);
      if (!job) return json({ error: 'درخواست دانلود پیدا نشد.' }, 404);
      if (url.pathname === '/job' && request.method === 'POST') return json({ job: publicJob(job), position: jobs.filter(item => item.status === 'queued' && item.createdAt <= job.createdAt).length + (job.status === 'queued' ? 0 : null) });
      if (url.pathname === '/cancel' && request.method === 'POST') {
        if (job.status === 'downloading') return json({ error: 'انتقال فعال را از مرورگر متوقف کن.' }, 409);
        if (job.status !== 'queued') return json({ error: 'این درخواست دیگر در صف نیست.' }, 409);
        job.status = 'cancelled';
        await txn.put('jobs', jobs);
        return json({ ok: true, job: publicJob(job) });
      }
      if (url.pathname === '/claim' && request.method === 'POST') {
        if (job.status !== 'queued') return json({ error: 'این درخواست آماده دانلود نیست.' }, 409);
        const first = jobs.find(item => item.status === 'queued');
        if (active || first?.id !== job.id) return json({ error: 'دانلود دیگری در حال انجام است یا نوبت تو هنوز نرسیده.', position: jobs.filter(item => item.status === 'queued').findIndex(item => item.id === job.id) + 1 }, 409);
        job.status = 'downloading';
        active = { id: job.id, username: job.username, startedAt: now };
        await txn.put('jobs', jobs);
        await txn.put('active', active);
        return json({ url: job.url, kind: job.kind, filename: job.filename });
      }
      if (url.pathname === '/release' && request.method === 'POST') {
        if (active?.id === job.id && active.username === job.username) {
          job.status = body.status === 'interrupted' ? 'interrupted' : 'completed';
          await txn.put('jobs', jobs);
          await txn.delete('active');
        }
        return json({ ok: true });
      }
      return json({ error: 'درخواست نامعتبر است.' }, 404);
    });
  }
}
function publicJob(job) {
  return { id: job.id, kind: job.kind, filename: job.filename, status: job.status, createdAt: job.createdAt };
}
