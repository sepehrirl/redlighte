import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = file => fs.readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const core = read('worker/index-core.js');
const router = read('worker/index.js');

test('only Worker-generated Pulse context is inserted into the system message', () => {
  assert.match(core, /request\.headers\.get\(['"]x-redlighte-internal-pulse['"]\)\s*===\s*['"]1['"]/);
  assert.match(router, /forwardedHeaders\.delete\(['"]x-redlighte-internal-pulse['"]\)/);
  assert.match(router, /forwardedHeaders\.set\(['"]x-redlighte-internal-pulse['"],\s*['"]1['"]\)/);
});

test('chat history is bounded before model context processing', () => {
  assert.match(core, /Array\.isArray\(body\?\.messages\)\s*\?\s*body\.messages\.slice\(-MAX_CONTEXT_MESSAGES\)/);
});

test('AI errors do not return internal provider error details to clients', () => {
  assert.doesNotMatch(core, /detail:error\?\.message/);
});
