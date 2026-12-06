import test from 'node:test';
import assert from 'node:assert/strict';
import { isSafeDownloaderUrl, extractMediaCandidates, createDownloadFilename } from './downloader.js';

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
    <meta name="twitter:image" content="https://cdn.example.com/cover.webp">
  </head><body>
    <video><source src="/movie.mp4" type="video/mp4"></video>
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
