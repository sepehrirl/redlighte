import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { handleDownloaderPage } from '../worker/downloader-page.js';

const read = (file) => fs.readFileSync(file, 'utf8');

test('Downloader is mounted at /down through its Worker page module', () => {
  const worker = read('worker/index.js');
  const config = JSON.parse(read('wrangler.jsonc'));
  assert.ok(worker.includes("url.pathname==='/down'||url.pathname.startsWith('/down/')"));
  assert.ok(worker.includes('handleDownloaderPage'));
  assert.ok(read('worker/downloader-page.js').includes("'/down/app.js'"));
  assert.ok(config.assets.run_worker_first.includes('/down'));
  assert.ok(config.assets.run_worker_first.includes('/down/*'));
});

test('Downloader has a standalone folder and same-origin Redlighte auth gate', () => {
  const html = read('down/index.html');
  const app = read('down/app.js');
  assert.match(html, /Redlighte Downloader/);
  assert.match(html, /manifest\.webmanifest/);
  assert.ok(app.includes("'/api/auth/me'"));
  assert.match(app, /credentials: 'include'/);
  assert.match(app, /\/account\/\?next=/);
  assert.match(app, /api\/downloader\/inspect/);
  assert.match(app, /api\/downloader\/jobs/);
});

test('Downloader manifest is scoped to /down', () => {
  const manifest = JSON.parse(read('down/manifest.webmanifest'));
  assert.equal(manifest.start_url, '/down/');
  assert.equal(manifest.scope, '/down/');
  assert.ok(read('down/app.js').includes("navigator.serviceWorker.register('/down/sw.js'"));
  assert.ok(read('down/sw.js').includes("startsWith('/down/')"));
});

test('Downloader API and global queue are mounted with a dedicated Durable Object', () => {
  const worker = read('worker/index.js');
  const downloader = read('worker/downloader.js');
  const config = JSON.parse(read('wrangler.jsonc'));
  assert.ok(worker.includes("url.pathname.startsWith('/api/downloader/')"));
  assert.ok(worker.includes('handleDownloader'));
  assert.ok(downloader.includes('export class DownloaderQueueDurableObject'));
  assert.ok(config.durable_objects.bindings.some(item => item.name === 'DOWNLOAD_QUEUE' && item.class_name === 'DownloaderQueueDurableObject'));
  assert.ok(config.migrations.some(item => item.new_sqlite_classes?.includes('DownloaderQueueDurableObject')));
});


test('Downloader applies Cloudflare edge burst limits before strict queue limits', () => {
  const config = JSON.parse(read('wrangler.jsonc'));
  const worker = read('worker/downloader.js');
  const userLimit = config.ratelimits.find(item => item.name === 'DOWNLOADER_USER_EDGE_LIMITER');
  const ipLimit = config.ratelimits.find(item => item.name === 'DOWNLOADER_IP_EDGE_LIMITER');
  assert.deepEqual(userLimit?.simple, { limit: 30, period: 60 });
  assert.deepEqual(ipLimit?.simple, { limit: 300, period: 60 });
  assert.ok(worker.includes('DOWNLOADER_USER_EDGE_LIMITER.limit'));
  assert.ok(worker.includes('DOWNLOADER_IP_EDGE_LIMITER.limit'));
  assert.ok(worker.includes("queueCall(env, '/rate-limit'"));
});


test('Downloader queue polling is throttled to ten seconds', () => {
  const app = read('down/app.js');
  assert.match(app, /setInterval\(\(\) => refreshJobs\(\)\.catch\(error => showError\(error\.message\)\), 10000\)/);
});


test('Downloader Worker page module serves the embedded PWA shell and assets', async () => {
  const htmlResponse = handleDownloaderPage(new Request('https://redlighte.ir/down'), new URL('https://redlighte.ir/down'));
  assert.equal(htmlResponse.status, 200);
  assert.match(htmlResponse.headers.get('content-type'), /text\/html/);
  assert.match(await htmlResponse.text(), /Redlighte Downloader/);
  const cssResponse = handleDownloaderPage(new Request('https://redlighte.ir/down/styles.css'), new URL('https://redlighte.ir/down/styles.css'));
  assert.match(cssResponse.headers.get('content-type'), /text\/css/);
  const swResponse = handleDownloaderPage(new Request('https://redlighte.ir/down/sw.js'), new URL('https://redlighte.ir/down/sw.js'));
  assert.equal(swResponse.headers.get('cache-control'), 'no-cache');
  assert.match(await swResponse.text(), /skipWaiting/);
});
