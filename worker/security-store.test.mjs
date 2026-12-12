import test from 'node:test';
import assert from 'node:assert/strict';
import { consumeRateLimit, getSessionVersion, bumpSessionVersion } from './security-store.js';

function fakeDb() {
  const limits = new Map();
  const versions = new Map();
  return {
    prepare(sql) {
      let values = [];
      const statement = {
        bind(...args) { values = args; return statement; },
        async first() {
          if (sql.includes('FROM auth_session_versions')) {
            const row = versions.get(values[0]);
            return row ? { version: row } : null;
          }
          if (sql.includes('INSERT INTO auth_session_versions')) {
            const next = (versions.get(values[0]) || 0) + 1;
            versions.set(values[0], next);
            return { version: next };
          }
          if (sql.includes('INSERT INTO api_rate_limits')) {
            const [key, now, , cutoff] = values;
            const old = limits.get(key);
            const row = !old || old.windowStartedAt <= cutoff
              ? { windowStartedAt: now, requestCount: 1 }
              : { ...old, requestCount: old.requestCount + 1 };
            limits.set(key, row);
            return { request_count: row.requestCount, window_started_at: row.windowStartedAt };
          }
          throw new Error('Unexpected SQL: ' + sql);
        },
        async run() { return { success: true }; }
      };
      return statement;
    }
  };
}

test('rate limit allows requests up to the configured threshold and blocks the next', async () => {
  const env = { MESSENGER_DB: fakeDb() };
  const first = await consumeRateLimit(env, 'login:alice', 2, 60_000, 1_000_000);
  const second = await consumeRateLimit(env, 'login:alice', 2, 60_000, 1_000_001);
  const third = await consumeRateLimit(env, 'login:alice', 2, 60_000, 1_000_002);
  assert.equal(first.allowed, true);
  assert.equal(second.allowed, true);
  assert.equal(third.allowed, false);
  assert.equal(third.count, 3);
});

test('rate limit resets after its fixed window expires', async () => {
  const env = { MESSENGER_DB: fakeDb() };
  await consumeRateLimit(env, 'chat:user-1', 1, 60_000, 1_000_000);
  const afterWindow = await consumeRateLimit(env, 'chat:user-1', 1, 60_000, 1_060_001);
  assert.equal(afterWindow.allowed, true);
  assert.equal(afterWindow.count, 1);
});

test('session versions default to zero and increment monotonically', async () => {
  const env = { MESSENGER_DB: fakeDb() };
  assert.equal(await getSessionVersion(env, 'user-1'), 0);
  assert.equal(await bumpSessionVersion(env, 'user-1', 100), 1);
  assert.equal(await getSessionVersion(env, 'user-1'), 1);
  assert.equal(await bumpSessionVersion(env, 'user-1', 200), 2);
});
