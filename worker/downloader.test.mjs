import test from 'node:test';
import assert from 'node:assert/strict';
import { validatePublicMediaUrl, extractMediaCandidates, DownloaderQueueDurableObject } from './downloader.js';

test('URL validation accepts public HTTP(S) pages and rejects non-web schemes', () => {
  assert.equal(validatePublicMediaUrl('https://example.com/video').hostname, 'example.com');
  assert.equal(validatePublicMediaUrl('http://example.com:8080/a').hostname, 'example.com');
  for (const value of ['file:///etc/passwd', 'javascript:alert(1)', 'ftp://example.com/a']) {
    assert.throws(() => validatePublicMediaUrl(value));
  }
});

test('URL validation rejects local, private, reserved and Redlighte-origin targets', () => {
  for (const value of [
    'http://localhost/', 'http://127.0.0.1/', 'http://10.0.0.4/',
    'http://172.16.0.1/', 'http://192.168.1.1/', 'http://169.254.169.254/',
    'http://[::1]/', 'http://metadata.google.internal/', 'https://redlighte.ir/'
  ]) assert.throws(() => validatePublicMediaUrl(value, 'redlighte.ir'));
});

test('extractor finds Open Graph, video sources, images and JSON-LD media', () => {
  const html = `
    <meta property="og:video" content="/media/clip.mp4">
    <meta property="og:image" content="https://cdn.example.com/poster.jpg">
    <video><source src="/media/alt.mp4" type="video/mp4"></video>
    <img src="/images/cover.webp">
    <script type="application/ld+json">{"@type":"VideoObject","contentUrl":"https://cdn.example.com/schema.mp4"}</script>
  `;
  const found = extractMediaCandidates(html, 'https://example.com/watch/1');
  assert.equal(found.length, 5);
  assert.ok(found.some(item => item.url === 'https://example.com/media/clip.mp4' && item.type === 'video'));
  assert.ok(found.some(item => item.url === 'https://example.com/images/cover.webp' && item.type === 'image'));
});

test('global queue is FIFO and never grants two simultaneous download leases', async () => {
  const state = { storage: new MemoryStorage() };
  const queue = new DownloaderQueueDurableObject(state, {});
  const first = await call(queue, '/enqueue', { owner: 'alice', sourceUrl: 'https://a.example', media: [{ url: 'https://a.example/1.mp4', type: 'video', title: 'one' }] });
  const second = await call(queue, '/enqueue', { owner: 'bob', sourceUrl: 'https://b.example', media: [{ url: 'https://b.example/2.mp4', type: 'video', title: 'two' }] });
  assert.equal(first.status, 201);
  assert.equal(second.status, 201);

  const firstJob = await first.json();
  const secondJob = await second.json();
  const lease = await call(queue, '/acquire', { owner: 'alice', id: firstJob.job.id, mediaIndex: 0 });
  assert.equal(lease.status, 200);
  const blocked = await call(queue, '/acquire', { owner: 'bob', id: secondJob.job.id, mediaIndex: 0 });
  assert.equal(blocked.status, 409);

  const released = await call(queue, '/release', { owner: 'alice', id: firstJob.job.id, outcome: 'completed' });
  assert.equal(released.status, 200);
  const next = await call(queue, '/acquire', { owner: 'bob', id: secondJob.job.id, mediaIndex: 0 });
  assert.equal(next.status, 200);
});

test('queue does not allow one account to inspect another account job', async () => {
  const queue = new DownloaderQueueDurableObject({ storage: new MemoryStorage() }, {});
  const created = await call(queue, '/enqueue', { owner: 'alice', sourceUrl: 'https://a.example', media: [{ url: 'https://a.example/a.mp4', type: 'video' }] });
  const { job } = await created.json();
  const response = await call(queue, '/job/' + job.id + '?owner=bob');
  assert.equal(response.status, 404);
});

class MemoryStorage {
  constructor() { this.data = new Map(); }
  async get(key) { return this.data.get(key); }
  async put(key, value) { this.data.set(key, structuredClone(value)); }
}

async function call(queue, path, body) {
  return queue.fetch(new Request('https://queue.test' + path, {
    method: body ? 'POST' : 'GET',
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined
  }));
}
