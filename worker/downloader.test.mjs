import test from 'node:test';
import assert from 'node:assert/strict';
import { isSafeDownloaderUrl, isPublicIPv4, isPublicIPv6, extractMediaCandidates, createDownloadFilename } from './downloader.js';

test('rejects non-http protocols, credentials, local hosts and IP literals', () => {
  for (const value of [
    'file:///etc/passwd',
    'ftp://example.com/a.mp4',
    'https://user:pass@example.com/',
    'http://localhost/private',
    'http://127.0.0.1/a',
    'http://10.0.0.2/a',
    'http://[::1]/a'
  ]) assert.equal(isSafeDownloaderUrl(value), false, value);
});

test('accepts ordinary public HTTP and HTTPS hostnames', () => {
  assert.equal(isSafeDownloaderUrl('https://example.com/page'), true);
  assert.equal(isSafeDownloaderUrl('http://cdn.example.net/video.mp4'), true);
});

test('extracts direct video, image and Open Graph media without duplicate URLs', () => {
  const html = `<!doctype html><html><head>
    <meta property="og:video" content="https://cdn.example.com/movie.mp4">
    <meta property="og:image" content="/cover.webp">
    <meta name="twitter:image" content="https://example.com/cover.webp">
  </head><body>
    <video><source src="https://cdn.example.com/movie.mp4" type="video/mp4"></video>
    <img src="/cover.webp" alt="cover">
  </body></html>`;
  const found = extractMediaCandidates(html, 'https://example.com/watch');
  assert.equal(found.filter(x => x.url.endsWith('/movie.mp4')).length, 1);
  assert.equal(found.filter(x => x.url.endsWith('/cover.webp')).length, 1);
  assert.equal(found.length, 2);
});

test('creates safe download filenames from remote paths', () => {
  assert.equal(createDownloadFilename('https://cdn.example.com/a%20b.mp4?token=x'), 'a b.mp4');
  assert.equal(createDownloadFilename('https://cdn.example.com/'), 'redlighte-download');
});

test('rejects private, link-local and reserved DNS answers', () => {
  for (const address of ['0.1.2.3', '10.0.0.1', '100.64.0.1', '127.0.0.1', '169.254.1.1', '172.16.0.1', '192.168.1.1', '198.51.100.10', '203.0.113.8', '224.0.0.1']) {
    assert.equal(isPublicIPv4(address), false, address);
  }
  assert.equal(isPublicIPv4('1.1.1.1'), true);
  assert.equal(isPublicIPv4('8.8.8.8'), true);
  for (const address of ['::', '::1', 'fc00::1', 'fe80::1', 'ff02::1', '2001:db8::1']) {
    assert.equal(isPublicIPv6(address), false, address);
  }
  assert.equal(isPublicIPv6('2606:4700:4700::1111'), true);
});
