import test from 'node:test';
import assert from 'node:assert/strict';
import { handleButy } from '../worker/buty.mjs';

const makeRequest = (body, method = 'POST') => new Request('https://redlighte.ir/api/buty/chat', {
  method,
  headers: { 'Content-Type': 'application/json', Origin: 'https://redlighte.ir' },
  ...(body === undefined ? {} : { body: JSON.stringify(body) })
});
const authenticated = async () => ({ id: 'account-1', username: 'test-user' });

test('BUTY rejects unauthenticated chat before calling the AI provider', async () => {
  let called = false;
  const response = await handleButy(makeRequest({ message: 'Suggest a nail color' }), {
    AI: { run: async () => { called = true; return { response: 'unexpected' }; } }
  }, async () => null);
  assert.equal(response.status, 401);
  assert.equal(called, false);
});

test('BUTY answers an authenticated text request through the existing Workers AI binding', async () => {
  let invocation;
  const response = await handleButy(makeRequest({ message: 'برای ناخن ایده رنگ بده' }), {
    AI: { run: async (model, input) => { invocation = { model, input }; return { response: 'پیشنهاد رنگ یاسی و شیری.' }; } }
  }, authenticated);
  const payload = await response.json();
  assert.equal(response.status, 200);
  assert.equal(payload.message, 'پیشنهاد رنگ یاسی و شیری.');
  assert.equal(invocation.model, '@cf/zai-org/glm-4.7-flash');
  assert.equal(invocation.input.messages.at(-1).content, 'برای ناخن ایده رنگ بده');
  assert.match(invocation.input.messages[0].content, /non-judgmental|nonjudgmental/i);
});

test('BUTY rejects an empty message without invoking AI', async () => {
  let called = false;
  const response = await handleButy(makeRequest({ message: '   ' }), {
    AI: { run: async () => { called = true; return { response: 'unexpected' }; } }
  }, authenticated);
  assert.equal(response.status, 400);
  assert.equal(called, false);
});

test('BUTY enforces its message length limit', async () => {
  const response = await handleButy(makeRequest({ message: 'x'.repeat(6001) }), {
    AI: { run: async () => ({ response: 'unexpected' }) }
  }, authenticated);
  assert.equal(response.status, 413);
});

test('BUTY reports missing AI configuration without fabricating a response', async () => {
  const response = await handleButy(makeRequest({ message: 'سلام' }), {}, authenticated);
  assert.equal(response.status, 503);
});

test('BUTY handles preflight and unsupported methods', async () => {
  const options = await handleButy(makeRequest(undefined, 'OPTIONS'), {}, authenticated);
  const get = await handleButy(makeRequest(undefined, 'GET'), {}, authenticated);
  assert.equal(options.status, 204);
  assert.equal(get.status, 405);
});

test('BUTY returns a controlled provider error when Workers AI fails', async () => {
  const response = await handleButy(makeRequest({ message: 'سلام' }), {
    AI: { run: async () => { throw new Error('provider detail'); } }
  }, authenticated);
  const payload = await response.json();
  assert.equal(response.status, 502);
  assert.equal(payload.code, 'BUTY_AI_ERROR');
  assert.doesNotMatch(JSON.stringify(payload), /provider detail/);
});
