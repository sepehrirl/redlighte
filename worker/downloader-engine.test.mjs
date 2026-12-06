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
