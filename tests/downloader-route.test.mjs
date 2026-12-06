import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (file) => fs.readFileSync(file, 'utf8');

test('Downloader is mounted at /down through the existing Worker asset binding', () => {
  const worker = read('worker/index.js');
  const config = JSON.parse(read('wrangler.jsonc'));
  assert.ok(worker.includes("url.pathname==='/down'||url.pathname==='/down/'"));
  assert.ok(worker.includes("'/down/index.html'"));
  assert.ok(config.assets.run_worker_first.includes('/down'));
  assert.ok(config.assets.run_worker_first.includes('/down/*'));
});

test('Downloader has a standalone folder and same-origin Redlighte auth gate', () => {
  const html = read('down/index.html');
  const app = read('down/app.js');
  assert.match(html, /Redlighte Downloader/);
  assert.match(html, /manifest\.webmanifest/);
  assert.ok(app.includes("fetch('/api/auth/me'"));
  assert.match(app, /credentials: 'include'/);
  assert.match(app, /\/account\/\?next=/);
  assert.match(app, /موتور استخراج رسانه و صف جهانی هنوز پیاده‌سازی نشده‌اند/);
});

test('Downloader manifest is scoped to /down', () => {
  const manifest = JSON.parse(read('down/manifest.webmanifest'));
  assert.equal(manifest.start_url, '/down/');
  assert.equal(manifest.scope, '/down/');
  assert.ok(read('down/app.js').includes("navigator.serviceWorker.register('/down/sw.js'"));
  assert.ok(read('down/sw.js').includes("startsWith('/down/')"));
});
