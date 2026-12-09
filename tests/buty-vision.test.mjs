import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { handleButy } from '../worker/buty.mjs';
import { extractPaletteFromRegions } from '../buty/color-lab.mjs';

const read = path => fs.readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const authenticated = async () => ({ id: 'account-1', username: 'test-user' });

function visionRequest({ focus = 'nails', image = new Blob([new Uint8Array([137, 80, 78, 71])], { type: 'image/png' }) } = {}) {
  const form = new FormData();
  form.set('focus', focus);
  form.set('image', image, 'sample.png');
  return new Request('https://redlighte.ir/api/buty/vision', { method: 'POST', body: form, headers: { Origin: 'https://redlighte.ir' } });
}

test('BUTY image analysis requires the shared Redlighte session before invoking Workers AI', async () => {
  let called = false;
  const response = await handleButy(visionRequest(), { AI: { run: async () => { called = true; return {}; } } }, async () => null);
  assert.equal(response.status, 401);
  assert.equal(called, false);
});

test('BUTY vision delegates focus-region detection to Cloudflare Workers AI', async () => {
  let invocation;
  const response = await handleButy(visionRequest({ focus: 'nails' }), {
    AI: { run: async (model, input) => {
      invocation = { model, input };
      return { objects: [{ label: 'fingernail', confidence: 0.94, x_min: 0.2, y_min: 0.3, x_max: 0.42, y_max: 0.55 }] };
    } }
  }, authenticated);
  const payload = await response.json();
  assert.equal(response.status, 200);
  assert.equal(invocation.model, '@cf/moondream/moondream3.1-9B-A2B');
  assert.equal(invocation.input.task, 'detect');
  assert.equal(invocation.input.target, 'fingernail');
  assert.match(invocation.input.image, /^data:image\/png;base64,/);
  assert.deepEqual(payload.regions, [{ label: 'fingernail', confidence: 0.94, x: 0.2, y: 0.3, width: 0.22, height: 0.25 }]);
  assert.equal(payload.focus, 'nails');
});

test('BUTY vision rejects unsupported focus and unsupported images without invoking AI', async () => {
  let called = false;
  const env = { AI: { run: async () => { called = true; return {}; } } };
  const invalidFocus = await handleButy(visionRequest({ focus: 'background' }), env, authenticated);
  const invalidType = await handleButy(visionRequest({ image: new Blob(['not an image'], { type: 'text/plain' }) }), env, authenticated);
  assert.equal(invalidFocus.status, 400);
  assert.equal(invalidType.status, 415);
  assert.equal(called, false);
});

test('BUTY color extraction samples only AI-detected regions and ignores surrounding pixels', () => {
  const pixels = new Uint8ClampedArray([
    245, 20, 20, 255, 245, 20, 20, 255, 20, 30, 240, 255, 20, 30, 240, 255,
    245, 20, 20, 255, 245, 20, 20, 255, 20, 30, 240, 255, 20, 30, 240, 255
  ]);
  const palette = extractPaletteFromRegions(pixels, 4, 2, [{ x: 0.5, y: 0, width: 0.5, height: 1 }], 3);
  assert.deepEqual(palette.map(item => item.hex), ['#141ef0']);
});

test('BUTY redirects guests to the shared Account login/signup screen and returns after authentication', () => {
  const source = read('buty/buty.js');
  const account = read('account/index.html');
  assert.match(source, /location\.replace\('\/account\/\?next='\s*\+\s*encodeURIComponent\('\/buty\/'\)\)/);
  assert.match(account, /new URLSearchParams\(location\.search\)\.get\('next'\)/);
});

test('BUTY Color Lab offers explicit subject focus and uses Cloudflare vision rather than a whole-image palette', () => {
  const html = read('buty/index.html');
  const source = read('buty/color-lab.mjs');
  assert.match(html, /id="butyVisionFocus"/);
  assert.match(html, /value="nails"/);
  assert.match(html, /value="makeup"/);
  assert.match(html, /تصویر برای شناسایی ناحیه به Workers AI کلادفلر ارسال می‌شود/);
  assert.match(source, /fetch\('\/api\/buty\/vision'/);
  assert.match(source, /extractPaletteFromRegions/);
  assert.doesNotMatch(source, /extractPaletteFromPixels\(pixels,\s*5\)/);
});

test('BUTY motion design includes 3D depth, progressive reveal, and mobile performance rules', () => {
  const css = read('buty/buty.css');
  const source = read('buty/buty.js');
  assert.match(css, /perspective:/);
  assert.match(css, /transform-style:\s*preserve-3d/);
  assert.match(css, /@keyframes\s+buty-/);
  assert.match(css, /\.buty-reveal\.is-visible/);
  assert.match(css, /@media\s*\(max-width:\s*600px\)/);
  assert.match(source, /function initRevealAnimations\(/);
  assert.match(source, /IntersectionObserver/);
});
