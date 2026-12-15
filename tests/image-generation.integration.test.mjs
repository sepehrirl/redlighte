import test from 'node:test';
import assert from 'node:assert/strict';
import core, { createMcpSessionCookie } from '../worker/index-core.js';
import { ImageStorageDurableObject } from '../worker/image-storage.js';

const PNG_BASE64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l2cAAAAASUVORK5CYII=';

function makeDatabase() {
  const usage = new Map();
  const limits = new Map();

  return {
    usage,
    prepare(sql) {
      let args = [];
      const statement = {
        bind(...values) { args = values; return statement; },
        async first() {
          if (sql.includes('SELECT version FROM auth_session_versions')) return { version: 0 };
          if (sql.includes('INSERT INTO api_rate_limits')) {
            const [key, now, , cutoff] = args;
            const current = limits.get(key);
            const next = !current || current.windowStartedAt <= cutoff
              ? { windowStartedAt: now, requestCount: 1 }
              : { ...current, requestCount: current.requestCount + 1 };
            limits.set(key, next);
            return { request_count: next.requestCount, window_started_at: next.windowStartedAt };
          }
          if (sql.includes('INSERT INTO image_generation_usage')) {
            const [id, userId, createdAt, , cutoff, limit] = args;
            const used = [...usage.values()].filter(row =>
              row.userId === userId && row.createdAt > cutoff && ['reserved', 'completed'].includes(row.status)
            ).length;
            if (used >= limit) return null;
            usage.set(id, { id, userId, createdAt, status: 'reserved', objectKey: null });
            return { id };
          }
          if (sql.includes('SELECT COUNT(*) AS used')) {
            const [userId, cutoff] = args;
            const used = [...usage.values()].filter(row =>
              row.userId === userId && row.createdAt > cutoff && ['reserved', 'completed'].includes(row.status)
            ).length;
            return { used };
          }
          if (sql.includes('SELECT object_key')) {
            const [id, userId] = args;
            const row = usage.get(id);
            return row?.userId === userId && row.status === 'completed'
              ? { object_key: row.objectKey }
              : null;
          }
          throw new Error('Unexpected D1 first() query: ' + sql);
        },
        async run() {
          if (sql.includes('DELETE FROM api_rate_limits')) return { meta: { changes: 0 } };
          if (sql.includes("SET status = 'completed'")) {
            const [objectKey, completedAt, id, userId] = args;
            const row = usage.get(id);
            if (row?.userId === userId && row.status === 'reserved') {
              Object.assign(row, { status: 'completed', objectKey, completedAt });
              return { meta: { changes: 1 } };
            }
            return { meta: { changes: 0 } };
          }
          if (sql.includes("SET status = 'refunded'")) {
            const [id, userId] = args;
            const row = usage.get(id);
            if (row?.userId === userId && row.status === 'reserved') {
              row.status = 'refunded';
              return { meta: { changes: 1 } };
            }
            return { meta: { changes: 0 } };
          }
          throw new Error('Unexpected D1 run() query: ' + sql);
        }
      };
      return statement;
    }
  };
}

function makeImageStorageBinding() {
  const objects = new Map();
  return {
    idFromName: key => key,
    get(key) {
      if (!objects.has(key)) {
        const values = new Map();
        const storage = {
          async get(name) { return values.get(name); },
          async put(name, value) {
            if (typeof name === 'object') for (const [k, v] of Object.entries(name)) values.set(k, v);
            else values.set(name, value);
          },
          async deleteAll() { values.clear(); },
          async setAlarm() {},
          async deleteAlarm() {}
        };
        const instance = new ImageStorageDurableObject({ storage });
        objects.set(key, { fetch: (input, init) => instance.fetch(new Request(input, init)) });
      }
      return objects.get(key);
    }
  };
}

function makeEnv({ imageResult = { image: PNG_BASE64 } } = {}) {
  const db = makeDatabase();
  let aiCalls = 0;
  const env = {
    AUTH_SECRET: 'test-only-secret-for-image-generation',
    MESSENGER_DB: db,
    IMAGE_STORAGE: makeImageStorageBinding(),
    CONVERSATIONS: { idFromName: key => key, get: () => ({ fetch: async () => Response.json({}) }) },
    AI: {
      async run() {
        aiCalls++;
        if (aiCalls === 1) return { response: JSON.stringify({ intent: 'generate_image', prompt: 'A tiny red bicycle on a white background' }) };
        return imageResult;
      }
    }
  };
  return { env, db, getAiCalls: () => aiCalls };
}

async function sessionCookie(env, id) {
  return createMcpSessionCookie(env, { id, name: id, username: id });
}

test('real chat handler generates, stores, and serves an image only to its owning account', async () => {
  const { env, db, getAiCalls } = makeEnv();
  const ownerCookie = await sessionCookie(env, 'account-owner');
  const response = await core.fetch(new Request('https://redlighte.ir/api/chat', {
    method: 'POST',
    headers: { Cookie: ownerCookie, 'Content-Type': 'application/json', Origin: 'https://redlighte.ir' },
    body: JSON.stringify({ message: 'یه تصویر از دوچرخه قرمز بساز' })
  }), env);

  assert.equal(response.status, 200);
  const payload = await response.json();
  assert.equal(payload.image.mime_type, 'image/png');
  assert.match(payload.image.url, /^\/api\/images\/[0-9a-f-]{36}$/i);
  assert.equal(payload.image_quota.used, 1);
  assert.equal(getAiCalls(), 2);

  const ownerImage = await core.fetch(new Request('https://redlighte.ir' + payload.image.url, {
    headers: { Cookie: ownerCookie, Origin: 'https://redlighte.ir' }
  }), env);
  assert.equal(ownerImage.status, 200);
  assert.equal(ownerImage.headers.get('content-type'), 'image/png');
  assert.equal(ownerImage.headers.get('cache-control'), 'private, no-store');
  assert.deepEqual(new Uint8Array(await ownerImage.arrayBuffer()), Uint8Array.from(Buffer.from(PNG_BASE64, 'base64')));

  const otherCookie = await sessionCookie(env, 'account-other');
  const otherImage = await core.fetch(new Request('https://redlighte.ir' + payload.image.url, {
    headers: { Cookie: otherCookie, Origin: 'https://redlighte.ir' }
  }), env);
  assert.equal(otherImage.status, 404);
  assert.equal(db.usage.get(payload.image.id).userId, 'account-owner');
});

test('real chat handler refunds the reserved quota when image generation fails', async () => {
  const { env, db } = makeEnv({ imageResult: {} });
  const cookie = await sessionCookie(env, 'account-failure');
  const response = await core.fetch(new Request('https://redlighte.ir/api/chat', {
    method: 'POST',
    headers: { Cookie: cookie, 'Content-Type': 'application/json', Origin: 'https://redlighte.ir' },
    body: JSON.stringify({ message: 'لطفاً یک تصویر از یک دوچرخه بساز' })
  }), env);

  assert.equal(response.status, 502);
  const payload = await response.json();
  assert.equal(payload.code, 'IMAGE_GENERATION_FAILED');
  assert.equal(payload.image_quota.used, 0);
  assert.equal(payload.image_quota.remaining, 5);
  assert.equal([...db.usage.values()][0].status, 'refunded');
});
