import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const source = fs.readFileSync('intelligence-ui.js', 'utf8');

test('My Intelligence dashboard script parses and is isolated behind its navigation button', () => {
  assert.doesNotThrow(() => new vm.Script(source));
  assert.match(source, /getElementById\('intelligenceButton'\)/);
  assert.match(source, /if \(!button\) return/);
});

test('dashboard reads authenticated adaptive profile and explicit memory APIs', () => {
  assert.match(source, /\/api\/intelligence\/profile/);
  assert.match(source, /\/api\/memory\?/);
  assert.match(source, /credentials:'include'/);
});

test('dashboard exposes adaptive learning controls and explicit-memory lifecycle actions', () => {
  for (const action of ['toggleLearning', 'clearProfile', 'resolve', 'archive', 'restore', 'removeMemory', 'editForm']) {
    assert.match(source, new RegExp(action));
  }
  assert.match(source, /pending_review/);
  assert.match(source, /includeArchived=true/);
  assert.match(source, /learningHistory/);
  assert.match(source, /learningHistoryDesc/);
  assert.match(source, /item\.observations/);
  assert.match(source, /state\.allMemories=Array\.isArray\(results\[1\]\.memories\)/);
});

test('dashboard renders memory text through textContent rather than interpolating saved content into HTML', () => {
  assert.match(source, /card\.append\(top,el\('p','',m\.content\)\)/);
  assert.doesNotMatch(source, /innerHTML\s*=/);
});
