import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeMemory,
  getMemoryCategories,
  retrieveMemories,
  searchMemories,
  addManualMemory,
  updateManualMemory,
  proposeMemoryConflict,
  resolveMemoryConflict,
  archiveMemory,
  restoreMemory,
  mergeMemories
} from './memory-store.js';

function mockStore(t, initial = null) {
  const original = globalThis.fetch;
  let stored = initial;
  t.after(() => { globalThis.fetch = original; });
  globalThis.fetch = async (url, options = {}) => {
    if (options.method === 'PUT') {
      const body = JSON.parse(options.body);
      stored = JSON.parse(Buffer.from(body.content, 'base64').toString('utf8'));
      return new Response('{}', { status: 201 });
    }
    if (!stored) return new Response('{}', { status: 404 });
    return new Response(JSON.stringify({
      sha: 'test-sha',
      content: Buffer.from(JSON.stringify(stored)).toString('base64')
    }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };
  return () => stored;
}

test('v4 records migrate in memory to v5 without losing the saved fact', () => {
  const data = normalizeMemory({
    version: 4,
    enabled: true,
    memories: [{
      id: 'legacy-name',
      key: 'profile.name',
      type: 'profile',
      content: 'The user is named Sepehr.',
      confidence: 0.99,
      importance: 0.98,
      status: 'active'
    }]
  });
  assert.equal(data.version, 5);
  assert.equal(data.memories.length, 1);
  assert.equal(data.memories[0].id, 'legacy-name');
  assert.equal(data.memories[0].category, 'identity.name');
  assert.equal(data.memories[0].scope, 'account');
  assert.deepEqual(data.memories[0].versions, []);
});

test('memory categories support nested paths', () => {
  const categories = getMemoryCategories();
  assert.ok(categories.some(item => item.id === 'education.subjects' && item.parent === 'education'));
  assert.ok(categories.some(item => item.id === 'preferences.communication' && item.parent === 'preferences'));
});

test('manual memories keep category, tags, scope, and provenance', async t => {
  const read = mockStore(t);
  const memory = await addManualMemory({ GITHUB_TOKEN: 'test' }, 'tester', {
    type: 'project',
    category: 'projects.redlighte',
    content: 'The user is rebuilding Redlighte.',
    tags: ['redlighte', 'web'],
    scope: 'account'
  });
  assert.equal(memory.category, 'projects.redlighte');
  assert.deepEqual(memory.tags, ['redlighte', 'web']);
  assert.equal(memory.source.manual, true);
  assert.equal(read().version, 5);
});

test('editing a memory preserves its previous version', async t => {
  mockStore(t);
  const env = { GITHUB_TOKEN: 'test' };
  const created = await addManualMemory(env, 'tester', {
    type: 'preference', category: 'preferences', key: 'preference.color',
    content: 'The favorite color is green.'
  });
  const updated = await updateManualMemory(env, 'tester', created.id, {
    content: 'The favorite color is blue.'
  });
  assert.equal(updated.content, 'The favorite color is blue');
  assert.equal(updated.versions.length, 1);
  assert.equal(updated.versions[0].content, 'The favorite color is green');
});

test('pending conflict proposals never enter model retrieval', async t => {
  mockStore(t);
  const env = { GITHUB_TOKEN: 'test' };
  const original = await addManualMemory(env, 'tester', {
    type: 'preference', key: 'preference.color', content: 'The favorite color is green.'
  });
  const pending = await proposeMemoryConflict(env, 'tester', original.id, {
    content: 'The favorite color is blue.',
    evidence: 'My favorite color is blue.',
    confidence: 0.96,
    importance: 0.9
  });
  const { data } = await import('./memory-store.js').then(async mod => {
    const file = await mod.getMemory(env, 'tester');
    return file;
  });
  assert.equal(pending.status, 'pending_review');
  assert.deepEqual(retrieveMemories(data, 'favorite color').map(item => item.id), [original.id]);
});

test('accepting a conflict updates the original record and retains its prior version', async t => {
  mockStore(t);
  const env = { GITHUB_TOKEN: 'test' };
  const original = await addManualMemory(env, 'tester', {
    type: 'preference', key: 'preference.color', content: 'The favorite color is green.'
  });
  const pending = await proposeMemoryConflict(env, 'tester', original.id, {
    content: 'The favorite color is blue.', evidence: 'My favorite color is blue.',
    confidence: 0.96, importance: 0.9
  });
  const result = await resolveMemoryConflict(env, 'tester', pending.id, 'accept');
  assert.equal(result.memory.id, original.id);
  assert.equal(result.memory.content, 'The favorite color is blue');
  assert.equal(result.memory.versions[0].content, 'The favorite color is green');
  assert.equal(result.review.status, 'superseded');
});

test('archived memories are excluded from retrieval and can be restored', async t => {
  mockStore(t);
  const env = { GITHUB_TOKEN: 'test' };
  const memory = await addManualMemory(env, 'tester', {
    type: 'goal', key: 'goal.study', content: 'The user is studying mathematics.'
  });
  assert.equal(await archiveMemory(env, 'tester', memory.id), true);
  let snapshot = await (await import('./memory-store.js')).getMemory(env, 'tester');
  assert.deepEqual(retrieveMemories(snapshot.data, 'mathematics'), []);
  assert.equal(await restoreMemory(env, 'tester', memory.id), true);
  snapshot = await (await import('./memory-store.js')).getMemory(env, 'tester');
  assert.equal(retrieveMemories(snapshot.data, 'mathematics')[0]?.id, memory.id);
});

test('conversation and project memories are retrieved only inside their matching scope', () => {
  const data = normalizeMemory({
    version: 5, enabled: true,
    memories: [
      { id: 'account', type: 'fact', key: 'fact.math', content: 'The user studies mathematics.', status: 'active', scope: 'account' },
      { id: 'chat-one', type: 'fact', key: 'fact.chat', content: 'This chat is about geometry.', status: 'active', scope: 'conversation', scopeId: 'chat-1' },
      { id: 'project-one', type: 'project', key: 'project.site', content: 'The website uses a dark theme.', status: 'active', scope: 'project', scopeId: 'project-1' }
    ]
  });
  assert.deepEqual(retrieveMemories(data, 'geometry website mathematics', 8, { conversationId: 'chat-1' }).map(item => item.id).sort(), ['account', 'chat-one']);
  assert.deepEqual(retrieveMemories(data, 'website theme', 8, { projectIds: ['project-1'] }).map(item => item.id), ['project-one']);
});

test('search filters by nested category and review status', () => {
  const data = normalizeMemory({
    version: 5, enabled: true,
    memories: [
      { id: 'a', type: 'skill', key: 'skill.math', category: 'education.subjects.math', content: 'The user studies algebra.', status: 'active' },
      { id: 'b', type: 'project', key: 'project.site', category: 'projects.web', content: 'The user builds a website.', status: 'pending_review' }
    ]
  });
  assert.deepEqual(searchMemories(data, '', { category: 'education' }).map(item => item.id), ['a']);
  assert.deepEqual(searchMemories(data, '', { status: 'pending_review' }).map(item => item.id), ['b']);
});

test('merge keeps the chosen primary memory and archives the other records from retrieval', async t => {
  mockStore(t);
  const env = { GITHUB_TOKEN: 'test' };
  const first = await addManualMemory(env, 'tester', { type: 'project', key: 'project.alpha', content: 'Project Alpha is active.' });
  const second = await addManualMemory(env, 'tester', { type: 'project', key: 'project.beta', content: 'Project Beta is active.' });
  const merged = await mergeMemories(env, 'tester', [first.id, second.id], first.id);
  assert.equal(merged.id, first.id);
  assert.ok(merged.relations.includes(second.id));
  const snapshot = await (await import('./memory-store.js')).getMemory(env, 'tester');
  assert.equal(snapshot.data.memories.find(item => item.id === second.id).status, 'superseded');
});
