import { getPulseSession } from './pulse-auth.js';

const MAX_PAGE_BYTES = 1_000_000;
const MAX_MEDIA_BYTES = 512 * 1024 * 1024;
const MAX_REDIRECTS = 4;
const MAX_QUEUE_SIZE = 50;
const MAX_USER_QUEUED = 3;
const LEASE_MS = 60 * 60 * 1000;

export function validatePublicMediaUrl(value, ownHost = '') {
  let url;
  try { url = new URL(String(value)); } catch { throw new Error('INVALID_URL'); }
  if (!['http:', 'https:'].includes(url.protocol)) throw new Error('UNSUPPORTED_PROTOCOL');
  if (url.username || url.password) throw new Error('URL_CREDENTIALS_NOT_ALLOWED');
  if (url.port && !((url.protocol === 'http:' && url.port === '80') || (url.protocol === 'https:' && url.port === '443'))) throw new Error('UNSUPPORTED_PORT');
  const host = url.hostname.toLowerCase().replace(/\.$/, '');
  if (!host || host.length > 253) throw new Error('INVALID_HOST');
  if (isLocalHostname(host) || isPrivateIpLiteral(host)) throw new Error('PRIVATE_DESTINATION');
  const currentHost = String(ownHost || '').toLowerCase().replace(/\.$/, '');
  if (currentHost && host === currentHost || host === 'redlighte.ir' || host.endsWith('.redlighte.ir')) throw new Error('SELF_FETCH_BLOCKED');
  url.hash = '';
  return url;
}

function isLocalHostname(host) {
  return host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') ||
    host.endsWith('.internal') || host.endsWith('.test') || host === 'metadata' ||
    host === 'metadata.google.internal';
}

function isPrivateIpLiteral(host) {
  if (host.startsWith('[') || host.includes(':')) return true;
  const parts = host.split('.');
  if (parts.length !== 4 || !parts.every(part => /^\d{1,3}$/.test(part) && Number(part) <= 255)) return false;
  const [a, b, c, d] = parts.map(Number);
  if (a === 0 || a === 10 || a === 127 || a >= 224) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && (b === 168 || (b === 0 && (c === 0 || c === 2)) || (b === 88 && c === 99))) return true;
  if (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) return true;
  if (a === 203 && b === 0 && c === 113) return true;
  if (a === 255 && b === 255 && c === 255 && d === 255) return true;
  return false;
}

export function extractMediaCandidates(html, pageUrl, ownHost = '') {
  const base = validatePublicMediaUrl(pageUrl, ownHost);
  const found = new Map();
  const add = (raw, type, meta = {}) => {
    if (typeof raw !== 'string' || !raw.trim()) return;
    const value = decodeHtml(raw.trim());
    if (/^(?:data:|blob:|javascript:)/i.test(value)) return;
    let url;
    try { url = validatePublicMediaUrl(new URL(value, base).href, ownHost); } catch { return; }
    const mediaType = type === 'video' ? 'video' : 'image';
    if (!found.has(url.href)) found.set(url.href, {
      url: url.href, type: mediaType,
      title: cleanText(meta.title || meta.alt || (mediaType === 'video' ? 'ویدیو' : 'تصویر'), 120),
      quality: cleanText(meta.quality || qualityFromDimensions(meta.width, meta.height), 40),
      width: positiveNumber(meta.width), height: positiveNumber(meta.height)
    });
  };

  const tags = html.match(/<(?:meta|video|source|img)\b[^>]*>/gi) || [];
  for (const tag of tags) {
    const attrs = parseAttributes(tag);
    const tagName = (tag.match(/^<\s*([a-z]+)/i) || [,''])[1].toLowerCase();
    const property = String(attrs.property || attrs.name || '').toLowerCase();
    const content = attrs.content || '';
    const mediaType = /video/.test(property) || tagName === 'video' || (tagName === 'source' && /video/i.test(attrs.type || '')) ? 'video' : 'image';
    if (tagName === 'meta') {
      if (/^(og:video(?::url)?|twitter:player:stream)$/.test(property)) add(content, 'video', { title: attrs.title });
      else if (/^(og:image(?::url)?|twitter:image|twitter:image:src)$/.test(property)) add(content, 'image', { title: attrs.title });
    } else if (tagName === 'video') {
      add(attrs.src, 'video', { title: attrs.title, width: attrs.width, height: attrs.height, quality: attrs['data-quality'] });
      add(attrs.poster, 'image', { title: attrs.title });
    } else if (tagName === 'source') {
      add(attrs.src, mediaType, { title: attrs.title, width: attrs.width, height: attrs.height, quality: attrs.label || attrs.res || attrs['data-quality'] });
    } else if (tagName === 'img') {
      add(attrs.src || attrs['data-src'] || firstSrcset(attrs.srcset), 'image', { title: attrs.alt });
    }
  }

  const scripts = html.match(/<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>[\s\S]*?<\/script>/gi) || [];
  for (const script of scripts) {
    const jsonText = script.replace(/^<script\b[^>]*>/i, '').replace(/<\/script>$/i, '');
    try {
      const visit = (value, inheritedType = '') => {
        if (!value || typeof value !== 'object') return;
        if (Array.isArray(value)) { value.forEach(item => visit(item, inheritedType)); return; }
        const schemaType = Array.isArray(value['@type']) ? value['@type'].join(' ') : String(value['@type'] || inheritedType);
        const kind = /video/i.test(schemaType) ? 'video' : 'image';
        if (typeof value.contentUrl === 'string') add(value.contentUrl, kind, { title: value.name, width: value.width, height: value.height });
        if (typeof value.thumbnailUrl === 'string') add(value.thumbnailUrl, 'image', { title: value.name });
        for (const child of Object.values(value)) if (child && typeof child === 'object') visit(child, schemaType);
      };
      visit(JSON.parse(jsonText));
    } catch { /* malformed JSON-LD is ignored */ }
  }
  return [...found.values()].slice(0, 40);
}

function parseAttributes(tag) {
  const attrs = {};
  const body = tag.replace(/^<\s*[a-z][\w:-]*/i, '').replace(/\/?>$/, '');
  const pattern = /([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>]+)))?/g;
  let match;
  while ((match = pattern.exec(body))) attrs[match[1].toLowerCase()] = decodeHtml(match[2] ?? match[3] ?? match[4] ?? '');
  return attrs;
}
function decodeHtml(value) {
  return String(value).replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');
}
function firstSrcset(value) { return String(value || '').split(',')[0]?.trim().split(/\s+/)[0] || ''; }
function cleanText(value, max) { return typeof value === 'string' ? value.replace(/[\u0000-\u001f<>]/g, ' ').trim().slice(0, max) : ''; }
function positiveNumber(value) { const n = Number(value); return Number.isFinite(n) && n > 0 && n < 100000 ? n : null; }
function qualityFromDimensions(width, height) { const h = positiveNumber(height); return h ? String(Math.round(h)) + 'p' : ''; }

async function fetchPublicUrl(value, ownHost, init = {}) {
  let current = validatePublicMediaUrl(value, ownHost);
  for (let redirects = 0; redirects <= MAX_REDIRECTS; redirects++) {
    // Cloudflare Workers' outbound proxy blocks private/internal network destinations.
    // Redirects are manual so every new hostname is validated before fetching it.
    const response = await fetch(current.href, {
      method: 'GET', redirect: 'manual', signal: init.signal,
      headers: init.headers || { Accept: 'text/html,application/xhtml+xml,video/*,image/*;q=0.9,*/*;q=0.2' }
    });
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('Location');
      if (!location || redirects === MAX_REDIRECTS) throw new Error('TOO_MANY_REDIRECTS');
      let next;
      try { next = new URL(location, current); } catch { throw new Error('INVALID_REDIRECT'); }
      current = validatePublicMediaUrl(next.href, ownHost);
      await response.body?.cancel();
      continue;
    }
    return { response, finalUrl: current.href };
  }
  throw new Error('TOO_MANY_REDIRECTS');
}

async function readLimitedText(response, limit) {
  const reader = response.body?.getReader();
  if (!reader) return '';
  const chunks = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) { await reader.cancel(); throw new Error('PAGE_TOO_LARGE'); }
      chunks.push(value);
    }
  } finally { try { reader.releaseLock(); } catch {} }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  return new TextDecoder().decode(bytes);
}

async function inspectPage(value, ownHost) {
  const url = validatePublicMediaUrl(value, ownHost);
  const fetched = await fetchPublicUrl(url.href, ownHost, { signal: AbortSignal.timeout(15000) });
  const response = fetched.response;
  if (!response.ok) throw new Error('SOURCE_HTTP_' + response.status);
  const contentType = String(response.headers.get('content-type') || '').toLowerCase();
  if (/^(?:video|image)\//.test(contentType)) {
    await response.body?.cancel();
    return [{ url: fetched.finalUrl, type: contentType.startsWith('video/') ? 'video' : 'image', title: safeFilename(fetched.finalUrl), quality: '', width: null, height: null }];
  }
  if (!contentType.includes('text/html') && !contentType.includes('application/xhtml+xml')) {
    await response.body?.cancel();
    throw new Error('UNSUPPORTED_SOURCE_TYPE');
  }
  const html = await readLimitedText(response, MAX_PAGE_BYTES);
  const media = extractMediaCandidates(html, fetched.finalUrl, ownHost);
  if (!media.length) throw new Error('NO_MEDIA_FOUND');
  return media;
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });
}
async function queueRequest(env, path, body, method = body ? 'POST' : 'GET') {
  if (!env.DOWNLOADER_QUEUE) throw new Error('QUEUE_NOT_CONFIGURED');
  const stub = env.DOWNLOADER_QUEUE.getByName('global');
  return stub.fetch('https://downloader-queue.internal' + path, {
    method, headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined
  });
}

export async function handleDownloaderApi(request, env, url) {
  if (!url.pathname.startsWith('/api/downloader/')) return null;
  if (!['GET', 'POST'].includes(request.method)) return json({ error: 'Method not allowed.' }, 405);
  const session = await getPulseSession(request, env);
  if (!session?.username) return json({ error: 'برای استفاده از دانلودر اول وارد حساب ردلایت شو.', code: 'AUTH_REQUIRED' }, 401);
  const owner = String(session.username).toLowerCase();
  const ownHost = url.hostname;

  try {
    if (url.pathname === '/api/downloader/jobs' && request.method === 'POST') {
      const body = await request.json().catch(() => null);
      if (!body || typeof body.url !== 'string' || body.url.length > 2048) return json({ error: 'آدرس معتبر وارد کن.' }, 400);
      let source;
      try { source = validatePublicMediaUrl(body.url.trim(), ownHost); }
      catch (error) { return json({ error: publicError(error), code: error.message }, 400); }
      let media;
      try { media = await inspectPage(source.href, ownHost); }
      catch (error) { return json({ error: publicError(error), code: error.message }, 422); }
      const queued = await queueRequest(env, '/enqueue', { owner, sourceUrl: source.href, media });
      return new Response(queued.body, { status: queued.status, headers: queued.headers });
    }
    if (url.pathname === '/api/downloader/queue') {
      const response = await queueRequest(env, '/queue?owner=' + encodeURIComponent(owner));
      return new Response(response.body, { status: response.status, headers: response.headers });
    }
    if (url.pathname === '/api/downloader/history') {
      const response = await queueRequest(env, '/history?owner=' + encodeURIComponent(owner));
      return new Response(response.body, { status: response.status, headers: response.headers });
    }

    const match = url.pathname.match(/^\/api\/downloader\/jobs\/([a-f0-9-]+)(?:\/(cancel|stream))?$/i);
    if (!match) return json({ error: 'Not found.' }, 404);
    const id = match[1];
    const action = match[2];
    if (!action && request.method === 'GET') {
      const response = await queueRequest(env, '/job/' + id + '?owner=' + encodeURIComponent(owner));
      return new Response(response.body, { status: response.status, headers: response.headers });
    }
    if (action === 'cancel' && request.method === 'POST') {
      const response = await queueRequest(env, '/cancel', { owner, id });
      return new Response(response.body, { status: response.status, headers: response.headers });
    }
    if (action === 'stream' && request.method === 'GET') {
      const mediaIndex = Number(url.searchParams.get('media') || 0);
      if (!Number.isInteger(mediaIndex) || mediaIndex < 0 || mediaIndex > 39) return json({ error: 'رسانه انتخاب‌شده معتبر نیست.' }, 400);
      const leaseResponse = await queueRequest(env, '/acquire', { owner, id, mediaIndex });
      if (!leaseResponse.ok) return new Response(leaseResponse.body, { status: leaseResponse.status, headers: leaseResponse.headers });
      const lease = await leaseResponse.json();
      let upstream;
      try {
        const headers = {};
        const range = request.headers.get('Range');
        if (range && /^bytes=\d*-\d*$/.test(range)) headers.Range = range;
        upstream = (await fetchPublicUrl(lease.media.url, ownHost, { headers })).response;
        const upstreamType = upstream.headers.get('content-type') || '';
        if (!upstream.ok || (!/^(?:video|image)\//i.test(upstreamType) && !/application\/octet-stream/i.test(upstreamType))) {
          await upstream.body?.cancel();
          await queueRequest(env, '/release', { owner, id, outcome: 'failed' });
          return json({ error: 'منبع فایل قابل دریافت برنگرداند.' }, 502);
        }
      } catch {
        await queueRequest(env, '/release', { owner, id, outcome: 'failed' }).catch(() => {});
        return json({ error: 'ارتباط با منبع رسانه برقرار نشد.' }, 502);
      }
      const reader = upstream.body?.getReader();
      if (!reader) {
        await queueRequest(env, '/release', { owner, id, outcome: 'failed' });
        return json({ error: 'فایل خالی است.' }, 502);
      }
      let bytes = 0;
      let released = false;
      const release = async outcome => {
        if (released) return;
        released = true;
        await queueRequest(env, '/release', { owner, id, outcome }).catch(() => {});
      };
      const stream = new ReadableStream({
        async pull(controller) {
          try {
            const result = await reader.read();
            if (result.done) { controller.close(); await release('completed'); return; }
            bytes += result.value.byteLength;
            if (bytes > MAX_MEDIA_BYTES) {
              await reader.cancel();
              controller.error(new Error('MEDIA_TOO_LARGE'));
              await release('failed');
              return;
            }
            controller.enqueue(result.value);
          } catch (error) {
            controller.error(error);
            await release('failed');
          }
        },
        async cancel(reason) {
          try { await reader.cancel(reason); } finally { await release('cancelled'); }
        }
      });
      const contentType = upstream.headers.get('content-type') || (lease.media.type === 'video' ? 'video/mp4' : 'image/*');
      const filename = safeFilename(lease.media.url);
      const asciiFilename = filename.replace(/[^\\x20-\\x7E]/g, '_');
      const headers = new Headers({
        'Content-Type': contentType,
        'Content-Disposition': 'attachment; filename="' + asciiFilename + '"; filename*=UTF-8\'\'' + encodeURIComponent(filename),
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff'
      });
      const length = Number(upstream.headers.get('content-length'));
      if (Number.isFinite(length) && length > 0 && length <= MAX_MEDIA_BYTES) headers.set('Content-Length', String(length));
      const range = upstream.headers.get('content-range');
      if (range && upstream.status === 206) headers.set('Content-Range', range);
      const acceptRanges = upstream.headers.get('accept-ranges');
      if (acceptRanges) headers.set('Accept-Ranges', acceptRanges);
      return new Response(stream, { status: upstream.status === 206 ? 206 : 200, headers });
    }
    return json({ error: 'Not found.' }, 404);
  } catch (error) {
    console.error('DOWNLOADER_API_ERROR', error?.message || 'unknown');
    return json({ error: 'سرویس دانلودر موقتاً در دسترس نیست.' }, 500);
  }
}

function publicError(error) {
  const messages = {
    INVALID_URL: 'آدرس واردشده معتبر نیست.',
    UNSUPPORTED_PROTOCOL: 'فقط لینک‌های HTTP و HTTPS پشتیبانی می‌شوند.',
    URL_CREDENTIALS_NOT_ALLOWED: 'لینک دارای اطلاعات ورود قابل قبول نیست.',
    UNSUPPORTED_PORT: 'پورت این آدرس پشتیبانی نمی‌شود.',
    PRIVATE_DESTINATION: 'آدرس‌های داخلی یا خصوصی قابل دریافت نیستند.',
    SELF_FETCH_BLOCKED: 'لینک خود ردلایت قابل دریافت نیست.',
    TOO_MANY_REDIRECTS: 'تعداد تغییر مسیرهای لینک بیش از حد مجاز است.',
    NO_MEDIA_FOUND: 'رسانه تصویری یا ویدیویی قابل‌دسترسی در این صفحه پیدا نشد.',
    PAGE_TOO_LARGE: 'حجم صفحه برای بررسی بیش از حد مجاز است.',
    UNSUPPORTED_SOURCE_TYPE: 'این صفحه از نوع قابل پشتیبانی نیست.'
  };
  return messages[error?.message] || 'امکان بررسی این لینک وجود ندارد.';
}
function safeFilename(value) {
  let name = 'redlighte-media';
  try { name = decodeURIComponent(new URL(value).pathname.split('/').pop() || name); } catch {}
  name = name.replace(/[\u0000-\u001f\u007f"\\/:*?<>|]/g, '_').trim().slice(0, 100) || 'redlighte-media';
  if (!/\.[a-z0-9]{1,8}$/i.test(name)) name += '.bin';
  return name;
}

export class DownloaderQueueDurableObject {
  constructor(state, env) { this.state = state; this.env = env; }

  async fetch(request) {
    if (this.state.blockConcurrencyWhile) return this.state.blockConcurrencyWhile(() => this.handleRequest(request));
    return this.handleRequest(request);
  }

  async handleRequest(request) {
    const url = new URL(request.url);
    const method = request.method;
    const body = method === 'POST' ? await request.json().catch(() => null) : null;
    const state = await this.readState();
    await this.expireLease(state);

    if (url.pathname === '/enqueue' && method === 'POST') {
      const cutoff = Date.now() - 14 * 24 * 60 * 60 * 1000;
      for (const [jobId, oldJob] of Object.entries(state.jobs)) {
        if (oldJob.finishedAt && Date.parse(oldJob.finishedAt) < cutoff && oldJob.id !== state.active?.id) delete state.jobs[jobId];
      }
      const owner = normalizeOwner(body?.owner);
      const media = Array.isArray(body?.media) ? body.media.slice(0, 40) : [];
      if (!owner || !media.length) return json({ error: 'Invalid job.' }, 400);
      if (state.queue.length >= MAX_QUEUE_SIZE) return json({ error: 'صف دانلود فعلاً پر است.' }, 429);
      const ownQueued = state.queue.filter(id => state.jobs[id]?.owner === owner).length;
      if (ownQueued >= MAX_USER_QUEUED) return json({ error: 'حداکثر سه دانلود هم‌زمان در صف برای هر حساب مجاز است.' }, 429);
      const safeMedia = [];
      for (const item of media) {
        try {
          const mediaUrl = validatePublicMediaUrl(item?.url, 'redlighte.ir');
          const type = item?.type === 'video' ? 'video' : 'image';
          safeMedia.push({
            url: mediaUrl.href, type,
            title: cleanText(item?.title || (type === 'video' ? 'ویدیو' : 'تصویر'), 120),
            quality: cleanText(item?.quality || '', 40),
            width: positiveNumber(item?.width), height: positiveNumber(item?.height)
          });
        } catch { /* discard invalid media candidates */ }
      }
      if (!safeMedia.length) return json({ error: 'No valid media.' }, 422);
      const id = crypto.randomUUID();
      const now = new Date().toISOString();
      const job = { id, owner, sourceUrl: String(body.sourceUrl || '').slice(0, 2048), media: safeMedia, status: 'queued', createdAt: now, finishedAt: null };
      state.jobs[id] = job;
      state.queue.push(id);
      await this.writeState(state);
      return json({ job: publicJob(job), position: state.queue.length }, 201);
    }

    if (url.pathname === '/queue' && method === 'GET') {
      const owner = normalizeOwner(url.searchParams.get('owner'));
      const ownJobs = Object.values(state.jobs).filter(job => job.owner === owner && ['queued', 'downloading'].includes(job.status))
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
        .map(job => ({ ...publicJob(job), position: job.status === 'downloading' ? 0 : state.queue.indexOf(job.id) + 1 }));
      return json({ queued: state.queue.length, active: !!state.active, jobs: ownJobs });
    }

    if (url.pathname === '/history' && method === 'GET') {
      const owner = normalizeOwner(url.searchParams.get('owner'));
      return json({ history: (state.history[owner] || []).slice(0, 50) });
    }

    if (url.pathname.startsWith('/job/') && method === 'GET') {
      const id = url.pathname.slice('/job/'.length);
      const job = state.jobs[id];
      if (!job || job.owner !== normalizeOwner(url.searchParams.get('owner'))) return json({ error: 'Not found.' }, 404);
      return json({ job: publicJob(job), position: job.status === 'queued' ? state.queue.indexOf(id) + 1 : 0, active: state.active?.id === id });
    }

    if (url.pathname === '/acquire' && method === 'POST') {
      const owner = normalizeOwner(body?.owner);
      const job = state.jobs[body?.id];
      if (!job || job.owner !== owner) return json({ error: 'Not found.' }, 404);
      if (state.active) return json({ error: 'Another download is active.', code: 'QUEUE_BUSY' }, 409);
      if (state.queue[0] !== job.id || job.status !== 'queued') return json({ error: 'This job is waiting in the global queue.', code: 'NOT_QUEUE_HEAD', position: state.queue.indexOf(job.id) + 1 }, 409);
      const mediaIndex = Number(body.mediaIndex);
      if (!Number.isInteger(mediaIndex) || mediaIndex < 0 || mediaIndex >= job.media.length) return json({ error: 'Invalid media.' }, 400);
      state.queue.shift();
      state.active = { id: job.id, owner, startedAt: Date.now(), leaseUntil: Date.now() + LEASE_MS };
      job.status = 'downloading';
      job.selectedMedia = mediaIndex;
      await this.writeState(state);
      if (this.state.storage.setAlarm) await this.state.storage.setAlarm(Date.now() + LEASE_MS);
      return json({ media: job.media[mediaIndex], job: publicJob(job) });
    }

    if (url.pathname === '/release' && method === 'POST') {
      if (!state.active || state.active.id !== body?.id || state.active.owner !== normalizeOwner(body?.owner)) return json({ error: 'Lease not found.' }, 409);
      await this.finishJob(state, state.jobs[state.active.id], ['completed', 'failed', 'cancelled'].includes(body?.outcome) ? body.outcome : 'failed');
      return json({ ok: true });
    }

    if (url.pathname === '/cancel' && method === 'POST') {
      const job = state.jobs[body?.id];
      if (!job || job.owner !== normalizeOwner(body?.owner)) return json({ error: 'Not found.' }, 404);
      if (state.active?.id === job.id) return json({ error: 'A running transfer must be cancelled by closing its download.' }, 409);
      if (job.status !== 'queued') return json({ error: 'Job is no longer queued.' }, 409);
      state.queue = state.queue.filter(id => id !== job.id);
      await this.finishJob(state, job, 'cancelled');
      return json({ ok: true, job: publicJob(job) });
    }
    return json({ error: 'Not found.' }, 404);
  }

  async alarm() {
    const state = await this.readState();
    if (state.active && state.active.leaseUntil <= Date.now()) await this.finishJob(state, state.jobs[state.active.id], 'failed');
  }

  async readState() {
    const stored = await this.state.storage.get('downloader-state');
    return stored && typeof stored === 'object'
      ? { jobs: stored.jobs || {}, queue: Array.isArray(stored.queue) ? stored.queue : [], active: stored.active || null, history: stored.history || {} }
      : { jobs: {}, queue: [], active: null, history: {} };
  }
  async writeState(state) { await this.state.storage.put('downloader-state', state); }
  async expireLease(state) {
    if (state.active && state.active.leaseUntil <= Date.now()) await this.finishJob(state, state.jobs[state.active.id], 'failed');
  }
  async finishJob(state, job, outcome) {
    if (!job) { state.active = null; await this.writeState(state); return; }
    job.status = outcome;
    job.finishedAt = new Date().toISOString();
    state.queue = state.queue.filter(id => id !== job.id);
    state.active = null;
    const list = state.history[job.owner] || [];
    list.unshift({ id: job.id, sourceUrl: job.sourceUrl, status: outcome, createdAt: job.createdAt, finishedAt: job.finishedAt, mediaCount: job.media.length });
    state.history[job.owner] = list.slice(0, 50);
    await this.writeState(state);
    if (this.state.storage.deleteAlarm) await this.state.storage.deleteAlarm();
  }
}

function normalizeOwner(value) { return typeof value === 'string' ? value.trim().toLowerCase().slice(0, 80) : ''; }
function publicJob(job) {
  return { id: job.id, sourceUrl: job.sourceUrl, media: job.media, status: job.status, createdAt: job.createdAt, finishedAt: job.finishedAt, selectedMedia: job.selectedMedia ?? null };
}
