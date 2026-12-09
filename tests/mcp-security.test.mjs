import test from 'node:test';
import assert from 'node:assert/strict';
import {
  base64url,
  createPkceChallenge,
  verifyPkce,
  hashSecret,
  safeEqual,
  parseBearerToken,
  normalizeScopes,
  hasRequiredScopes,
} from '../worker/mcp-security.js';

test('base64url encodes bytes without padding or non-url characters', () => {
  assert.equal(base64url(new Uint8Array([251, 255, 239])), '-__v');
});

test('PKCE challenge uses SHA-256 and verifies the matching verifier', async () => {
  const verifier = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-._~';
  const challenge = await createPkceChallenge(verifier);
  assert.match(challenge, /^[A-Za-z0-9_-]{43}$/);
  assert.equal(await verifyPkce(verifier, challenge), true);
  assert.equal(await verifyPkce(verifier + 'x', challenge), false);
});

test('PKCE rejects malformed verifier and challenge inputs', async () => {
  assert.equal(await verifyPkce('short', 'not-a-challenge'), false);
  await assert.rejects(() => createPkceChallenge('short'), /verifier/i);
});

test('secret hashes are deterministic SHA-256 base64url digests', async () => {
  const first = await hashSecret('a-long-random-secret');
  const second = await hashSecret('a-long-random-secret');
  assert.equal(first, second);
  assert.match(first, /^[A-Za-z0-9_-]{43}$/);
  assert.notEqual(first, await hashSecret('another-secret'));
});

test('safeEqual compares equal and unequal strings safely', () => {
  assert.equal(safeEqual('token-value', 'token-value'), true);
  assert.equal(safeEqual('token-value', 'token-valuE'), false);
  assert.equal(safeEqual('short', 'longer'), false);
  assert.equal(safeEqual('', ''), true);
});

test('bearer token parser accepts only a single well-formed bearer credential', () => {
  assert.equal(parseBearerToken(new Headers({ Authorization: 'Bearer abcdefghijklmnopqrstuvwx' })), 'abcdefghijklmnopqrstuvwx');
  assert.equal(parseBearerToken(new Headers({ Authorization: 'Basic abc' })), null);
  assert.equal(parseBearerToken(new Headers({ Authorization: 'Bearer abc extra' })), null);
  assert.equal(parseBearerToken(new Headers()), null);
});

test('scope normalization deduplicates known scopes and ignores unknown scopes', () => {
  assert.deepEqual(normalizeScopes('profile chats:read chats:write profile admin'), ['chats:read', 'chats:write', 'profile']);
  assert.deepEqual(normalizeScopes(['memory:read', 'memory:write', 'unknown']), ['memory:read', 'memory:write']);
});

test('scope checks require every requested scope', () => {
  assert.equal(hasRequiredScopes(['profile', 'chats:read'], ['profile']), true);
  assert.equal(hasRequiredScopes(['profile'], ['profile', 'chats:read']), false);
});
