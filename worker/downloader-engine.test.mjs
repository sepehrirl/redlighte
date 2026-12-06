import test from 'node:test';
import assert from 'node:assert/strict';
import { parseHlsManifest, resolveExtractor, createExtractorRegistry } from './downloader-engine/index.js';

test('parses HLS master variants and resolves relative playlist URLs', () => {
  const manifest = `#EXTM3U
#EXT-X-VERSION:3
#EXT-X-STREAM-INF:BANDWIDTH=2800000,AVERAGE-BANDWIDTH=2500000,RESOLUTION=1280x720,CODECS="avc1.4d401f,mp4a.40.2"
720/index.m3u8
#EXT-X-STREAM-INF:BANDWIDTH=850000,RESOLUTION=640x360
../360/index.m3u8
`;
  const result = parseHlsManifest(manifest, 'https://cdn.example.test/hls/master.m3u8');
  assert.equal(result.type, 'master');
  assert.equal(result.variants.length, 2);
  assert.equal(result.variants[0].height, 720);
  assert.equal(result.variants[0].bandwidth, 2800000);
  assert.equal(result.variants[0].url, 'https://cdn.example.test/hls/720/index.m3u8');
  assert.equal(result.variants[1].height, 360);
});

test('parses media playlists without treating segments as a downloadable single file', () => {
  const manifest = `#EXTM3U
#EXT-X-TARGETDURATION:6
#EXTINF:5.5,
seg-001.ts
#EXTINF:4.5,
seg-002.ts
#EXT-X-ENDLIST
`;
  const result = parseHlsManifest(manifest, 'https://cdn.example.test/v/playlist.m3u8');
  assert.equal(result.type, 'media');
  assert.equal(result.segments.length, 2);
  assert.equal(result.segments[0].url, 'https://cdn.example.test/v/seg-001.ts');
  assert.equal(result.duration, 10);
  assert.equal(result.endList, true);
});

test('rejects malformed or non-HLS manifest input', () => {
  assert.throws(() => parseHlsManifest('', 'https://cdn.example.test/a.m3u8'));
  assert.throws(() => parseHlsManifest('<html>not a playlist</html>', 'https://cdn.example.test/a.m3u8'));
});

test('resolves exact and subdomain extractor matches without matching lookalike domains', () => {
  const registry = createExtractorRegistry([
    { id: 'example', hosts: ['example.test'], match: () => true }
  ]);
  assert.equal(resolveExtractor('https://example.test/watch/1', registry)?.id, 'example');
  assert.equal(resolveExtractor('https://cdn.example.test/video', registry)?.id, 'example');
  assert.equal(resolveExtractor('https://example.test.evil.invalid/watch', registry), null);
});

test('does not select an extractor when the input URL is invalid', () => {
  const registry = createExtractorRegistry([{ id: 'all', hosts: ['example.test'], match: () => true }]);
  assert.equal(resolveExtractor('javascript:alert(1)', registry), null);
});


test('detects encryption declared in a master playlist session key', () => {
  const manifest = `#EXTM3U
#EXT-X-SESSION-KEY:METHOD=AES-128,URI="keys/session.key"
#EXT-X-STREAM-INF:BANDWIDTH=900000,RESOLUTION=640x360
low/index.m3u8
`;
  const result = parseHlsManifest(manifest, 'https://cdn.example.test/master.m3u8');
  assert.equal(result.type, 'master');
  assert.equal(result.encrypted, true);
  assert.equal(result.transferSupported, false);
  assert.ok(result.unsupportedFeatures.includes('encryption'));
});

test('flags encrypted media playlists and never exposes key URLs as media segments', () => {
  const manifest = `#EXTM3U
#EXT-X-KEY:METHOD=AES-128,URI="https://keys.example.test/key"
#EXTINF:4,
seg-1.ts
#EXT-X-ENDLIST
`;
  const result = parseHlsManifest(manifest, 'https://cdn.example.test/v/index.m3u8');
  assert.equal(result.encrypted, true);
  assert.deepEqual(result.segments.map(item => item.url), ['https://cdn.example.test/v/seg-1.ts']);
  assert.equal(result.transferSupported, false);
});

test('flags fragmented MP4 initialization maps and byte ranges as unsupported transfer features', () => {
  const manifest = `#EXTM3U
#EXT-X-MAP:URI="init.mp4"
#EXT-X-BYTERANGE:1000@0
#EXTINF:4,
media.mp4
#EXT-X-ENDLIST
`;
  const result = parseHlsManifest(manifest, 'https://cdn.example.test/v/index.m3u8');
  assert.ok(result.unsupportedFeatures.includes('initialization-map'));
  assert.ok(result.unsupportedFeatures.includes('byte-range'));
  assert.equal(result.transferSupported, false);
});

test('flags low-latency HLS parts instead of silently omitting them', () => {
  const manifest = `#EXTM3U
#EXT-X-PART:DURATION=0.5,URI="part-1.m4s"
#EXTINF:2,
seg-1.ts
#EXT-X-ENDLIST
`;
  const result = parseHlsManifest(manifest, 'https://cdn.example.test/v/index.m3u8');
  assert.ok(result.unsupportedFeatures.includes('low-latency-parts'));
  assert.equal(result.transferSupported, false);
});

test('rejects unsafe HLS resource URLs using the caller safety policy', () => {
  const manifest = `#EXTM3U
#EXTINF:4,
https://private.example.test/seg.ts
#EXT-X-ENDLIST
`;
  assert.throws(() => parseHlsManifest(
    manifest,
    'https://cdn.example.test/v/index.m3u8',
    value => !value.includes('private.example.test')
  ), /allowed/);
});

test('bounds media playlist segment count', () => {
  const lines = ['#EXTM3U'];
  for (let index = 0; index < 9001; index++) lines.push('#EXTINF:1,', `seg-${index}.ts`);
  assert.throws(() => parseHlsManifest(lines.join('\n'), 'https://cdn.example.test/v/index.m3u8'), /segment limit/);
});


test('validates key resource URLs even though key material is never downloaded', () => {
  const manifest = `#EXTM3U
#EXT-X-KEY:METHOD=AES-128,URI="https://private.example.test/key"
#EXTINF:4,
seg-1.ts
#EXT-X-ENDLIST
`;
  assert.throws(() => parseHlsManifest(
    manifest,
    'https://cdn.example.test/v/index.m3u8',
    value => !value.includes('private.example.test')
  ), /allowed/);
});


test('marks only bounded unencrypted VOD MPEG-TS playlists as transferable', () => {
  const manifest = `#EXTM3U
#EXTINF:4,
one.ts
#EXTINF:4,
two.ts
#EXT-X-ENDLIST
`;
  const result = parseHlsManifest(manifest, 'https://cdn.example.test/v/index.m3u8');
  assert.equal(result.transferSupported, true);
  assert.equal(result.container, 'mpegts');
});

test('does not mark live, encrypted, fMP4, or non-TS playlists as transferable', () => {
  const live = parseHlsManifest('#EXTM3U\n#EXTINF:4,\none.ts', 'https://cdn.example.test/live.m3u8');
  const encrypted = parseHlsManifest('#EXTM3U\n#EXT-X-KEY:METHOD=AES-128,URI="key"\n#EXTINF:4,\none.ts\n#EXT-X-ENDLIST', 'https://cdn.example.test/e.m3u8');
  const fmp4 = parseHlsManifest('#EXTM3U\n#EXT-X-MAP:URI="init.mp4"\n#EXTINF:4,\none.m4s\n#EXT-X-ENDLIST', 'https://cdn.example.test/f.m3u8');
  const mp4 = parseHlsManifest('#EXTM3U\n#EXTINF:4,\none.mp4\n#EXT-X-ENDLIST', 'https://cdn.example.test/m.m3u8');
  assert.equal(live.transferSupported, false);
  assert.equal(encrypted.transferSupported, false);
  assert.equal(fmp4.transferSupported, false);
  assert.equal(mp4.transferSupported, false);
});

test('streams HLS MPEG-TS segments sequentially without buffering the complete output', async () => {
  const { createHlsSegmentStream } = await import('./downloader-engine/index.js');
  const manifest = parseHlsManifest('#EXTM3U\n#EXTINF:2,\none.ts\n#EXTINF:2,\ntwo.ts\n#EXT-X-ENDLIST', 'https://cdn.example.test/v/index.m3u8');
  const requested = [];
  const stream = createHlsSegmentStream(manifest, async url => {
    requested.push(url);
    return new Response(url.endsWith('one.ts') ? new Uint8Array([1, 2]) : new Uint8Array([3, 4]), {
      status: 200, headers: { 'Content-Type': 'video/mp2t' }
    });
  }, { maxBytes: 16 });
  const reader = stream.getReader();
  const output = [];
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    output.push(...value);
  }
  assert.deepEqual(output, [1, 2, 3, 4]);
  assert.deepEqual(requested, manifest.segments.map(item => item.url));
});

test('stops HLS transfer when a segment is not a successful media response', async () => {
  const { createHlsSegmentStream } = await import('./downloader-engine/index.js');
  const manifest = parseHlsManifest('#EXTM3U\n#EXTINF:2,\none.ts\n#EXT-X-ENDLIST', 'https://cdn.example.test/v/index.m3u8');
  const stream = createHlsSegmentStream(manifest, async () => new Response('redirect', { status: 302 }), { maxBytes: 16 });
  await assert.rejects(async () => {
    const reader = stream.getReader();
    await reader.read();
  }, /segment request failed/);
});

test('enforces the aggregate HLS transfer byte ceiling', async () => {
  const { createHlsSegmentStream } = await import('./downloader-engine/index.js');
  const manifest = parseHlsManifest('#EXTM3U\n#EXTINF:2,\none.ts\n#EXT-X-ENDLIST', 'https://cdn.example.test/v/index.m3u8');
  const stream = createHlsSegmentStream(manifest, async () => new Response(new Uint8Array(9), {
    status: 200, headers: { 'Content-Type': 'video/mp2t' }
  }), { maxBytes: 8 });
  await assert.rejects(async () => {
    const reader = stream.getReader();
    while (!(await reader.read()).done) {}
  }, /transfer size limit/);
});


test('keeps HLS transfer disabled above the Workers-safe segment and duration budget', () => {
  const segments = ['#EXTM3U'];
  for (let index = 0; index < 33; index++) segments.push('#EXTINF:4,', `seg-${index}.ts`);
  segments.push('#EXT-X-ENDLIST');
  const tooMany = parseHlsManifest(segments.join('\n'), 'https://cdn.example.test/v/index.m3u8');
  assert.equal(tooMany.transferSupported, false);

  const tooLong = parseHlsManifest(
    '#EXTM3U\n#EXTINF:301,\nlong.ts\n#EXT-X-ENDLIST',
    'https://cdn.example.test/long.m3u8'
  );
  assert.equal(tooLong.transferSupported, false);
});


test('rejects partial-content responses for HLS segments', async () => {
  const { createHlsSegmentStream } = await import('./downloader-engine/index.js');
  const manifest = parseHlsManifest('#EXTM3U\n#EXTINF:2,\none.ts\n#EXT-X-ENDLIST', 'https://cdn.example.test/v/index.m3u8');
  const stream = createHlsSegmentStream(manifest, async () => new Response(new Uint8Array([1]), {
    status: 206, headers: { 'Content-Type': 'video/mp2t' }
  }), { maxBytes: 16 });
  await assert.rejects(async () => {
    const reader = stream.getReader();
    await reader.read();
  }, /segment request failed/);
});


test('selects only a variant URL declared by the inspected HLS master playlist', async () => {
  const { selectHlsVariant } = await import('./downloader-engine/index.js');
  const master = parseHlsManifest(`#EXTM3U
#EXT-X-STREAM-INF:BANDWIDTH=2800000,RESOLUTION=1280x720
720/index.m3u8
#EXT-X-STREAM-INF:BANDWIDTH=850000,RESOLUTION=640x360
360/index.m3u8
`, 'https://cdn.example.test/hls/master.m3u8');
  const selected = selectHlsVariant(master, 'https://cdn.example.test/hls/720/index.m3u8');
  assert.equal(selected.height, 720);
  assert.equal(selected.bandwidth, 2800000);
  assert.equal(selectHlsVariant(master, 'https://attacker.example.test/evil.m3u8'), null);
});

test('refuses HLS variant selection when master playlist is encrypted or requires alternate renditions', async () => {
  const { selectHlsVariant } = await import('./downloader-engine/index.js');
  const encrypted = parseHlsManifest(`#EXTM3U
#EXT-X-SESSION-KEY:METHOD=AES-128,URI="key.bin"
#EXT-X-STREAM-INF:BANDWIDTH=900000,RESOLUTION=640x360
low/index.m3u8
`, 'https://cdn.example.test/master.m3u8');
  const alternateAudio = parseHlsManifest(`#EXTM3U
#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="audio",NAME="English",URI="audio.m3u8"
#EXT-X-STREAM-INF:BANDWIDTH=900000,RESOLUTION=640x360,AUDIO="audio"
low/index.m3u8
`, 'https://cdn.example.test/master.m3u8');
  assert.equal(selectHlsVariant(encrypted, 'https://cdn.example.test/low/index.m3u8'), null);
  assert.equal(selectHlsVariant(alternateAudio, 'https://cdn.example.test/low/index.m3u8'), null);
});

test('bounds HLS master variant count to the UI and Worker request budget', () => {
  const lines = ['#EXTM3U'];
  for (let index = 0; index < 13; index++) lines.push('#EXT-X-STREAM-INF:BANDWIDTH=100000', `v${index}/index.m3u8`);
  assert.throws(() => parseHlsManifest(lines.join('\\n'), 'https://cdn.example.test/master.m3u8'), /variant limit/);
});
