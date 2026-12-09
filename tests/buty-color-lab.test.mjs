import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { extractPaletteFromPixels } from '../buty/color-lab.mjs';

const read = path => fs.readFileSync(new URL('../' + path, import.meta.url), 'utf8');

function rgbaPixels(colors) {
  return new Uint8ClampedArray(colors.flatMap(([r, g, b, count, alpha = 255]) =>
    Array.from({ length: count }, () => [r, g, b, alpha])
  ).flat());
}

test('BUTY Color Lab returns the most frequent color buckets in descending order', () => {
  const pixels = rgbaPixels([
    [245, 20, 20, 8],
    [20, 30, 240, 4],
    [20, 220, 40, 2]
  ]);
  const palette = extractPaletteFromPixels(pixels, 2);
  assert.deepEqual(palette.map(item => item.hex), ['#f51414', '#141ef0']);
  assert.deepEqual(palette.map(item => item.count), [8, 4]);
});

test('BUTY Color Lab ignores mostly transparent pixels', () => {
  const pixels = rgbaPixels([
    [250, 10, 10, 5, 20],
    [10, 20, 250, 2, 255]
  ]);
  const palette = extractPaletteFromPixels(pixels, 5);
  assert.deepEqual(palette.map(item => item.hex), ['#0a14fa']);
});

test('BUTY Color Lab handles invalid pixel buffers and bounds the palette size', () => {
  assert.deepEqual(extractPaletteFromPixels(null), []);
  assert.deepEqual(extractPaletteFromPixels([1, 2, 3]), []);
  const pixels = rgbaPixels(Array.from({ length: 10 }, (_, index) => [index * 20, 0, 0, 1]));
  assert.ok(extractPaletteFromPixels(pixels, 100).length <= 8);
});

test('BUTY exposes AI-assisted focus-region extraction with explicit user controls', () => {
  const html = read('buty/index.html');
  const source = read('buty/color-lab.mjs');
  assert.match(html, /id="butyVisionUpload"/);
  assert.match(html, /id="butyVisionFocus"/);
  assert.match(html, /id="butyColorAnalyze"/);
  assert.match(html, /id="butyColorPalette"/);
  assert.match(html, /id="butyColorUseMakeup"/);
  assert.match(html, /تصویر برای شناسایی ناحیه به Workers AI کلادفلر ارسال می‌شود/);
  assert.ok(source.includes('MAX_FILE_BYTES = 5 * 1024 * 1024'));
  assert.match(source, /createImageBitmap/);
  assert.match(source, /getImageData/);
  assert.ok(source.includes("fetch('/api/buty/vision'"));
  assert.match(source, /extractPaletteFromRegions/);
  assert.match(source, /function transferPaletteToStudio/);
  assert.doesNotMatch(source, /localStorage/);
});
