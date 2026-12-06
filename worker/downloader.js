import { extractRegisteredMedia } from './downloader-engine/builtins.js';
import { parseHlsManifest, createHlsSegmentStream, selectHlsVariant } from './downloader-engine/hls.js';
const MAX_PAGE_BYTES = 1_000_000;
const MAX_MEDIA_ITEMS = 30;
const MAX_QUEUE_ITEMS = 100;
const MAX_PENDING_PER_USER = 2;
const MAX_PENDING_PER_IP = 5;
const MAX_HISTORY_PER_USER = 50;
const MAX_HISTORY_GLOBAL = 1000;
const MAX_INSPECT_CONCURRENT = 3;
const MAX_DOWNLOAD_BYTES = 512 * 1024 * 1024;
const MAX_DAILY_USER_BYTES = 1024 * 1024 * 1024;
const MAX_DAILY_IP_BYTES = 5 * 1024 * 1024 * 1024;
const STREAM_TIMEOUT_MS = 15 * 60 * 1000;
const STREAM_IDLE_TIMEOUT_MS = 30_000;
const MAX_HLS_MANIFEST_BYTES = 2 * 1024 * 1024;
const MAX_HLS_TRANSFER_BYTES = 128 * 1024 * 1024;
const QUEUED_JOB_TTL_MS = 6 * 60 * 60 * 1000;
export const STREAM_CHECKPOINT_BYTES = 32 * 1024 * 1024;

export function isSafeDownloaderUrl(value) {
  if (typeof value !== 'string' || value.length > 2048) return false;
  let url;
  try { url = new URL(value); } catch { return false; }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return false;
  if (url.port && !((url.protocol === 'http:' && url.port === '80') || (url.protocol === 'https:' && url.port === '443'))) return false;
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
  if (a === 192 && (b === 168 || (b === 0) || (b === 31 && parts[2] === 196) || (b === 52 && parts[2] === 193) || (b === 88 && parts[2] === 99) || (b === 175 && parts[2] === 48) || (b === 51 && parts[2] === 100))) return false;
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
  if ((first & 0xe000) !== 0x2000) return false; // Only globally allocated unicast space
  if (groups.every(group => group === '0')) return false;
  if (groups.slice(0, 7).every(group => group === '0') && groups[7] === '1') return false;
  if ((first & 0xfe00) === 0xfc00 || (first & 0xffc0) === 0xfe80 || (first & 0xff00) === 0xff00) return false;
  if (groups.slice(0, 6).every(group => group === '0')) return false; // IPv4-compatible and unspecified forms
  if (first === 0x2001 && (parseInt(groups[1], 16) <= 0x01ff || parseInt(groups[1], 16) === 0x0db8)) return false; // IETF protocol assignments and documentation
  if (first === 0x2002) return false; // 6to4 embeds IPv4
  if (first === 0x3fff && (parseInt(groups[1], 16) & 0xfff0) === 0) return false; // documentation range
  if (first === 0x0064 && parseInt(groups[1], 16) === 0xff9b) return false; // NAT64 well-known prefix
  if (first === 0x0100 && parseInt(groups[1], 16) === 0) return false; // discard-only prefix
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
export function isValidContentLength(value, maxBytes) {
  if (typeof value !== 'string' || !/^\d+$/.test(value)) return false;
  const bytes = Number(value);
  return Number.isSafeInteger(bytes) && bytes >= 0 && bytes <= maxBytes;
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
      if (!found.has(key)) {
        const hls = kind === 'video' && /\.m3u8(?:$|[?#])/i.test(url.href);
        found.set(key, hls
          ? { url: key, kind, source, format: 'hls', downloadable: false, reason: 'فهرست HLS باید بررسی شود تا سازگاری و محدودیت‌های استریم مشخص شود.' }
          : { url: key, kind, source, downloadable: true });
      }
    } catch {}
  };
  const patterns = [
    [/<meta\b[^>]*(?:property|name)=["'](?:og:video(?::url)?|twitter:player:stream)["'][^>]*content=["']([^"']+)["'][^>]*>/gi, 'video', 'metadata'],
    [/<meta\b[^>]*content=["']([^"']+)["'][^>]*(?:property|name)=["'](?:og:video(?::url)?|twitter:player:stream)["'][^>]*>/gi, 'video', 'metadata'],
    [/<meta\b[^>]*(?:property|name)=["'](?:og:image|twitter:image)["'][^>]*content=["']([^"']+)["'][^>]*>/gi, 'image', 'metadata'],
    [/<meta\b[^>]*content=["']([^"']+)["'][^>]*(?:property|name)=["'](?:og:image|twitter:image)["'][^>]*>/gi, 'image', 'metadata'],
    [/<img\b[^>]*src=["']([^"']+)["'][^>]*>/gi, 'image', 'html'],
  ];
  for (const [pattern, kind, source] of patterns) {
    let match;
    while ((match = pattern.exec(html)) && found.size < MAX_MEDIA_ITEMS) add(match[1], kind, source);
  }
  for (const item of extractRegisteredMedia(html, pageUrl, isSafeDownloaderUrl)) {
    if (found.size >= MAX_MEDIA_ITEMS) break;
    if (!found.has(item.url)) found.set(item.url, item);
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
async function readJsonBody(request, maxBytes = 8192) {
  const contentType = request.headers.get('content-type') || '';
  if (!contentType.toLowerCase().includes('application/json')) throw Object.assign(new Error('بدنه درخواست باید JSON باشد.'), { status: 415 });
  const declared = Number(request.headers.get('content-length') || 0);
  if (declared > maxBytes) throw Object.assign(new Error('حجم درخواست بیش از حد مجاز است.'), { status: 413 });
  const reader = request.body?.getReader();
  if (!reader) throw Object.assign(new Error('بدنه درخواست خالی است.'), { status: 400 });
  const chunks = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) { await reader.cancel(); throw Object.assign(new Error('حجم درخواست بیش از حد مجاز است.'), { status: 413 }); }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  try { return JSON.parse(new TextDecoder().decode(bytes)); }
  catch { throw Object.assign(new Error('ساختار JSON درخواست معتبر نیست.'), { status: 400 }); }
}

async function fetchDownloaderEgress(env, target, { method = 'GET', accept = '*/*', signal } = {}) {
  if (!env.DOWNLOADER_EGRESS?.fetch) throw new Error('سرویس امن ارتباط خروجی آماده نیست.');
  return env.DOWNLOADER_EGRESS.fetch('https://downloader-egress.internal/fetch', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url: target, method, accept }),
    signal
  });
}

async function readBoundedText(response, maxBytes) {
  const declared = Number(response.headers.get('content-length') || 0);
  if (declared > maxBytes) {
    await response.body?.cancel().catch(() => {});
    throw new Error('حجم فهرست استریم بیش از حد مجاز است.');
  }
  const reader = response.body?.getReader();
  if (!reader) throw new Error('فهرست استریم قابل خواندن نیست.');
  const chunks = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        await reader.cancel();
        throw new Error('حجم فهرست استریم بیش از حد مجاز است.');
      }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  return new TextDecoder().decode(bytes);
}

async function inspectHlsCandidate(candidate, env) {
  try {
    await assertPublicDestination(candidate.url);
    const response = await fetchDownloaderEgress(env, candidate.url, {
      method: 'GET',
      accept: 'application/vnd.apple.mpegurl,application/x-mpegURL,*/*;q=0.5',
      signal: AbortSignal.timeout(12000)
    });
    if (response.status >= 300 && response.status < 400) {
      await response.body?.cancel().catch(() => {});
      throw new Error('تغییرمسیر Manifest مجاز نیست.');
    }
    if (!response.ok) throw new Error('دریافت Manifest ناموفق بود.');
    const text = await readBoundedText(response, MAX_HLS_MANIFEST_BYTES);
    const manifest = parseHlsManifest(text, candidate.url, isSafeDownloaderUrl);
    if (manifest.type !== 'media' || !manifest.transferSupported) {
      candidate.downloadable = false;
      candidate.reason = manifest.type === 'master'
        ? 'این لینک فهرست چندکیفیتی است؛ انتخاب کیفیت و دریافت variant در مرحله بعد اضافه می‌شود.'
        : 'این استریم زنده، رمزگذاری‌شده یا دارای ساختار پیچیده است و فعلاً انتقال امن آن پشتیبانی نمی‌شود.';
      candidate.hls = {
        type: manifest.type,
        selectable: manifest.type === 'master' && !manifest.encrypted && manifest.unsupportedFeatures.length === 0,
        variants: manifest.variants?.map(item => ({
          url: item.url,
          height: item.height,
          bandwidth: item.averageBandwidth || item.bandwidth,
          qualityLabel: item.height ? item.height + 'p' : (item.bandwidth ? Math.round(item.bandwidth / 1000) + ' kbps' : 'کیفیت نامشخص')
        })) || [],
        duration: manifest.duration || null,
        encrypted: manifest.encrypted,
        unsupportedFeatures: manifest.unsupportedFeatures
      };
      return candidate;
    }
    candidate.downloadable = true;
    candidate.format = 'hls-mpegts';
    candidate.qualityLabel = 'HLS · MPEG-TS';
    candidate.filename = createDownloadFilename(candidate.url).replace(/\.m3u8$/i, '.ts');
    candidate.hls = { type: 'media', duration: manifest.duration, segments: manifest.segments.length, container: 'mpegts' };
    candidate.reason = null;
    return candidate;
  } catch (error) {
    candidate.downloadable = false;
    candidate.reason = error.message || 'تحلیل استریم انجام نشد.';
    return candidate;
  }
}

async function validateHlsVariantSelection(masterUrl, variantUrl, env) {
  await assertPublicDestination(masterUrl);
  const masterResponse = await fetchDownloaderEgress(env, masterUrl, {
    method: 'GET',
    accept: 'application/vnd.apple.mpegurl,application/x-mpegURL,*/*;q=0.5',
    signal: AbortSignal.timeout(12000)
  });
  if (masterResponse.status >= 300 && masterResponse.status < 400) {
    await masterResponse.body?.cancel().catch(() => {});
    throw new Error('تغییرمسیر فهرست کیفیت مجاز نیست.');
  }
  if (!masterResponse.ok) throw new Error('دریافت فهرست کیفیت ناموفق بود.');
  const masterText = await readBoundedText(masterResponse, MAX_HLS_MANIFEST_BYTES);
  const master = parseHlsManifest(masterText, masterUrl, isSafeDownloaderUrl);
  const variant = selectHlsVariant(master, variantUrl);
  if (!variant) throw new Error('کیفیت انتخاب‌شده در فهرست اصلی وجود ندارد یا به صدای جداگانه/ساختار پشتیبانی‌نشده نیاز دارد.');

  await assertPublicDestination(variant.url);
  const variantResponse = await fetchDownloaderEgress(env, variant.url, {
    method: 'GET',
    accept: 'application/vnd.apple.mpegurl,application/x-mpegURL,*/*;q=0.5',
    signal: AbortSignal.timeout(12000)
  });
  if (variantResponse.status >= 300 && variantResponse.status < 400) {
    await variantResponse.body?.cancel().catch(() => {});
    throw new Error('تغییرمسیر فهرست کیفیت مجاز نیست.');
  }
  if (!variantResponse.ok) throw new Error('دریافت فهرست رسانهٔ کیفیت انتخاب‌شده ناموفق بود.');
  const variantText = await readBoundedText(variantResponse, MAX_HLS_MANIFEST_BYTES);
  const media = parseHlsManifest(variantText, variant.url, isSafeDownloaderUrl);
  if (media.type !== 'media' || !media.transferSupported) {
    throw new Error('این کیفیت با محدودیت‌های انتقال امن ردلایت سازگار نیست؛ فقط VOD ساده و بدون رمزگذاری با قطعه‌های MPEG-TS پشتیبانی می‌شود.');
  }
  return variant;
}

async function inspectPage(pageUrl, env) {
  await assertPublicDestination(pageUrl);
  const response = await fetchDownloaderEgress(env, pageUrl, {
    method: 'GET',
    accept: 'text/html,application/xhtml+xml,video/*,image/*;q=0.9,*/*;q=0.5',
    signal: AbortSignal.timeout(12000)
  });
  if (response.status >= 300 && response.status < 400) { await response.body?.cancel().catch(() => {}); throw new Error('این صفحه به آدرس دیگری هدایت می‌شود؛ برای امنیت، دنبال‌کردن خودکار تغییرمسیر غیرفعال است.'); }
  if (!response.ok) { await response.body?.cancel().catch(() => {}); throw new Error('دریافت صفحه ناموفق بود (' + response.status + ').'); }
  const type = (response.headers.get('content-type') || '').toLowerCase();
  if (type.startsWith('video/') || type.startsWith('image/')) {
    await response.body?.cancel().catch(() => {});
    return [{ url: pageUrl, kind: type.startsWith('video/') ? 'video' : 'image', source: 'direct' }];
  }
  if (!type.includes('html') && !type.includes('text/plain')) { await response.body?.cancel().catch(() => {}); throw new Error('نوع محتوای این آدرس پشتیبانی نمی‌شود.'); }
  const declared = Number(response.headers.get('content-length') || 0);
  if (declared > MAX_PAGE_BYTES) { await response.body?.cancel().catch(() => {}); throw new Error('حجم صفحه برای بررسی بیش از حد مجاز است.'); }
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
  for (const candidate of candidates) {
    if (candidate.format === 'hls') await inspectHlsCandidate(candidate, env);
  }
  return candidates;
}

export async function handleDownloader(request, env, url, getSession) {
  const headers = cors(request);
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
  const origin = request.headers.get('Origin');
  const fetchSite = request.headers.get('Sec-Fetch-Site');
  if ((origin && !/^https:\/\/(?:www\.)?redlighte\.ir$/.test(origin)) || fetchSite === 'cross-site' || (['POST', 'PUT', 'PATCH', 'DELETE'].includes(request.method) && !origin)) {
    return reply({ error: 'درخواست از مبدأ مجاز پذیرفته نمی‌شود.' }, 403, request);
  }
  const ip = request.headers.get('CF-Connecting-IP') || '';
  const digest = ip ? await crypto.subtle.digest('SHA-256', new TextEncoder().encode(ip)) : null;
  const clientKey = digest ? Array.from(new Uint8Array(digest).slice(0, 12), byte => byte.toString(16).padStart(2, '0')).join('') : null;
  if (!env.DOWNLOADER_IP_EDGE_LIMITER?.limit) return reply({ error: 'سامانه محدودسازی شبکه در دسترس نیست.' }, 503, request);
  const ipEdge = await env.DOWNLOADER_IP_EDGE_LIMITER.limit({ key: clientKey || 'unknown' });
  if (!ipEdge.success) return reply({ error: 'درخواست‌های زیادی از این شبکه دریافت شده؛ کمی بعد دوباره تلاش کن.' }, 429, request);

  const session = await getSession(request, env);
  if (!session?.username) return reply({ error: 'برای استفاده از Downloader وارد حساب ردلایت شو.' }, 401, request);

  const rateLimit = async action => {
    const response = await queueCall(env, '/rate-limit', { username: session.username, action, clientKey });
    const data = await response.json();
    return response.ok ? null : reply(data, response.status, request);
  };

  try {
    if (!env.DOWNLOADER_USER_EDGE_LIMITER?.limit) return reply({ error: 'سامانه محدودسازی درخواست در دسترس نیست.' }, 503, request);
    const userEdge = await env.DOWNLOADER_USER_EDGE_LIMITER.limit({ key: session.username });
    if (!userEdge.success) {
      return reply({ error: 'درخواست‌های زیادی از این حساب دریافت شده؛ کمی بعد دوباره تلاش کن.' }, 429, request);
    }
    if (url.pathname === '/api/downloader/inspect' && request.method === 'POST') {
      const limited = await rateLimit('inspect');
      if (limited) return limited;
      const body = await readJsonBody(request, 4096);
      const sourceUrl = String(body.url || '').trim();
      if (!isSafeDownloaderUrl(sourceUrl)) return reply({ error: 'آدرس معتبر و عمومی HTTP یا HTTPS وارد کن.' }, 400, request);
      const leaseId = crypto.randomUUID();
      const lease = await queueCall(env, '/inspect-claim', { username: session.username, clientKey: clientKey || 'unknown', id: leaseId });
      const leaseData = await lease.json();
      if (!lease.ok) return reply(leaseData, lease.status, request);
      try {
        const media = await inspectPage(sourceUrl, env);
        return reply({ media, sourceUrl }, 200, request);
      } finally {
        await queueCall(env, '/inspect-release', { id: leaseId }).catch(() => {});
      }
    }

    if (url.pathname === '/api/downloader/jobs' && request.method === 'POST') {
      const limited = await rateLimit('enqueue');
      if (limited) return limited;
      const body = await readJsonBody(request, 4096);
      let mediaUrl = String(body.mediaUrl || '').trim();
      if (!isSafeDownloaderUrl(mediaUrl)) return reply({ error: 'آدرس رسانه معتبر نیست.' }, 400, request);
      const masterUrl = String(body.masterUrl || '').trim();
      if (masterUrl) {
        if (!isSafeDownloaderUrl(masterUrl)) return reply({ error: 'آدرس فهرست کیفیت معتبر نیست.' }, 400, request);
        try {
          const selected = await validateHlsVariantSelection(masterUrl, mediaUrl, env);
          mediaUrl = selected.url;
        } catch (error) {
          return reply({ error: error.message || 'اعتبارسنجی کیفیت انتخاب‌شده ناموفق بود.' }, 400, request);
        }
      }
      const job = {
        id: crypto.randomUUID(),
        username: session.username,
        clientKey: clientKey || 'unknown',
        url: mediaUrl,
        kind: body.kind === 'image' ? 'image' : 'video',
        filename: createDownloadFilename(mediaUrl),
        createdAt: Date.now()
      };
      const response = await queueCall(env, '/enqueue', job);
      return reply(await response.json(), response.status, request);
    }

    if (url.pathname === '/api/downloader/queue' && request.method === 'GET') {
      const limited = await rateLimit('queue');
      if (limited) return limited;
      const response = await queueCall(env, '/queue', { username: session.username });
      return reply(await response.json(), response.status, request);
    }

    const match = url.pathname.match(/^\/api\/downloader\/jobs\/([0-9a-f-]{36})(?:\/(download|cancel))?$/i);
    if (match) {
      const [, id, action] = match;
      if (action === 'cancel' && request.method === 'POST') {
        const limited = await rateLimit('cancel');
        if (limited) return limited;
        const response = await queueCall(env, '/cancel', { id, username: session.username });
        return reply(await response.json(), response.status, request);
      }
      if (!action && request.method === 'GET') {
        const limited = await rateLimit('job');
        if (limited) return limited;
        const response = await queueCall(env, '/job', { id, username: session.username });
        return reply(await response.json(), response.status, request);
      }
      if (action === 'download' && request.method === 'GET') {
        const limited = await rateLimit('download');
        if (limited) return limited;
        const response = await queueCall(env, '/claim', { id, username: session.username });
        const claim = await response.json();
        if (!response.ok) return reply(claim, response.status, request);

        let upstream;
        const transferAbortController = new AbortController();
        let transferredBytes = 0;
        let releaseSent = false;
        const release = async status => {
          if (releaseSent) return;
          const payload = { id, username: session.username, status, bytes: transferredBytes };
          for (let attempt = 0; attempt < 2; attempt++) {
            try {
              const result = await queueCall(env, '/release', payload);
              if (result.ok) { releaseSent = true; return; }
            } catch {}
          }
        };
        try {
          if (/\.m3u8(?:$|[?#])/i.test(claim.url)) {
            await assertPublicDestination(claim.url);
            const manifestResponse = await fetchDownloaderEgress(env, claim.url, {
              method: 'GET',
              accept: 'application/vnd.apple.mpegurl,application/x-mpegURL,*/*;q=0.5',
              signal: AbortSignal.timeout(12000)
            });
            if (manifestResponse.status >= 300 && manifestResponse.status < 400) {
              await manifestResponse.body?.cancel().catch(() => {});
              throw new Error('تغییرمسیر Manifest به دلایل امنیتی پشتیبانی نمی‌شود.');
            }
            if (!manifestResponse.ok) throw new Error('دریافت فهرست HLS ناموفق بود.');
            const manifestText = await readBoundedText(manifestResponse, MAX_HLS_MANIFEST_BYTES);
            const manifest = parseHlsManifest(manifestText, claim.url, isSafeDownloaderUrl);
            if (manifest.type !== 'media' || !manifest.transferSupported) {
              throw new Error('این فهرست HLS برای انتقال امن مناسب نیست؛ فقط VOD ساده و بدون رمزگذاری در قالب MPEG-TS پشتیبانی می‌شود.');
            }
            claim.filename = String(claim.filename || 'redlighte-download').replace(/\.m3u8$/i, '.ts');
            if (!/\.ts$/i.test(claim.filename)) claim.filename += '.ts';
            const maxBytes = Math.min(Number(claim.maxBytes) || MAX_DOWNLOAD_BYTES, MAX_HLS_TRANSFER_BYTES, MAX_DOWNLOAD_BYTES);
            const segmentStream = createHlsSegmentStream(manifest, segmentUrl =>
              fetchDownloaderEgress(env, segmentUrl, {
                method: 'GET',
                accept: 'video/mp2t,application/octet-stream;q=0.9,*/*;q=0.1',
                signal: transferAbortController.signal
              }), { maxBytes });
            upstream = new Response(segmentStream, {
              status: 200,
              headers: { 'Content-Type': 'video/mp2t', 'Cache-Control': 'no-store' }
            });
          } else {
            await assertPublicDestination(claim.url);
            upstream = await fetchDownloaderEgress(env, claim.url, {
              method: 'GET',
              accept: '*/*',
              signal: AbortSignal.timeout(STREAM_TIMEOUT_MS)
            });
          }
          if (upstream.status >= 300 && upstream.status < 400) throw new Error('تغییرمسیر رسانه به دلایل امنیتی پشتیبانی نمی‌شود.');
          if (!upstream.ok || !upstream.body) throw new Error('دریافت رسانه ناموفق بود.');
          const maxBytes = Math.min(Number(claim.maxBytes) || MAX_DOWNLOAD_BYTES, MAX_DOWNLOAD_BYTES);
          const declaredBytes = Number(upstream.headers.get('content-length') || 0);
          if (declaredBytes > maxBytes) throw new Error('حجم این فایل از سقف مجاز دانلود بیشتر است.');
          const type = (upstream.headers.get('content-type') || 'application/octet-stream').split(';')[0].trim().toLowerCase();
          const mediaExtension = /\.(?:mp4|webm|mov|m4v|m3u8|mp3|m4a|aac|ogg|wav|jpg|jpeg|png|gif|webp|avif)$/i.test(String(claim.filename || ''));
          if (!(type.startsWith('video/') || type.startsWith('image/') || type.startsWith('audio/') || (type === 'application/octet-stream' && mediaExtension))) {
            throw new Error('آدرس انتخاب‌شده فایل رسانه‌ای مستقیم برنگرداند.');
          }
          let idleTimer;
          let receivedChunk = false;
          const abortController = transferAbortController;
          const abortFromClient = () => abortController.abort();
          if (request.signal?.aborted) abortController.abort();
          else request.signal?.addEventListener('abort', abortFromClient, { once: true });
          const checkIdle = () => {
            if (!receivedChunk) { abortController.abort(); return; }
            receivedChunk = false;
            idleTimer = setTimeout(checkIdle, STREAM_IDLE_TIMEOUT_MS);
          };
          const maxTimer = setTimeout(() => abortController.abort(), STREAM_TIMEOUT_MS);
          idleTimer = setTimeout(checkIdle, STREAM_IDLE_TIMEOUT_MS);
          let nextCheckpoint = STREAM_CHECKPOINT_BYTES;
          const stream = new TransformStream({
            async transform(chunk, controller) {
              transferredBytes += chunk.byteLength;
              receivedChunk = true;
              if (transferredBytes > maxBytes) throw new Error('حجم فایل از سقف مجاز دانلود عبور کرد.');
              if (transferredBytes >= nextCheckpoint) {
                const checkpoint = await queueCall(env, '/progress', { id, username: session.username, bytes: transferredBytes });
                if (!checkpoint.ok) throw new Error('ثبت سهمیه انتقال انجام نشد؛ دانلود متوقف شد.');
                nextCheckpoint = (Math.floor(transferredBytes / STREAM_CHECKPOINT_BYTES) + 1) * STREAM_CHECKPOINT_BYTES;
              }
              controller.enqueue(chunk);
            },
            async flush() { clearTimeout(idleTimer); clearTimeout(maxTimer); request.signal?.removeEventListener('abort', abortFromClient); await release('completed'); }
          });
          upstream.body.pipeTo(stream.writable, { signal: abortController.signal }).catch(() => { clearTimeout(idleTimer); clearTimeout(maxTimer); request.signal?.removeEventListener('abort', abortFromClient); return release('interrupted'); });
          const outHeaders = new Headers(cors(request));
          outHeaders.set('Content-Type', type);
          outHeaders.set('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(claim.filename)}`);
          outHeaders.set('Cache-Control', 'no-store');
          const length = upstream.headers.get('content-length');
          if (isValidContentLength(length, maxBytes)) outHeaders.set('Content-Length', length);
          return new Response(stream.readable, { status: 200, headers: outHeaders });
        } catch (error) {
          await upstream?.body?.cancel().catch(() => {});
          await release('interrupted');
          return reply({ error: error.message || 'خطا در انتقال رسانه.' }, 502, request);
        }
      }
    }
    return reply({ error: 'مسیر Downloader پیدا نشد.' }, 404, request);
  } catch (error) {
    console.error('DOWNLOADER_API_ERROR', error);
    return reply({ error: error.message || 'خطای داخلی Downloader.' }, error.status || 500, request);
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
      const expiredJobs = jobs.filter(job => job.status === 'queued' && now - job.createdAt > QUEUED_JOB_TTL_MS);
      if (expiredJobs.length) {
        for (const job of expiredJobs) job.status = 'expired';
        await txn.put('jobs', jobs);
      }
      let active = await txn.get('active') || null;
      if (active && now - active.startedAt > STREAM_TIMEOUT_MS + 60000) {
        const stale = jobs.find(job => job.id === active.id && job.username === active.username);
        if (stale) stale.status = 'interrupted';
        const uncheckpointedAllowance = Math.min(
          Math.max(0, Number(active.maxBytes) - Number(active.transferredBytes || 0)),
          STREAM_CHECKPOINT_BYTES
        );
        if (uncheckpointedAllowance > 0 && active.username) {
          const day = new Date(now).toISOString().slice(0, 10);
          const usage = await txn.get('dailyUsage:' + active.username) || {};
          const current = usage.day === day ? Number(usage.bytes) || 0 : 0;
          await txn.put('dailyUsage:' + active.username, {
            day,
            bytes: Math.min(MAX_DAILY_USER_BYTES, current + uncheckpointedAllowance)
          });
          const ipUsage = await txn.get('dailyIpUsage:' + active.clientKey) || {};
          const ipCurrent = ipUsage.day === day ? Number(ipUsage.bytes) || 0 : 0;
          await txn.put('dailyIpUsage:' + active.clientKey, {
            day,
            bytes: Math.min(MAX_DAILY_IP_BYTES, ipCurrent + uncheckpointedAllowance)
          });
        }
        active = null;
        await txn.delete('active');
        await txn.put('jobs', jobs);
      }

      if (url.pathname === '/rate-limit' && request.method === 'POST') {
        const username = String(body.username || '');
        const action = String(body.action || '');
        if (!username || username.length > 128) return json({ error: 'حساب معتبر نیست.' }, 400);
        const rules = {
          inspect: { user: 5, ip: 15, global: 60, window: 60000 },
          enqueue: { user: 10, ip: 30, global: 120, window: 60000 },
          download: { user: 5, ip: 10, global: 100, window: 600000 },
          queue: { user: 30, ip: 120, global: 600, window: 60000 },
          job: { user: 60, ip: 240, global: 1200, window: 60000 },
          cancel: { user: 20, ip: 60, global: 300, window: 60000 }
        };
        const rule = rules[action];
        if (!rule) return json({ error: 'نوع درخواست نامعتبر است.' }, 400);
        const limits = (await txn.get('rateLimits') || []).filter(item => now - item.windowStart < 10 * 60000);
        const userKey = username + ':' + action;
        const ipKey = body.clientKey ? 'ip:' + String(body.clientKey).slice(0, 64) + ':' + action : null;
        const globalKey = 'global:' + action;
        const userBucket = limits.find(item => item.key === userKey && now - item.windowStart < rule.window);
        const ipBucket = ipKey ? limits.find(item => item.key === ipKey && now - item.windowStart < rule.window) : null;
        const globalBucket = limits.find(item => item.key === globalKey && now - item.windowStart < rule.window);
        if ((userBucket?.count || 0) >= rule.user || (ipBucket?.count || 0) >= rule.ip || (globalBucket?.count || 0) >= rule.global) {
          const bucket = (userBucket?.count || 0) >= rule.user ? userBucket : (ipBucket?.count || 0) >= rule.ip ? ipBucket : globalBucket;
          return json({ error: 'تعداد درخواست‌ها بیش از حد مجاز است. کمی بعد دوباره تلاش کن.', retryAfter: Math.max(1, Math.ceil((rule.window - (now - bucket.windowStart)) / 1000)) }, 429);
        }
        for (const key of [userKey, ...(ipKey ? [ipKey] : []), globalKey]) {
          let bucket = limits.find(item => item.key === key && now - item.windowStart < rule.window);
          if (!bucket) { bucket = { key, windowStart: now, count: 0 }; limits.push(bucket); }
          bucket.count++;
        }
        const globalBuckets = limits.filter(item => item.key.startsWith('global:'));
        const userBuckets = limits.filter(item => !item.key.startsWith('global:'));
        const boundedLimits = limits.length > 5000 ? [...globalBuckets, ...userBuckets.slice(-(5000 - globalBuckets.length))] : limits;
        await txn.put('rateLimits', boundedLimits);
        return json({ ok: true });
      }

      if (url.pathname === '/inspect-claim' && request.method === 'POST') {
        const username = String(body.username || '');
        const leases = (await txn.get('inspectLeases') || []).filter(item => item.expiresAt > now);
        if (!username) return json({ error: 'حساب معتبر نیست.' }, 400);
        const clientKey = String(body.clientKey || 'unknown').slice(0, 64);
        if (leases.some(item => item.username === username)) return json({ error: 'برای این حساب یک بررسی دیگر در حال انجام است.' }, 429);
        if (leases.some(item => item.clientKey === clientKey)) return json({ error: 'از این شبکه یک بررسی دیگر در حال انجام است.' }, 429);
        if (leases.length >= MAX_INSPECT_CONCURRENT) return json({ error: 'ظرفیت بررسی لینک‌ها تکمیل است؛ کمی بعد تلاش کن.' }, 429);
        const lease = { id: String(body.id || crypto.randomUUID()), username, clientKey, expiresAt: now + 20000 };
        leases.push(lease);
        await txn.put('inspectLeases', leases);
        return json({ ok: true, id: lease.id });
      }
      if (url.pathname === '/inspect-release' && request.method === 'POST') {
        const leases = (await txn.get('inspectLeases') || []).filter(item => item.id !== body.id);
        await txn.put('inspectLeases', leases);
        return json({ ok: true });
      }

      if (url.pathname === '/enqueue' && request.method === 'POST') {
        const pending = jobs.filter(item => item.status === 'queued' || item.status === 'downloading');
        const duplicate = pending.find(item => item.username === body.username && item.url === body.url);
        if (duplicate) return json({ job: publicJob(duplicate), position: pending.findIndex(item => item.id === duplicate.id) + 1, duplicate: true }, 200);
        if (pending.filter(item => item.username === body.username).length >= MAX_PENDING_PER_USER) return json({ error: 'هر حساب حداکثر می‌تواند دو دانلود منتظر یا فعال داشته باشد.' }, 429);
        const clientKey = String(body.clientKey || 'unknown').slice(0, 64);
        if (pending.filter(item => String(item.clientKey || 'unknown') === clientKey).length >= MAX_PENDING_PER_IP) return json({ error: 'ظرفیت صف برای این شبکه تکمیل شده است؛ کمی بعد دوباره تلاش کن.' }, 429);
        if (pending.length >= MAX_QUEUE_ITEMS) return json({ error: 'صف دانلود فعلاً پر است. کمی بعد دوباره تلاش کن.' }, 429);
        const terminal = jobs.filter(item => !['queued', 'downloading'].includes(item.status) && now - item.createdAt < 7 * 24 * 60 * 60 * 1000);
        const perUser = new Map();
        const userHistory = [];
        for (const item of terminal.sort((a, b) => b.createdAt - a.createdAt)) {
          const count = perUser.get(item.username) || 0;
          if (count < MAX_HISTORY_PER_USER) { userHistory.push(item); perUser.set(item.username, count + 1); }
        }
        const retainedHistory = userHistory.sort((a, b) => b.createdAt - a.createdAt).slice(0, MAX_HISTORY_GLOBAL);
        jobs.splice(0, jobs.length, ...pending, ...retainedHistory);
        const job = { ...body, clientKey, status: 'queued', position: pending.length + 1 };
        jobs.push(job);
        await txn.put('jobs', jobs);
        return json({ job: publicJob(job), position: job.position }, 201);
      }

      if (url.pathname === '/queue' && request.method === 'POST') {
        const own = jobs.filter(job => job.username === body.username && ['queued', 'downloading', 'completed', 'cancelled', 'interrupted', 'expired'].includes(job.status));
        const waiting = jobs.filter(job => job.status === 'queued');
        return json({ active: Boolean(active), nextJobId: waiting[0]?.id || null, queuedCount: waiting.length, jobs: own.map(job => ({ ...publicJob(job), position: job.status === 'queued' ? waiting.findIndex(item => item.id === job.id) + 1 : null })) });
      }

      const job = jobs.find(item => item.id === body.id && item.username === body.username);
      if (!job) return json({ error: 'درخواست دانلود پیدا نشد.' }, 404);
      if (url.pathname === '/job' && request.method === 'POST') {
        const position = job.status === 'queued' ? jobs.filter(item => item.status === 'queued' && item.createdAt <= job.createdAt).length : null;
        return json({ job: publicJob(job), position });
      }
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
        const day = new Date(now).toISOString().slice(0, 10);
        const usage = await txn.get('dailyUsage:' + job.username) || {};
        const current = usage.day === day ? usage.bytes : 0;
        const userRemaining = Math.max(0, MAX_DAILY_USER_BYTES - current);
        const clientKey = String(job.clientKey || 'unknown');
        const ipUsage = await txn.get('dailyIpUsage:' + clientKey) || {};
        const ipCurrent = ipUsage.day === day ? Number(ipUsage.bytes) || 0 : 0;
        const ipRemaining = Math.max(0, MAX_DAILY_IP_BYTES - ipCurrent);
        const remaining = Math.min(userRemaining, ipRemaining);
        if (!remaining) return json({ error: userRemaining ? 'سهمیه روزانه این شبکه برای انتقال به پایان رسیده است.' : 'سهمیه روزانه انتقال این حساب به پایان رسیده است.' }, 429);
        job.status = 'downloading';
        active = { id: job.id, username: job.username, clientKey, startedAt: now, maxBytes: Math.min(MAX_DOWNLOAD_BYTES, remaining), transferredBytes: 0 };
        await txn.put('jobs', jobs);
        await txn.put('active', active);
        return json({ url: job.url, kind: job.kind, filename: job.filename, maxBytes: active.maxBytes });
      }
      if (url.pathname === '/progress' && request.method === 'POST') {
        if (active?.id !== job.id || active.username !== job.username) return json({ error: 'قفل انتقال معتبر نیست.' }, 409);
        const nextBytes = Math.max(0, Math.min(Number(body.bytes) || 0, active.maxBytes));
        const previousBytes = Number(active.transferredBytes) || 0;
        if (nextBytes < previousBytes) return json({ error: 'شمارنده انتقال معتبر نیست.' }, 409);
        const delta = nextBytes - previousBytes;
        if (delta > 0) {
          const day = new Date(now).toISOString().slice(0, 10);
          const storedUsage = await txn.get('dailyUsage:' + job.username) || {};
          const current = storedUsage.day === day ? storedUsage.bytes : 0;
          const storedIpUsage = await txn.get('dailyIpUsage:' + active.clientKey) || {};
          const ipCurrent = storedIpUsage.day === day ? storedIpUsage.bytes : 0;
          if (current + delta > MAX_DAILY_USER_BYTES) return json({ error: 'سهمیه روزانه انتقال این حساب به پایان رسیده است.' }, 429);
          if (ipCurrent + delta > MAX_DAILY_IP_BYTES) return json({ error: 'سهمیه روزانه انتقال این شبکه به پایان رسیده است.' }, 429);
          await txn.put('dailyUsage:' + job.username, { day, bytes: current + delta });
          await txn.put('dailyIpUsage:' + active.clientKey, { day, bytes: ipCurrent + delta });
          active.transferredBytes = nextBytes;
          await txn.put('active', active);
        }
        return json({ ok: true, accountedBytes: nextBytes });
      }
      if (url.pathname === '/release' && request.method === 'POST') {
        if (active?.id === job.id && active.username === job.username) {
          const totalBytes = Math.max(0, Math.min(Number(body.bytes) || 0, active.maxBytes));
          const uncheckpointedBytes = Math.max(0, totalBytes - (Number(active.transferredBytes) || 0));
          if (uncheckpointedBytes > 0) {
            const day = new Date(now).toISOString().slice(0, 10);
            const storedUsage = await txn.get('dailyUsage:' + job.username) || {};
            const current = storedUsage.day === day ? storedUsage.bytes : 0;
            await txn.put('dailyUsage:' + job.username, { day, bytes: Math.min(MAX_DAILY_USER_BYTES, current + uncheckpointedBytes) });
            const storedIpUsage = await txn.get('dailyIpUsage:' + active.clientKey) || {};
            const ipCurrent = storedIpUsage.day === day ? storedIpUsage.bytes : 0;
            await txn.put('dailyIpUsage:' + active.clientKey, { day, bytes: Math.min(MAX_DAILY_IP_BYTES, ipCurrent + uncheckpointedBytes) });
          }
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
