import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { MAX_FILE_BYTES, SUPPORTED_FOCI } from '../buty/color-lab.mjs';

const read = path => fs.readFileSync(new URL('../' + path, import.meta.url), 'utf8');

test('BUTY Color Lab sends an optimized image to the Cloudflare vision API with an explicit target', () => {
  const html = read('buty/index.html');
  const source = read('buty/color-lab.mjs');
  assert.match(html, /id="butyVisionUpload"/);
  assert.match(html, /id="butyVisionFocus"/);
  assert.match(html, /value="nails"/);
  assert.match(html, /برای تحلیل، تصویر فشرده‌شده به Cloudflare Workers AI ارسال می‌شود/);
  assert.match(source, /fetch\(['"]\/api\/buty\/vision/);
  assert.match(source, /createImageBitmap/);
  assert.match(source, /canvas\.toBlob/);
  assert.match(source, /SUPPORTED_FOCI/);
  assert.doesNotMatch(source, /getImageData/);
  assert.doesNotMatch(source, /extractPaletteFromPixels/);
  assert.equal(MAX_FILE_BYTES, 5 * 1024 * 1024);
  assert.ok(SUPPORTED_FOCI.includes('nails'));
  assert.ok(SUPPORTED_FOCI.includes('face'));
});
