import test from 'node:test';
import assert from 'node:assert/strict';
import { extractHtml5MediaCandidates } from './downloader-engine/html5.js';
import { extractRegisteredMedia, listBuiltinExtractors } from './downloader-engine/builtins.js';

const safe = value => {
  try {
    const url = new URL(value);
    return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password;
  } catch { return false; }
};

test('extracts HTML5 video and source URLs regardless of attribute order', () => {
  const html = '<video controls src="https://cdn.example.test/movie.mp4"></video><video poster="cover.jpg"><source type="video/mp4" src="/movie-720.mp4"></video>';
  const items = extractHtml5MediaCandidates(html, 'https://site.example.test/watch', safe);
  assert.deepEqual(items.map(item => item.url), [
    'https://cdn.example.test/movie.mp4',
    'https://site.example.test/movie-720.mp4'
  ]);
});

test('accepts safely exposed HLS playlist URLs as stream candidates', () => {
  const html = '<video><source src="/hls/master.m3u8" type="application/vnd.apple.mpegurl"></video>';
  const items = extractHtml5MediaCandidates(html, 'https://site.example.test/watch', safe);
  assert.equal(items.length, 1);
  assert.equal(items[0].format, 'hls');
});

test('ignores unsafe schemes, credentials, and non-media sources', () => {
  const html = '<video src="javascript:alert(1)"></video><source src="https://user:pass@cdn.example.test/movie.mp4"><source src="https://cdn.example.test/page.html">';
  assert.deepEqual(extractHtml5MediaCandidates(html, 'https://site.example.test/watch', safe), []);
});

test('deduplicates repeated media sources', () => {
  const html = '<video src="/movie.mp4"></video><source src="/movie.mp4">';
  const items = extractHtml5MediaCandidates(html, 'https://site.example.test/watch', safe);
  assert.equal(items.length, 1);
});

test('routes HTML page inspection through the registered built-in extractor', () => {
  const html = '<video src="/clip.mp4"></video>';
  const items = extractRegisteredMedia(html, 'https://media.example.test/watch', safe);
  assert.equal(items.length, 1);
  assert.equal(items[0].source, 'html5');
  assert.deepEqual(listBuiltinExtractors().map(item => item.id), ['instagram', 'youtube', 'html5-media']);
});

test('does not route non-HTTP pages through a built-in extractor', () => {
  assert.deepEqual(extractRegisteredMedia('<video src="/clip.mp4"></video>', 'javascript:alert(1)', safe), []);
});
