import test from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import { handleVault } from './vault.js';

if (!globalThis.crypto) globalThis.crypto = webcrypto;

async function signedCookie(user, secret = 'vault-test-secret') {
  const payload = btoa(JSON.stringify({ ...user, exp: Date.now() + 60_000 }));
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const signature = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payload)));
  return payload + '.' + [...signature].map(x => x.toString(16).padStart(2, '0')).join('');
}

function fixtureData(overrides = {}) {
  return { version: 2, collections: [], items: [], trash: [], ...overrides };
}

async function invoke(t, data, body, method = 'POST') {
  const previous = globalThis.fetch;
  let writes = 0;
  globalThis.fetch = async (_url, options = {}) => {
    if (options.method === 'PUT') {
      writes++;
      return new Response('{"ok":true}', { status: 200 });
    }
    return new Response(JSON.stringify({ sha: 'vault-sha', content: btoa(JSON.stringify(data)) }), { status: 200 });
  };
  t.after(() => { globalThis.fetch = previous; });
  const cookie = await signedCookie({ id: 'user-1', username: 'alice', name: 'Alice' });
  const headers = new Headers({ Cookie: 'redlighte_session=' + cookie, Origin: 'https://redlighte.ir', 'Content-Type': 'application/json' });
  const request = new Request('https://redlighte.ir/api/vault', {
    method,
    headers,
    ...(body === undefined ? {} : { body: JSON.stringify(body) })
  });
  const response = await handleVault(request, { AUTH_SECRET: 'vault-test-secret', GITHUB_TOKEN: 'unused-token', MESSENGER_DB: { prepare: () => ({ bind: () => ({ first: async () => null }) }) } }, new URL('https://redlighte.ir/api/vault'));
  return { response, writes: () => writes };
}

test('Vault rejects unsupported item types during update', async t => {
  const data = fixtureData({ items: [{ id: 'item-1', title: 'Title', body: 'Body', type: 'note', tags: [] }] });
  const { response, writes } = await invoke(t, data, { action: 'update', id: 'item-1', type: '<script>' });
  assert.equal(response.status, 400);
  assert.equal(writes(), 0);
});

test('Vault rejects blank titles and bodies during update', async t => {
  const data = fixtureData({ items: [{ id: 'item-1', title: 'Title', body: 'Body', type: 'note', tags: [] }] });
  const blankTitle = await invoke(t, data, { action: 'update', id: 'item-1', title: '   ' });
  assert.equal(blankTitle.response.status, 400);
  const blankBody = await invoke(t, data, { action: 'update', id: 'item-1', body: '   ' });
  assert.equal(blankBody.response.status, 400);
});

test('Vault rejects items assigned to collections that do not belong to the user', async t => {
  const { response, writes } = await invoke(t, fixtureData(), { action: 'create', title: 'Title', body: 'Body', type: 'note', collectionId: 'foreign-collection' });
  assert.equal(response.status, 400);
  assert.equal(writes(), 0);
});

test('Vault refuses to create more than 500 items instead of silently dropping older data', async t => {
  const items = Array.from({ length: 500 }, (_, i) => ({ id: 'item-' + i, title: 'Title', body: 'Body', type: 'note' }));
  const { response, writes } = await invoke(t, fixtureData({ items }), { action: 'create', title: 'New', body: 'Body', type: 'note' });
  assert.equal(response.status, 409);
  assert.equal(writes(), 0);
});

test('Vault refuses to restore an item when the item limit is reached', async t => {
  const items = Array.from({ length: 500 }, (_, i) => ({ id: 'item-' + i, title: 'Title', body: 'Body', type: 'note' }));
  const trash = [{ id: 'deleted-1', title: 'Deleted', body: 'Body', type: 'note' }];
  const { response, writes } = await invoke(t, fixtureData({ items, trash }), { action: 'restore', id: 'deleted-1' });
  assert.equal(response.status, 409);
  assert.equal(writes(), 0);
});

test('Vault refuses to create more than 100 collections', async t => {
  const collections = Array.from({ length: 100 }, (_, i) => ({ id: 'collection-' + i, name: 'Collection ' + i }));
  const { response, writes } = await invoke(t, fixtureData({ collections }), { action: 'collection_create', name: 'Another' });
  assert.equal(response.status, 409);
  assert.equal(writes(), 0);
});

test('Vault returns not found when permanently deleting a missing trash item', async t => {
  const { response, writes } = await invoke(t, fixtureData(), { action: 'permanent_delete', id: 'missing' });
  assert.equal(response.status, 404);
  assert.equal(writes(), 0);
});
