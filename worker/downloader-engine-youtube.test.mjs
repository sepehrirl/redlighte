import test from 'node:test';
import assert from 'node:assert/strict';
import { extractYouTubeMediaCandidates } from './downloader-engine/youtube.js';
import { extractRegisteredMedia } from './downloader-engine/builtins.js';

const safe = value => {
  try {
    const url = new URL(value);
    return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password;
  } catch { return false; }
};
const page = 'https://www.youtube.com/watch?v=example';
const player = value => '<script>var ytInitialPlayerResponse = ' + JSON.stringify(value) + ';</script>';

test('extracts directly exposed public muxed video formats and quality metadata', () => {
  const html = player({ streamingData: { formats: [
    { url: 'https://cdn.example.test/video-720.mp4', mimeType: 'video/mp4; codecs="avc1"', qualityLabel: '720p', height: 720, fps: 30 }
  ] } });
  const result = extractYouTubeMediaCandidates(html, page, safe);
  assert.equal(result.length, 1);
  assert.equal(result[0].qualityLabel, '720p');
  assert.equal(result[0].height, 720);
  assert.equal(result[0].downloadable, true);
});

test('does not process cipher-only or adaptive-only formats', () => {
  const html = player({ streamingData: { formats: [
    { signatureCipher: 's=opaque', mimeType: 'video/mp4' }
  ], adaptiveFormats: [
    { url: 'https://cdn.example.test/video-only.mp4', mimeType: 'video/mp4' }
  ] } });
  const result = extractYouTubeMediaCandidates(html, page, safe);
  assert.equal(result.length, 1);
  assert.equal(result[0].downloadable, false);
});

test('does not expose DRM or login-required media', () => {
  const html = player({ playabilityStatus: { status: 'LOGIN_REQUIRED' }, streamingData: {
    drmFamilies: ['widevine'], formats: [{ url: 'https://cdn.example.test/video.mp4', mimeType: 'video/mp4' }]
  } });
  const result = extractYouTubeMediaCandidates(html, page, safe);
  assert.equal(result.length, 1);
  assert.equal(result[0].downloadable, false);
  assert.match(result[0].reason, /DRM/);
});

test('rejects unsafe and credentialed media URLs', () => {
  const html = player({ streamingData: { formats: [
    { url: 'javascript:alert(1)', mimeType: 'video/mp4' },
    { url: 'https://user:pass@cdn.example.test/video.mp4', mimeType: 'video/mp4' }
  ] } });
  const result = extractYouTubeMediaCandidates(html, page, safe);
  assert.equal(result.length, 1);
  assert.equal(result[0].downloadable, false);
});

test('does not match lookalike or unrelated hosts', () => {
  const html = player({ streamingData: { formats: [{ url: 'https://cdn.example.test/video.mp4', mimeType: 'video/mp4' }] } });
  assert.deepEqual(extractYouTubeMediaCandidates(html, 'https://youtube.com.evil.invalid/watch?v=x', safe), []);
});

test('falls back to HTML5 sources when a YouTube player response is absent', () => {
  const result = extractRegisteredMedia('<video src="https://cdn.example.test/public.mp4"></video>', page, safe);
  assert.equal(result.length, 1);
  assert.equal(result[0].source, 'html5');
});
