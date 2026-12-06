import test from 'node:test';
import assert from 'node:assert/strict';
import { extractInstagramMediaCandidates } from './downloader-engine/instagram.js';
import { extractRegisteredMedia } from './downloader-engine/builtins.js';

const safe = value => {
  try {
    const url = new URL(value);
    return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password;
  } catch { return false; }
};
const page = 'https://www.instagram.com/reel/ABC123/';

test('extracts public direct video and image URLs from Open Graph metadata', () => {
  const html = '<meta content="https://cdn.example.test/reel.mp4?token=public" property="og:video"><meta property="og:image" content="https://cdn.example.test/cover.jpg">';
  const items = extractInstagramMediaCandidates(html, page, safe);
  assert.equal(items.length, 2);
  assert.equal(items[0].kind, 'video');
  assert.equal(items[0].downloadable, true);
  assert.equal(items[1].kind, 'image');
});

test('supports metadata attributes in either order and HTML entities', () => {
  const html = '<meta property="og:video:url" content="https://cdn.example.test/clip.mp4?x=1&amp;y=2">';
  const items = extractInstagramMediaCandidates(html, page, safe);
  assert.equal(items[0].url, 'https://cdn.example.test/clip.mp4?x=1&y=2');
});

test('rejects unsafe schemes, credentialed URLs, and unrelated media types', () => {
  const html = '<meta property="og:video" content="javascript:alert(1)"><meta property="og:video" content="https://user:pass@cdn.example.test/clip.mp4"><meta property="og:video" content="https://cdn.example.test/page.html">';
  assert.deepEqual(extractInstagramMediaCandidates(html, page, safe), [{
    url: page,
    kind: 'video',
    source: 'instagram',
    downloadable: false,
    reason: 'این صفحه لینک مستقیم رسانهٔ عمومی و قابل‌دسترسی ارائه نکرد؛ ردلایت ورود یا محدودیت دسترسی اینستاگرام را دور نمی‌زند.'
  }]);
});

test('does not inspect unrelated hosts or infer private media URLs', () => {
  const html = '<meta property="og:video" content="https://cdn.example.test/clip.mp4">';
  assert.deepEqual(extractInstagramMediaCandidates(html, 'https://instagram.com.evil.invalid/p/x/', safe), []);
});

test('routes Instagram pages through the dedicated registered extractor', () => {
  const html = '<meta property="og:video" content="https://cdn.example.test/reel.mp4">';
  const items = extractRegisteredMedia(html, page, safe);
  assert.equal(items.length, 1);
  assert.equal(items[0].source, 'instagram');
});

test('falls back to directly exposed HTML5 media when Instagram metadata is absent', () => {
  const items = extractRegisteredMedia('<video src="https://cdn.example.test/open.mp4"></video>', page, safe);
  assert.equal(items.length, 1);
  assert.equal(items[0].source, 'html5');
  assert.equal(items[0].downloadable, true);
});
