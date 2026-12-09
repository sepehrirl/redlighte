import test from 'node:test';
import assert from 'node:assert/strict';
import { handleButy } from '../worker/buty.mjs';

const makeRequest = (body, method = 'POST', path = '/api/buty/chat') => new Request('https://redlighte.ir' + path, {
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

test('BUTY image vision uses Cloudflare Workers AI and returns a target-focused palette', async () => {
  let invocation;
  const image = 'data:image/jpeg;base64,ZmFrZS1pbWFnZQ==';
  const response = await handleButy(makeRequest({ image, focus: 'nails' }, 'POST', '/api/buty/vision'), {
    AI: { run: async (model, input) => {
      invocation = { model, input };
      return { response: JSON.stringify({ focus: 'nails', region: 'nail plates', palette: [{ hex: '#B86A91', label: 'رز ملایم' }], confidence: 'high', notes: 'رنگ پوست و پس‌زمینه نادیده گرفته شد.' }) };
    } }
  }, authenticated);
  const payload = await response.json();
  assert.equal(response.status, 200);
  assert.equal(invocation.model, '@cf/meta/llama-4-scout-17b-16e-instruct');
  assert.equal(invocation.input.messages[0].content[1].type, 'image_url');
  assert.equal(invocation.input.messages[0].content[1].image_url.url, image);
  assert.deepEqual(invocation.input.response_format, { type: 'json_object' });
  assert.match(invocation.input.messages[0].content[0].text, /nail|ناخن/i);
  assert.equal(payload.focus, 'nails');
  assert.equal(payload.palette[0].hex, '#B86A91');
});

test('BUTY image vision rejects unauthenticated requests before calling Workers AI', async () => {
  let called = false;
  const response = await handleButy(makeRequest({ image: 'data:image/jpeg;base64,ZmFrZQ==', focus: 'nails' }, 'POST', '/api/buty/vision'), {
    AI: { run: async () => { called = true; return { response: '{}' }; } }
  }, async () => null);
  assert.equal(response.status, 401);
  assert.equal(called, false);
});

test('BUTY image vision validates image data and focus before calling Workers AI', async () => {
  for (const body of [
    { image: 'https://example.com/image.jpg', focus: 'nails' },
    { image: 'data:image/svg+xml;base64,PHN2Zz4=', focus: 'nails' },
    { image: 'data:image/jpeg;base64,ZmFrZS1pbWFnZQ==', focus: 'unknown' }
  ]) {
    let called = false;
    const response = await handleButy(makeRequest(body, 'POST', '/api/buty/vision'), {
      AI: { run: async () => { called = true; return { response: '{}' }; } }
    }, authenticated);
    assert.equal(response.status, 400);
    assert.equal(called, false);
  }
});

test('BUTY image vision reports missing AI configuration without fabricating a palette', async () => {
  const response = await handleButy(makeRequest({ image: 'data:image/jpeg;base64,ZmFrZS1pbWFnZQ==', focus: 'auto' }, 'POST', '/api/buty/vision'), {}, authenticated);
  assert.equal(response.status, 503);
});
