const MAX_FORMATS = 12;

function readPlayerResponse(html) {
  const marker = 'ytInitialPlayerResponse';
  const markerAt = html.indexOf(marker);
  if (markerAt < 0) return null;
  const start = html.indexOf('{', markerAt + marker.length);
  if (start < 0) return null;
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let index = start; index < html.length; index++) {
    const char = html[index];
    if (inString) {
      if (escaped) escaped = false;
      else if (char === '\\') escaped = true;
      else if (char === '"') inString = false;
      continue;
    }
    if (char === '"') inString = true;
    else if (char === '{') depth++;
    else if (char === '}' && --depth === 0) {
      try { return JSON.parse(html.slice(start, index + 1)); } catch { return null; }
    }
  }
  return null;
}

export function extractYouTubeMediaCandidates(html, pageUrl, isSafeUrl) {
  if (typeof html !== 'string' || typeof isSafeUrl !== 'function') return [];
  let page;
  try { page = new URL(pageUrl); } catch { return []; }
  if (!['youtube.com', 'youtu.be', 'youtube-nocookie.com'].some(host => page.hostname === host || page.hostname.endsWith('.' + host))) return [];

  const player = readPlayerResponse(html);
  if (!player?.streamingData) return [];
  const streaming = player.streamingData;
  const encrypted = Boolean(streaming.drmFamilies?.length || streaming.drmFamily || player.playabilityStatus?.status === 'LOGIN_REQUIRED');
  const formats = Array.isArray(streaming.formats) ? streaming.formats : [];
  const candidates = [];
  const seen = new Set();

  if (!encrypted) {
    for (const format of formats) {
      if (candidates.length >= MAX_FORMATS) break;
      if (typeof format.url !== 'string' || format.signatureCipher || format.cipher) continue;
      if (typeof format.mimeType !== 'string' || !format.mimeType.startsWith('video/')) continue;
      try {
        const media = new URL(format.url);
        if (!isSafeUrl(media.href) || !['http:', 'https:'].includes(media.protocol)) continue;
        if (seen.has(media.href)) continue;
        seen.add(media.href);
        candidates.push({
          url: media.href,
          kind: 'video',
          source: 'youtube',
          format: 'direct',
          downloadable: true,
          qualityLabel: String(format.qualityLabel || (format.height ? format.height + 'p' : 'کیفیت نامشخص')),
          height: Number.isFinite(Number(format.height)) ? Number(format.height) : null,
          fps: Number.isFinite(Number(format.fps)) ? Number(format.fps) : null,
          mimeType: format.mimeType
        });
      } catch {}
    }
  }

  if (candidates.length) return candidates;
  return [{
    url: page.href,
    kind: 'video',
    source: 'youtube',
    downloadable: false,
    reason: encrypted
      ? 'این ویدیو به ورود یا حفاظت DRM نیاز دارد و توسط ردلایت دریافت نمی‌شود.'
      : 'YouTube لینک مستقیمِ قابل‌استفاده ارائه نکرد؛ فرمت‌های رمزگذاری‌شده یا استریم‌های جداگانه در این نسخه پردازش نمی‌شوند.'
  }];
}
