const MEDIA_PATH = /\.(?:mp4|webm|mov|m4v|m3u8|mp3|m4a|aac|ogg|wav)(?:$|[?#])/i;

function readAttributes(source) {
  const attributes = Object.create(null);
  const pattern = /([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;
  let match;
  while ((match = pattern.exec(source))) {
    const name = match[1].toLowerCase();
    if (!(name in attributes)) attributes[name] = match[2] ?? match[3] ?? match[4] ?? '';
  }
  return attributes;
}

export function extractHtml5MediaCandidates(html, pageUrl, isSafeUrl) {
  if (typeof html !== 'string' || typeof isSafeUrl !== 'function') return [];
  let base;
  try { base = new URL(pageUrl); } catch { return []; }
  if (!['http:', 'https:'].includes(base.protocol)) return [];

  const found = new Map();
  const tags = /<(video|source)\b([^>]*)>/gi;
  let match;
  while ((match = tags.exec(html)) && found.size < 30) {
    const tag = match[1].toLowerCase();
    const attrs = readAttributes(match[2]);
    const raw = attrs.src || attrs['data-src'] || attrs['data-original'];
    if (!raw) continue;
    try {
      const url = new URL(raw.replaceAll('&amp;', '&'), base);
      if (!isSafeUrl(url.href) || !MEDIA_PATH.test(url.href)) continue;
      const hls = /\.m3u8(?:$|[?#])/i.test(url.href) ||
        /mpegurl/i.test(attrs.type || '');
      const item = {
        url: url.href,
        kind: 'video',
        source: 'html5',
        format: hls ? 'hls' : 'file',
        downloadable: !hls
      };
      if (hls) item.reason = 'پخش HLS شناسایی شد؛ دریافت و تبدیل قطعه‌های استریم هنوز در این نسخه فعال نیست.';
      if (!found.has(url.href)) found.set(url.href, item);
    } catch {}
  }
  return [...found.values()];
}
