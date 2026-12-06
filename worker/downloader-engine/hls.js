const MAX_MANIFEST_BYTES = 2 * 1024 * 1024;
const MAX_MANIFEST_LINES = 20_000;

function parseAttributeList(value) {
  const result = {};
  const pattern = /([A-Z0-9-]+)=("[^"]*"|[^,]*)/gi;
  for (const match of value.matchAll(pattern)) {
    const raw = match[2].trim();
    result[match[1].toLowerCase()] = raw.startsWith('"') && raw.endsWith('"') ? raw.slice(1, -1) : raw;
  }
  return result;
}

function resolveHttpUrl(value, baseUrl) {
  const url = new URL(value, baseUrl);
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) {
    throw new TypeError('HLS resource URL is not an allowed HTTP(S) URL.');
  }
  return url.href;
}

export function parseHlsManifest(input, manifestUrl) {
  if (typeof input !== 'string' || !input.trim() || input.length > MAX_MANIFEST_BYTES) {
    throw new TypeError('HLS manifest is empty or exceeds the size limit.');
  }
  const lines = input.replace(/^\uFEFF/, '').split(/\r?\n/).map(line => line.trim());
  if (lines.length > MAX_MANIFEST_LINES || lines[0] !== '#EXTM3U') {
    throw new TypeError('Invalid HLS manifest.');
  }
  const base = new URL(manifestUrl);
  if (!['http:', 'https:'].includes(base.protocol)) throw new TypeError('Invalid manifest URL.');
  const variants = [];
  const segments = [];
  let pendingVariant = null;
  let pendingDuration = null;
  let duration = 0;
  let endList = false;
  let encrypted = false;
  let independentSegments = false;

  for (const line of lines.slice(1)) {
    if (!line) continue;
    if (line.startsWith('#EXT-X-STREAM-INF:')) {
      pendingVariant = parseAttributeList(line.slice(line.indexOf(':') + 1));
      continue;
    }
    if (line.startsWith('#EXTINF:')) {
      const raw = line.slice(line.indexOf(':') + 1).split(',')[0];
      const parsed = Number(raw);
      pendingDuration = Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
      continue;
    }
    if (line.startsWith('#EXT-X-KEY:')) {
      const attrs = parseAttributeList(line.slice(line.indexOf(':') + 1));
      if ((attrs.method || '').toUpperCase() !== 'NONE') encrypted = true;
      continue;
    }
    if (line === '#EXT-X-ENDLIST') { endList = true; continue; }
    if (line === '#EXT-X-INDEPENDENT-SEGMENTS') { independentSegments = true; continue; }
    if (line.startsWith('#')) continue;

    const url = resolveHttpUrl(line, base.href);
    if (pendingVariant) {
      const resolution = /^(\d+)x(\d+)$/i.exec(pendingVariant.resolution || '');
      variants.push({
        url,
        bandwidth: Number(pendingVariant.bandwidth) || null,
        averageBandwidth: Number(pendingVariant['average-bandwidth']) || null,
        width: resolution ? Number(resolution[1]) : null,
        height: resolution ? Number(resolution[2]) : null,
        codecs: pendingVariant.codecs || null,
        frameRate: Number(pendingVariant['frame-rate']) || null
      });
      pendingVariant = null;
    } else {
      const segmentDuration = pendingDuration ?? 0;
      segments.push({ url, duration: segmentDuration });
      duration += segmentDuration;
      pendingDuration = null;
    }
  }

  if (pendingVariant) throw new TypeError('HLS variant is missing its playlist URI.');
  if (variants.length) return { type: 'master', variants, encrypted: false, independentSegments };
  if (!segments.length) throw new TypeError('HLS manifest contains no media segments or variants.');
  return { type: 'media', segments, duration, endList, encrypted, independentSegments };
}
