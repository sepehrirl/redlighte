const MAX_MANIFEST_BYTES = 2 * 1024 * 1024;
const MAX_MANIFEST_LINES = 20_000;
const MAX_MEDIA_SEGMENTS = 9_000;
const MAX_MASTER_VARIANTS = 12;
const MAX_TRANSFER_SEGMENTS = 32;
const MAX_TRANSFER_DURATION_SECONDS = 5 * 60;

function parseAttributeList(value) {
  const result = {};
  const pattern = /([A-Z0-9-]+)=(\"[^\"]*\"|[^,]*)/gi;
  for (const match of value.matchAll(pattern)) {
    const raw = match[2].trim();
    result[match[1].toLowerCase()] = raw.startsWith('\"') && raw.endsWith('\"') ? raw.slice(1, -1) : raw;
  }
  return result;
}

function resolveHttpUrl(value, baseUrl, isSafeUrl) {
  const url = new URL(value, baseUrl);
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password ||
      (typeof isSafeUrl === 'function' && !isSafeUrl(url.href))) {
    throw new TypeError('HLS resource URL is not an allowed HTTP(S) URL.');
  }
  return url.href;
}

function addFeature(features, name) {
  if (!features.includes(name)) features.push(name);
}

export function parseHlsManifest(input, manifestUrl, isSafeUrl) {
  if (typeof input !== 'string' || !input.trim() || input.length > MAX_MANIFEST_BYTES) {
    throw new TypeError('HLS manifest is empty or exceeds the size limit.');
  }
  const lines = input.replace(/^\uFEFF/, '').split(/\r?\n/).map(line => line.trim());
  if (lines.length > MAX_MANIFEST_LINES || lines[0] !== '#EXTM3U') {
    throw new TypeError('Invalid HLS manifest.');
  }

  let base;
  try { base = new URL(manifestUrl); } catch { throw new TypeError('Invalid manifest URL.'); }
  if (!['http:', 'https:'].includes(base.protocol) || base.username || base.password ||
      (typeof isSafeUrl === 'function' && !isSafeUrl(base.href))) {
    throw new TypeError('Invalid manifest URL.');
  }

  const variants = [];
  const segments = [];
  const unsupportedFeatures = [];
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
    if (line.startsWith('#EXT-X-SESSION-KEY:') || line.startsWith('#EXT-X-KEY:')) {
      const attrs = parseAttributeList(line.slice(line.indexOf(':') + 1));
      if (attrs.uri) resolveHttpUrl(attrs.uri, base.href, isSafeUrl);
      if ((attrs.method || '').toUpperCase() !== 'NONE') encrypted = true;
      // Key URIs are validated but intentionally never returned as downloadable media resources.
      continue;
    }
    if (line.startsWith('#EXT-X-MAP:')) {
      const attrs = parseAttributeList(line.slice(line.indexOf(':') + 1));
      if (attrs.uri) resolveHttpUrl(attrs.uri, base.href, isSafeUrl);
      addFeature(unsupportedFeatures, 'initialization-map');
      continue;
    }
    if (line.startsWith('#EXT-X-BYTERANGE:')) {
      addFeature(unsupportedFeatures, 'byte-range');
      continue;
    }
    if (line.startsWith('#EXT-X-PART:') || line.startsWith('#EXT-X-PRELOAD-HINT:') ||
        line.startsWith('#EXT-X-SERVER-CONTROL:')) {
      addFeature(unsupportedFeatures, 'low-latency-parts');
      if (line.startsWith('#EXT-X-PART:') || line.startsWith('#EXT-X-PRELOAD-HINT:')) {
        const attrs = parseAttributeList(line.slice(line.indexOf(':') + 1));
        if (attrs.uri) resolveHttpUrl(attrs.uri, base.href, isSafeUrl);
      }
      continue;
    }
    if (line.startsWith('#EXT-X-I-FRAME-STREAM-INF:')) {
      const attrs = parseAttributeList(line.slice(line.indexOf(':') + 1));
      if (attrs.uri) resolveHttpUrl(attrs.uri, base.href, isSafeUrl);
      addFeature(unsupportedFeatures, 'iframe-playlists');
      continue;
    }
    if (line.startsWith('#EXTINF:')) {
      const raw = line.slice(line.indexOf(':') + 1).split(',')[0];
      const parsed = Number(raw);
      pendingDuration = Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
      continue;
    }
    if (line.startsWith('#EXT-X-MEDIA:')) {
      const attrs = parseAttributeList(line.slice(line.indexOf(':') + 1));
      if (attrs.uri) resolveHttpUrl(attrs.uri, base.href, isSafeUrl);
      addFeature(unsupportedFeatures, 'alternate-renditions');
      continue;
    }
    if (line === '#EXT-X-DISCONTINUITY') {
      addFeature(unsupportedFeatures, 'discontinuities');
      continue;
    }
    if (line === '#EXT-X-ENDLIST') { endList = true; continue; }
    if (line === '#EXT-X-INDEPENDENT-SEGMENTS') { independentSegments = true; continue; }
    if (line.startsWith('#')) continue;

    const url = resolveHttpUrl(line, base.href, isSafeUrl);
    if (pendingVariant) {
      const resolution = /^(\d+)x(\d+)$/i.exec(pendingVariant.resolution || '');
      if (variants.length >= MAX_MASTER_VARIANTS) {
        throw new TypeError('HLS master playlist exceeds the variant limit.');
      }
      variants.push({
        url,
        bandwidth: Number(pendingVariant.bandwidth) || null,
        averageBandwidth: Number(pendingVariant['average-bandwidth']) || null,
        width: resolution ? Number(resolution[1]) : null,
        height: resolution ? Number(resolution[2]) : null,
        codecs: pendingVariant.codecs || null,
        frameRate: Number(pendingVariant['frame-rate']) || null,
        audioGroup: pendingVariant.audio || null,
        subtitlesGroup: pendingVariant.subtitles || null
      });
      pendingVariant = null;
    } else {
      if (segments.length >= MAX_MEDIA_SEGMENTS) {
        throw new TypeError('HLS media playlist exceeds the segment limit.');
      }
      const segmentDuration = pendingDuration ?? 0;
      segments.push({ url, duration: segmentDuration });
      duration += segmentDuration;
      pendingDuration = null;
    }
  }

  if (pendingVariant) throw new TypeError('HLS variant is missing its playlist URI.');
  if (encrypted) addFeature(unsupportedFeatures, 'encryption');
  if (variants.length) {
    return {
      type: 'master',
      variants,
      encrypted,
      independentSegments,
      unsupportedFeatures,
      transferSupported: false
    };
  }
  if (!segments.length) throw new TypeError('HLS manifest contains no media segments or variants.');
  if (!endList) addFeature(unsupportedFeatures, 'live-playlist');
  const simpleTsVOD = endList && !encrypted && unsupportedFeatures.length === 0 &&
    segments.length <= MAX_TRANSFER_SEGMENTS && duration > 0 && duration <= MAX_TRANSFER_DURATION_SECONDS &&
    segments.every(segment => segment.duration > 0 && new URL(segment.url).pathname.toLowerCase().endsWith('.ts'));
  return {
    type: 'media',
    segments,
    duration,
    endList,
    encrypted,
    independentSegments,
    unsupportedFeatures,
    transferSupported: simpleTsVOD,
    container: simpleTsVOD ? 'mpegts' : null
  };
}


export function createHlsSegmentStream(manifest, fetchSegment, { maxBytes = 512 * 1024 * 1024 } = {}) {
  if (!manifest || manifest.type !== 'media' || manifest.transferSupported !== true ||
      !Array.isArray(manifest.segments) || typeof fetchSegment !== 'function' ||
      !Number.isSafeInteger(maxBytes) || maxBytes <= 0) {
    throw new TypeError('HLS playlist is not eligible for safe segment transfer.');
  }

  let segmentIndex = 0;
  let reader = null;
  let transferred = 0;
  let closed = false;

  const cancelCurrent = async reason => {
    closed = true;
    if (reader) {
      await reader.cancel(reason).catch(() => {});
      reader.releaseLock();
      reader = null;
    }
  };

  return new ReadableStream({
    async pull(controller) {
      if (closed) return;
      try {
        while (true) {
          if (!reader) {
            if (segmentIndex >= manifest.segments.length) {
              closed = true;
              controller.close();
              return;
            }
            const segment = manifest.segments[segmentIndex++];
            const response = await fetchSegment(segment.url);
            if (!response || response.status !== 200 || !response.body) {
              await response?.body?.cancel().catch(() => {});
              throw new Error('HLS segment request failed.');
            }
            const type = (response.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
            if (!(type === 'video/mp2t' || type === 'application/octet-stream')) {
              await response.body.cancel().catch(() => {});
              throw new Error('HLS segment returned an unsupported content type.');
            }
            const declared = Number(response.headers.get('content-length') || 0);
            if (declared > maxBytes - transferred) {
              await response.body.cancel().catch(() => {});
              throw new Error('HLS transfer size limit exceeded.');
            }
            reader = response.body.getReader();
          }

          const { done, value } = await reader.read();
          if (done) {
            reader.releaseLock();
            reader = null;
            continue;
          }
          transferred += value.byteLength;
          if (transferred > maxBytes) throw new Error('HLS transfer size limit exceeded.');
          controller.enqueue(value);
          return;
        }
      } catch (error) {
        await cancelCurrent(error);
        controller.error(error);
      }
    },
    async cancel(reason) {
      await cancelCurrent(reason);
    }
  });
}


export function selectHlsVariant(manifest, selectedUrl) {
  if (!manifest || manifest.type !== 'master' || manifest.encrypted ||
      !Array.isArray(manifest.unsupportedFeatures) || manifest.unsupportedFeatures.length > 0 ||
      !Array.isArray(manifest.variants) || manifest.variants.length === 0 ||
      manifest.variants.length > MAX_MASTER_VARIANTS || typeof selectedUrl !== 'string') {
    return null;
  }
  const variant = manifest.variants.find(item => item.url === selectedUrl);
  if (!variant || variant.audioGroup || variant.subtitlesGroup) return null;
  return { ...variant };
}
