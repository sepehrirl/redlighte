const MEDIA_URL = /\.(?:mp4|webm|mov|m4v|mp3|m4a|aac|ogg|wav|jpe?g|png|webp|avif|gif)(?:$|[?#])/i;

function attributes(source) {
  const result = Object.create(null);
  const pattern = /([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;
  let match;
  while ((match = pattern.exec(source))) {
    const key = match[1].toLowerCase();
    if (!(key in result)) result[key] = match[2] ?? match[3] ?? match[4] ?? '';
  }
  return result;
}

export function extractInstagramMediaCandidates(html, pageUrl, isSafeUrl) {
  if (typeof html !== 'string' || typeof isSafeUrl !== 'function') return [];
  let page;
  try { page = new URL(pageUrl); } catch { return []; }
  if (!['instagram.com', 'instagr.am'].some(host => page.hostname === host || page.hostname.endsWith('.' + host))) return [];

  const found = new Map();
  const tags = /<meta\b([^>]*)>/gi;
  const accepted = new Map([
    ['og:video', 'video'],
    ['og:video:url', 'video'],
    ['og:video:secure_url', 'video'],
    ['twitter:player:stream', 'video'],
    ['og:image', 'image'],
    ['og:image:secure_url', 'image'],
    ['twitter:image', 'image']
  ]);
  let match;
  while ((match = tags.exec(html)) && found.size < 10) {
    const attrs = attributes(match[1]);
    const property = (attrs.property || attrs.name || '').toLowerCase();
    const kind = accepted.get(property);
    const raw = attrs.content;
    if (!kind || !raw) continue;
    try {
      const url = new URL(raw.replaceAll('&amp;', '&'), page);
      if (!['http:', 'https:'].includes(url.protocol) || !isSafeUrl(url.href) || !MEDIA_URL.test(url.href)) continue;
      if (!found.has(url.href)) {
        found.set(url.href, {
          url: url.href,
          kind,
          source: 'instagram',
          format: 'direct',
          downloadable: true
        });
      }
    } catch {}
  }

  if (found.size) return [...found.values()];
  return [{
    url: page.href,
    kind: 'video',
    source: 'instagram',
    downloadable: false,
    reason: 'این صفحه لینک مستقیم رسانهٔ عمومی و قابل‌دسترسی ارائه نکرد؛ ردلایت ورود یا محدودیت دسترسی اینستاگرام را دور نمی‌زند.'
  }];
}
