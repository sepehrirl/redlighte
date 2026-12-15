import test from 'node:test';
import assert from 'node:assert/strict';
import { ImageStorageDurableObject, storeImageBytes, readImageBytes, deleteImageBytes } from '../worker/image-storage.js';

function makeStorage() {
  const values = new Map();
  let alarm = null;
  return {
    values,
    get alarmAt() { return alarm; },
    async get(key) { return values.get(key); },
    async put(key, value) {
      if (typeof key === 'object') for (const [k, v] of Object.entries(key)) values.set(k, v);
      else values.set(key, value);
    },
    async deleteAll() { values.clear(); },
    async setAlarm(value) { alarm = value; },
    async deleteAlarm() { alarm = null; }
  };
}

function makeEnv() {
  const storage = makeStorage();
  const instance = new ImageStorageDurableObject({ storage });
  return {
    env: { IMAGE_STORAGE: { idFromName: key => key, get: () => ({ fetch: (input, init) => instance.fetch(new Request(input, init)) }) } },
    storage
  };
}

test('stores and reads images across chunks without changing bytes', async () => {
  const { env, storage } = makeEnv();
  const bytes = Uint8Array.from({ length: 180_123 }, (_, index) => index % 251);
  await storeImageBytes(env, 'account-a:image-a', bytes);
  const response = await readImageBytes(env, 'account-a:image-a');
  assert.equal(response.status, 200);
  assert.deepEqual(new Uint8Array(await response.arrayBuffer()), bytes);
  assert.ok(storage.alarmAt > Date.now());
});

test('rejects empty and oversized image bodies', async () => {
  const { env } = makeEnv();
  const stub = env.IMAGE_STORAGE.get();
  assert.equal((await stub.fetch('https://image-storage.internal/image', { method: 'PUT', body: new Uint8Array() })).status, 413);
  assert.equal((await stub.fetch('https://image-storage.internal/image', { method: 'PUT', body: new Uint8Array(10 * 1024 * 1024 + 1) })).status, 413);
});

test('deletes stored bytes on explicit cleanup and after retention alarm', async () => {
  const { env, storage } = makeEnv();
  await storeImageBytes(env, 'account-a:image-a', Uint8Array.from([1, 2, 3]));
  await deleteImageBytes(env, 'account-a:image-a');
  assert.equal(storage.values.size, 0);
  await storeImageBytes(env, 'account-a:image-b', Uint8Array.from([4, 5, 6]));
  await new ImageStorageDurableObject({ storage }).alarm();
  assert.equal(storage.values.size, 0);
});
