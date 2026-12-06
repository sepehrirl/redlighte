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
