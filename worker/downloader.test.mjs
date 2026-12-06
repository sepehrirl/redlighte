import test from 'node:test';
import assert from 'node:assert/strict';
import { isSafeDownloaderUrl, isPublicIPv4, isPublicIPv6, extractMediaCandidates, createDownloadFilename, isValidContentLength, DownloaderQueueDurableObject, handleDownloader } from './downloader.js';

test('rejects non-http protocols, credentials, local hosts and IP literals', () => {
  for (const value of [
    'file:///etc/passwd',
    'ftp://example.com/a.mp4',
    'https://user:pass@example.com/',
    'http://localhost/private',
    'http://127.0.0.1/a',
    'http://10.0.0.2/a',
    'http://[::1]/a',
    'http://example.com:8080/a.mp4'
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
  for (const address of ['::127.0.0.1', '2001:0::1', '2002:7f00:1::1', '3fff:0::1', '64:ff9b::7f00:1']) {
    assert.equal(isPublicIPv6(address), false, address);
  }
});

class MemoryStorage {
  constructor() { this.values = new Map(); this.tail = Promise.resolve(); }
  async get(key) { return structuredClone(this.values.get(key)); }
  async put(key, value) { this.values.set(key, structuredClone(value)); }
  async delete(key) { return this.values.delete(key); }
  transaction(callback) {
    const run = this.tail.then(() => callback(this));
    this.tail = run.catch(() => {});
    return run;
  }
}
async function callQueue(queue, path, body) {
  const request = new Request('https://queue.internal' + path, {
    method: body ? 'POST' : 'GET',
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined
  });
  const response = await queue.fetch(request);
  return { status: response.status, data: await response.json() };
}

test('global queue enforces FIFO, one active stream, and per-account history privacy', async () => {
  const queue = new DownloaderQueueDurableObject({ storage: new MemoryStorage() });
  const first = { id: '00000000-0000-4000-8000-000000000001', username: 'alpha', url: 'https://cdn.example.com/a.mp4', kind: 'video', filename: 'a.mp4', createdAt: Date.now() };
  const second = { id: '00000000-0000-4000-8000-000000000002', username: 'beta', url: 'https://cdn.example.com/b.mp4', kind: 'video', filename: 'b.mp4', createdAt: Date.now() + 1 };
  assert.equal((await callQueue(queue, '/enqueue', first)).status, 201);
  assert.equal((await callQueue(queue, '/enqueue', second)).status, 201);

  const alphaQueue = await callQueue(queue, '/queue', { username: 'alpha' });
  assert.equal(alphaQueue.data.queuedCount, 2);
  assert.deepEqual(alphaQueue.data.jobs.map(job => job.id), [first.id]);
  assert.equal(alphaQueue.data.nextJobId, first.id);

  assert.equal((await callQueue(queue, '/claim', { id: second.id, username: 'beta' })).status, 409);
  assert.equal((await callQueue(queue, '/claim', { id: first.id, username: 'alpha' })).status, 200);
  assert.equal((await callQueue(queue, '/claim', { id: second.id, username: 'beta' })).status, 409);
  assert.equal((await callQueue(queue, '/release', { id: first.id, username: 'alpha', status: 'completed' })).status, 200);
  assert.equal((await callQueue(queue, '/claim', { id: second.id, username: 'beta' })).status, 200);
});


test('limits inspection attempts per account and globally', async () => {
  const queue = new DownloaderQueueDurableObject({ storage: new MemoryStorage() });
  for (let i = 0; i < 5; i++) {
    assert.equal((await callQueue(queue, '/rate-limit', { username: 'spammer', action: 'inspect' })).status, 200);
  }
  assert.equal((await callQueue(queue, '/rate-limit', { username: 'spammer', action: 'inspect' })).status, 429);
  assert.equal((await callQueue(queue, '/rate-limit', { username: 'another-user', action: 'inspect' })).status, 200);
});

test('one account cannot occupy more than two pending queue slots', async () => {
  const queue = new DownloaderQueueDurableObject({ storage: new MemoryStorage() });
  for (let i = 0; i < 2; i++) {
    const job = { id: crypto.randomUUID(), username: 'one-user', clientKey: 'ip-one', url: 'https://cdn.example.com/a' + i + '.mp4', kind: 'video', filename: 'a' + i + '.mp4', createdAt: Date.now() };
    assert.equal((await callQueue(queue, '/enqueue', job)).status, 201);
  }
  const third = { id: crypto.randomUUID(), username: 'one-user', clientKey: 'ip-one', url: 'https://cdn.example.com/b.mp4', kind: 'video', filename: 'b.mp4', createdAt: Date.now() };
  assert.equal((await callQueue(queue, '/enqueue', third)).status, 429);
});

test('queue history is pruned to fifty terminal jobs per account', async () => {
  const storage = new MemoryStorage();
  const oldJobs = Array.from({ length: 75 }, (_, index) => ({
    id: crypto.randomUUID(), username: 'history-user', url: 'https://cdn.example.com/a.mp4',
    kind: 'video', filename: 'a.mp4', status: 'completed', createdAt: Date.now() - index * 1000
  }));
  await storage.put('jobs', oldJobs);
  const queue = new DownloaderQueueDurableObject({ storage });
  const next = { id: crypto.randomUUID(), username: 'history-user', url: 'https://cdn.example.com/b.mp4', kind: 'video', filename: 'b.mp4', createdAt: Date.now() };
  assert.equal((await callQueue(queue, '/enqueue', next)).status, 201);
  const stored = await storage.get('jobs');
  assert.equal(stored.filter(job => job.username === 'history-user' && job.status !== 'queued' && job.status !== 'downloading').length, 50);
});

test('rejects downloader URLs longer than the configured bound', () => {
  assert.equal(isSafeDownloaderUrl('https://example.com/' + 'a'.repeat(2100)), false);
});


test('inspection admission limits concurrent upstream fetches globally and per account', async () => {
  const queue = new DownloaderQueueDurableObject({ storage: new MemoryStorage() });
  const a1 = await callQueue(queue, '/inspect-claim', { username: 'alpha', clientKey: 'ip-alpha', id: 'alpha-lease' });
  const a2 = await callQueue(queue, '/inspect-claim', { username: 'alpha', clientKey: 'ip-alpha', id: 'alpha-lease-2' });
  assert.equal(a1.status, 200);
  assert.equal(a2.status, 429);
  const b1 = await callQueue(queue, '/inspect-claim', { username: 'beta', clientKey: 'ip-beta', id: 'beta-lease' });
  const b2 = await callQueue(queue, '/inspect-claim', { username: 'gamma', clientKey: 'ip-gamma', id: 'gamma-lease' });
  const b3 = await callQueue(queue, '/inspect-claim', { username: 'delta', clientKey: 'ip-delta', id: 'delta-lease' });
  assert.equal(b1.status, 200);
  assert.equal(b2.status, 200);
  assert.equal(b3.status, 429);
  assert.equal((await callQueue(queue, '/inspect-release', { id: 'alpha-lease' })).status, 200);
  assert.equal((await callQueue(queue, '/inspect-claim', { username: 'delta', clientKey: 'ip-delta', id: 'delta-lease' })).status, 200);
});


test('blocks a hundred inspection attempts from one account within the rate window', async () => {
  const queue = new DownloaderQueueDurableObject({ storage: new MemoryStorage() });
  const results = [];
  for (let i = 0; i < 100; i++) results.push(await callQueue(queue, '/rate-limit', { username: 'burst-user', action: 'inspect' }));
  assert.equal(results.filter(result => result.status === 200).length, 5);
  assert.equal(results.filter(result => result.status === 429).length, 95);
});

test('limits concurrent inspection leases globally and per account', async () => {
  const queue = new DownloaderQueueDurableObject({ storage: new MemoryStorage() });
  assert.equal((await callQueue(queue, '/inspect-claim', { username: 'a', clientKey: 'ip-a', id: 'lease-a' })).status, 200);
  assert.equal((await callQueue(queue, '/inspect-claim', { username: 'a', clientKey: 'ip-a', id: 'lease-a2' })).status, 429);
  assert.equal((await callQueue(queue, '/inspect-claim', { username: 'b', clientKey: 'ip-b', id: 'lease-b' })).status, 200);
  assert.equal((await callQueue(queue, '/inspect-claim', { username: 'c', clientKey: 'ip-c', id: 'lease-c' })).status, 200);
  assert.equal((await callQueue(queue, '/inspect-claim', { username: 'd', clientKey: 'ip-d', id: 'lease-d' })).status, 429);
  assert.equal((await callQueue(queue, '/inspect-release', { id: 'lease-a' })).status, 200);
  assert.equal((await callQueue(queue, '/inspect-claim', { username: 'd', clientKey: 'ip-d', id: 'lease-d' })).status, 200);
});

test('enforces a one-gigabyte daily transfer quota per account', async () => {
  const storage = new MemoryStorage();
  await storage.put('dailyUsage:quota', { day: new Date().toISOString().slice(0, 10), bytes: 1024 * 1024 * 1024 - 1 });
  const queue = new DownloaderQueueDurableObject({ storage });
  const first = { id: crypto.randomUUID(), username: 'quota', url: 'https://cdn.example.com/a.mp4', kind: 'video', filename: 'a.mp4', createdAt: Date.now() };
  const second = { id: crypto.randomUUID(), username: 'quota', url: 'https://cdn.example.com/b.mp4', kind: 'video', filename: 'b.mp4', createdAt: Date.now() + 1 };
  assert.equal((await callQueue(queue, '/enqueue', first)).status, 201);
  assert.equal((await callQueue(queue, '/enqueue', second)).status, 201);
  const claim = await callQueue(queue, '/claim', { id: first.id, username: 'quota' });
  assert.equal(claim.status, 200);
  assert.equal(claim.data.maxBytes, 1);
  assert.equal((await callQueue(queue, '/release', { id: first.id, username: 'quota', status: 'completed', bytes: 1 })).status, 200);
  assert.equal((await callQueue(queue, '/claim', { id: second.id, username: 'quota' })).status, 429);
});


test('applies an IP-level burst limit across different accounts', async () => {
  const queue = new DownloaderQueueDurableObject({ storage: new MemoryStorage() });
  const results = [];
  for (let i = 0; i < 20; i++) {
    results.push(await callQueue(queue, '/rate-limit', { username: 'account-' + i, action: 'inspect', clientKey: 'same-client' }));
  }
  assert.equal(results.filter(result => result.status === 200).length, 15);
  assert.equal(results.filter(result => result.status === 429).length, 5);
});

test('keeps global rate-limit buckets when old per-user buckets are pruned', async () => {
  const storage = new MemoryStorage();
  const now = Date.now();
  const buckets = Array.from({ length: 5001 }, (_, index) => ({
    key: 'old-user-' + index + ':inspect', windowStart: now, count: 1
  }));
  buckets.push({ key: 'global:inspect', windowStart: now, count: 60 });
  await storage.put('rateLimits', buckets);
  const queue = new DownloaderQueueDurableObject({ storage });
  const result = await callQueue(queue, '/rate-limit', { username: 'new-user', action: 'inspect' });
  assert.equal(result.status, 429);
  assert.ok((await storage.get('rateLimits')).some(item => item.key === 'global:inspect' && item.count === 60));
});

test('claims enforce the per-download 512 MiB ceiling', async () => {
  const queue = new DownloaderQueueDurableObject({ storage: new MemoryStorage() });
  const job = { id: crypto.randomUUID(), username: 'bounded', url: 'https://cdn.example.com/a.mp4', kind: 'video', filename: 'a.mp4', createdAt: Date.now() };
  assert.equal((await callQueue(queue, '/enqueue', job)).status, 201);
  const claim = await callQueue(queue, '/claim', { id: job.id, username: 'bounded' });
  assert.equal(claim.status, 200);
  assert.equal(claim.data.maxBytes, 512 * 1024 * 1024);
});


test('caps the global pending queue at one hundred jobs', async () => {
  const queue = new DownloaderQueueDurableObject({ storage: new MemoryStorage() });
  for (let i = 0; i < 100; i++) {
    const job = { id: crypto.randomUUID(), username: 'user-' + i, clientKey: 'ip-' + i, url: 'https://cdn.example.com/a.mp4', kind: 'video', filename: 'a.mp4', createdAt: Date.now() + i };
    assert.equal((await callQueue(queue, '/enqueue', job)).status, 201);
  }
  const overflow = { id: crypto.randomUUID(), username: 'last-user', url: 'https://cdn.example.com/b.mp4', kind: 'video', filename: 'b.mp4', createdAt: Date.now() + 200 };
  assert.equal((await callQueue(queue, '/enqueue', overflow)).status, 429);
});


test('per-IP inspection limits apply across multiple signed-in accounts', async () => {
  const queue = new DownloaderQueueDurableObject({ storage: new MemoryStorage() });
  const results = [];
  for (let i = 0; i < 20; i++) {
    results.push(await callQueue(queue, '/rate-limit', { username: 'account-' + i, action: 'inspect', clientKey: 'shared-ip-hash' }));
  }
  assert.equal(results.filter(result => result.status === 200).length, 15);
  assert.equal(results.filter(result => result.status === 429).length, 5);
});

test('abandons queued jobs after forty-eight hours and frees queue capacity', async () => {
  const storage = new MemoryStorage();
  const old = { id: crypto.randomUUID(), username: 'old-user', url: 'https://cdn.example.com/a.mp4', kind: 'video', filename: 'a.mp4', status: 'queued', createdAt: Date.now() - 49 * 60 * 60 * 1000 };
  await storage.put('jobs', [old]);
  const queue = new DownloaderQueueDurableObject({ storage });
  const view = await callQueue(queue, '/queue', { username: 'old-user' });
  assert.equal(view.data.jobs[0].status, 'expired');
  assert.equal(view.data.queuedCount, 0);
  const next = { id: crypto.randomUUID(), username: 'new-user', url: 'https://cdn.example.com/b.mp4', kind: 'video', filename: 'b.mp4', createdAt: Date.now() };
  assert.equal((await callQueue(queue, '/enqueue', next)).status, 201);
});


test('the public Worker API throttles one account sending one hundred enqueue requests concurrently', async () => {
  const queue = new DownloaderQueueDurableObject({ storage: new MemoryStorage() });
  const stub = { fetch: (input, init) => queue.fetch(new Request(input, init)) };
  const userCounts = new Map();
  const ipCounts = new Map();
  const makeLimiter = counts => ({ limit: async ({ key }) => {
    const count = (counts.get(key) || 0) + 1;
    counts.set(key, count);
    return { success: count <= 30 };
  } });
  const env = {
    DOWNLOAD_QUEUE: { idFromName: () => 'global', get: () => stub },
    DOWNLOADER_USER_EDGE_LIMITER: makeLimiter(userCounts),
    DOWNLOADER_IP_EDGE_LIMITER: makeLimiter(ipCounts)
  };
  const responses = await Promise.all(Array.from({ length: 100 }, async (_, i) => {
    const request = new Request('https://redlighte.ir/api/downloader/jobs', {
      method: 'POST',
      headers: {
        Origin: 'https://redlighte.ir',
        'Sec-Fetch-Site': 'same-origin',
        'CF-Connecting-IP': '198.51.100.10',
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ mediaUrl: 'https://cdn.example.com/video-' + i + '.mp4', kind: 'video' })
    });
    const response = await handleDownloader(request, env, new URL(request.url), async () => ({ username: 'load-test-user' }));
    return response.status;
  }));
  assert.equal(responses.filter(status => status === 201).length, 2);
  assert.equal(responses.filter(status => status === 429).length, 98);
});


test('persists transfer checkpoints so a Worker restart cannot reset daily usage', async () => {
  const storage = new MemoryStorage();
  const username = 'checkpoint-user';
  const day = new Date().toISOString().slice(0, 10);
  const dailyAllowance = 100 * 1024 * 1024;
  await storage.put('dailyUsage:' + username, { day, bytes: 1024 * 1024 * 1024 - dailyAllowance });
  const queue = new DownloaderQueueDurableObject({ storage });
  const first = { id: crypto.randomUUID(), username: 'checkpoint-user', url: 'https://cdn.example.com/a.mp4', kind: 'video', filename: 'a.mp4', createdAt: Date.now() };
  const second = { id: crypto.randomUUID(), username: 'checkpoint-user', url: 'https://cdn.example.com/b.mp4', kind: 'video', filename: 'b.mp4', createdAt: Date.now() + 1 };
  assert.equal((await callQueue(queue, '/enqueue', first)).status, 201);
  assert.equal((await callQueue(queue, '/enqueue', second)).status, 201);
  const firstClaim = await callQueue(queue, '/claim', { id: first.id, username: first.username });
  assert.equal(firstClaim.status, 200);
  assert.equal(firstClaim.data.maxBytes, dailyAllowance);
  const checkpointBytes = 16 * 1024 * 1024;
  assert.equal((await callQueue(queue, '/progress', { id: first.id, username: first.username, bytes: checkpointBytes })).status, 200);
  const usageAfterCheckpoint = await storage.get('dailyUsage:' + first.username);
  assert.equal(usageAfterCheckpoint.bytes, 1024 * 1024 * 1024 - dailyAllowance + checkpointBytes);
  assert.equal((await callQueue(queue, '/release', { id: first.id, username: first.username, status: 'interrupted', bytes: checkpointBytes + 1024 })).status, 200);
  const usageAfterRelease = await storage.get('dailyUsage:' + first.username);
  assert.equal(usageAfterRelease.bytes, 1024 * 1024 * 1024 - dailyAllowance + checkpointBytes + 1024);
  const secondClaim = await callQueue(queue, '/claim', { id: second.id, username: second.username });
  assert.equal(secondClaim.status, 200);
  assert.equal(secondClaim.data.maxBytes, dailyAllowance - checkpointBytes - 1024);
});


test('unauthenticated downloader floods are throttled by the IP edge limiter before session work', async () => {
  let ipRequests = 0;
  let sessionChecks = 0;
  const env = {
    DOWNLOADER_IP_EDGE_LIMITER: {
      limit: async () => ({ success: ++ipRequests <= 3 })
    }
  };
  const statuses = [];
  for (let i = 0; i < 4; i++) {
    const request = new Request('https://redlighte.ir/api/downloader/inspect', {
      method: 'POST',
      headers: {
        Origin: 'https://redlighte.ir',
        'Sec-Fetch-Site': 'same-origin',
        'CF-Connecting-IP': '198.51.100.11',
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ url: 'https://example.com' })
    });
    const response = await handleDownloader(request, env, new URL(request.url), async () => {
      sessionChecks++;
      return null;
    });
    statuses.push(response.status);
  }
  assert.deepEqual(statuses, [401, 401, 401, 429]);
  assert.equal(sessionChecks, 3);
});


test('one account cannot reserve more than two pending downloads', async () => {
  const queue = new DownloaderQueueDurableObject({ storage: new MemoryStorage() });
  const results = await Promise.all(Array.from({ length: 100 }, (_, index) => callQueue(queue, '/enqueue', {
    id: crypto.randomUUID(), username: 'burst-account', clientKey: 'ip-hash-1',
    url: 'https://cdn.example.com/' + index + '.mp4', kind: 'video', filename: index + '.mp4', createdAt: Date.now() + index
  })));
  assert.equal(results.filter(result => result.status === 201).length, 2);
  assert.equal(results.filter(result => result.status === 429).length, 98);
});

test('one source IP cannot reserve more than five pending slots across accounts', async () => {
  const queue = new DownloaderQueueDurableObject({ storage: new MemoryStorage() });
  const results = await Promise.all(Array.from({ length: 100 }, (_, index) => callQueue(queue, '/enqueue', {
    id: crypto.randomUUID(), username: 'account-' + index, clientKey: 'shared-ip-hash',
    url: 'https://cdn.example.com/' + index + '.mp4', kind: 'video', filename: index + '.mp4', createdAt: Date.now() + index
  })));
  assert.equal(results.filter(result => result.status === 201).length, 5);
  assert.equal(results.filter(result => result.status === 429).length, 95);
});

test('stale stream recovery preserves persisted transfer usage checkpoints', async () => {
  const storage = new MemoryStorage();
  const queue = new DownloaderQueueDurableObject({ storage });
  const job = { id: crypto.randomUUID(), username: 'stale-user', clientKey: 'ip-hash', url: 'https://cdn.example.com/a.mp4', kind: 'video', filename: 'a.mp4', createdAt: Date.now() };
  assert.equal((await callQueue(queue, '/enqueue', job)).status, 201);
  assert.equal((await callQueue(queue, '/claim', { id: job.id, username: job.username })).status, 200);
  const active = await storage.get('active');
  active.startedAt = Date.now() - 17 * 60 * 1000;
  active.transferredBytes = 32 * 1024 * 1024;
  await storage.put('active', active);
  const day = new Date().toISOString().slice(0, 10);
  await storage.put('dailyUsage:' + job.username, { day, bytes: active.transferredBytes });
  await storage.put('dailyIpUsage:' + job.clientKey, { day, bytes: active.transferredBytes });
  const recovered = await callQueue(queue, '/queue', { username: job.username });
  assert.equal(recovered.data.jobs[0].status, 'interrupted');
  assert.equal((await storage.get('active')), undefined);
  assert.equal((await storage.get('dailyUsage:' + job.username)).bytes, 64 * 1024 * 1024);
  assert.equal((await storage.get('dailyIpUsage:ip-hash')).bytes, 64 * 1024 * 1024);
});

test('stream checkpoint interval stays within the Free-plan subrequest budget', async () => {
  const source = await import('node:fs/promises').then(fs => fs.readFile(new URL('./downloader.js', import.meta.url), 'utf8'));
  assert.match(source, /STREAM_CHECKPOINT_BYTES\s*=\s*32\s*\*\s*1024\s*\*\s*1024/);
});


test('repeated enqueue of the same URL is idempotent while a job is pending', async () => {
  const queue = new DownloaderQueueDurableObject({ storage: new MemoryStorage() });
  const first = { id: crypto.randomUUID(), username: 'same-user', clientKey: 'same-ip', url: 'https://cdn.example.com/same.mp4', kind: 'video', filename: 'same.mp4', createdAt: Date.now() };
  const duplicate = { ...first, id: crypto.randomUUID(), createdAt: Date.now() + 1 };
  const created = await callQueue(queue, '/enqueue', first);
  const retried = await callQueue(queue, '/enqueue', duplicate);
  assert.equal(created.status, 201);
  assert.equal(retried.status, 200);
  assert.equal(retried.data.duplicate, true);
  assert.equal(retried.data.job.id, created.data.job.id);
  const queueView = await callQueue(queue, '/queue', { username: 'same-user' });
  assert.equal(queueView.data.jobs.length, 1);
});

test('one IP cannot hold multiple simultaneous inspection leases through multiple accounts', async () => {
  const queue = new DownloaderQueueDurableObject({ storage: new MemoryStorage() });
  assert.equal((await callQueue(queue, '/inspect-claim', { username: 'account-a', clientKey: 'same-ip', id: 'lease-a' })).status, 200);
  assert.equal((await callQueue(queue, '/inspect-claim', { username: 'account-b', clientKey: 'same-ip', id: 'lease-b' })).status, 429);
});


test('daily transfer quota is shared across accounts using the same source IP', async () => {
  const storage = new MemoryStorage();
  const day = new Date().toISOString().slice(0, 10);
  const ipAllowance = 5 * 1024 * 1024 * 1024;
  await storage.put('dailyIpUsage:shared-ip', { day, bytes: ipAllowance - 100 });
  const queue = new DownloaderQueueDurableObject({ storage });
  const first = { id: crypto.randomUUID(), username: 'account-one', clientKey: 'shared-ip', url: 'https://cdn.example.com/one.mp4', kind: 'video', filename: 'one.mp4', createdAt: Date.now() };
  const second = { id: crypto.randomUUID(), username: 'account-two', clientKey: 'shared-ip', url: 'https://cdn.example.com/two.mp4', kind: 'video', filename: 'two.mp4', createdAt: Date.now() + 1 };
  assert.equal((await callQueue(queue, '/enqueue', first)).status, 201);
  assert.equal((await callQueue(queue, '/enqueue', second)).status, 201);
  const claim = await callQueue(queue, '/claim', { id: first.id, username: first.username });
  assert.equal(claim.status, 200);
  assert.equal(claim.data.maxBytes, 100);
  assert.equal((await callQueue(queue, '/release', { id: first.id, username: first.username, status: 'completed', bytes: 100 })).status, 200);
  assert.equal((await callQueue(queue, '/claim', { id: second.id, username: second.username })).status, 429);
});


test('rejects cross-site and origin-less mutation requests before session lookup', async () => {
  let sessionChecks = 0;
  const makeRequest = headers => new Request('https://redlighte.ir/api/downloader/jobs', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify({ mediaUrl: 'https://cdn.example.com/file.mp4' })
  });
  const noOrigin = await handleDownloader(
    makeRequest({ 'Sec-Fetch-Site': 'same-origin' }),
    {},
    new URL('https://redlighte.ir/api/downloader/jobs'),
    async () => { sessionChecks++; return { username: 'csrf-user' }; }
  );
  const crossSite = await handleDownloader(
    makeRequest({ Origin: 'https://redlighte.ir', 'Sec-Fetch-Site': 'cross-site' }),
    {},
    new URL('https://redlighte.ir/api/downloader/jobs'),
    async () => { sessionChecks++; return { username: 'csrf-user' }; }
  );
  assert.equal(noOrigin.status, 403);
  assert.equal(crossSite.status, 403);
  assert.equal(sessionChecks, 0);
});


test('validates Content-Length as bounded decimal bytes', () => {
  assert.equal(isValidContentLength('123', 1000), true);
  assert.equal(isValidContentLength('0', 1000), true);
  assert.equal(isValidContentLength('1024', 1023), false);
  assert.equal(isValidContentLength('-1', 1000), false);
  assert.equal(isValidContentLength('1.5', 1000), false);
  assert.equal(isValidContentLength('1e3', 2000), false);
  assert.equal(isValidContentLength('999999999999999999999', Number.MAX_SAFE_INTEGER), false);
});


test('Worker enables incoming request abort signals and stream cleanup listens for disconnects', async () => {
  const fs = await import('node:fs/promises');
  const config = JSON.parse(await fs.readFile(new URL('../wrangler.jsonc', import.meta.url), 'utf8'));
  const source = await fs.readFile(new URL('./downloader.js', import.meta.url), 'utf8');
  assert.ok(config.compatibility_flags?.includes('enable_request_signal'));
  assert.match(source, /request\.signal\?\.addEventListener\('abort'/);
  assert.match(source, /request\.signal\?\.removeEventListener\('abort'/);
});


test('recognizes HLS media candidates and leaves eligibility to manifest inspection', () => {
  const found = extractMediaCandidates(
    '<video><source src="/stream/index.m3u8" type="application/vnd.apple.mpegurl"></video>',
    'https://example.test/watch'
  );
  assert.equal(found.length, 1);
  assert.equal(found[0].format, 'hls');
  assert.equal(found[0].downloadable, false);
});
