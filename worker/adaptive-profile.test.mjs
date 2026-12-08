import test from 'node:test';
import assert from 'node:assert/strict';
import {
  adaptiveProfilePath,
  emptyAdaptiveProfile,
  normalizeAdaptiveProfile,
  mergeAdaptiveObservation,
  buildAdaptiveContext,
  isSafeAdaptiveObservation
} from './adaptive-profile.js';

const observe = (overrides = {}) => {
  const value = {
    kind: 'interest',
    key: 'short-form-video',
    value: 'short-form video creation',
    evidence: 'I enjoy creating short-form videos.',
    confidence: 0.9,
    conversationId: 'conversation-1',
    observedAt: '2026-12-01T10:00:00.000Z',
    ...overrides
  };
  return { ...value, sourceText: overrides.sourceText || value.evidence };
};

test('adaptive profiles are addressed by immutable account IDs', () => {
  const accountId = 'c2d7e9c2-9d0d-4c8f-a2a8-19b0d7d1b3f1';
  assert.equal(adaptiveProfilePath(accountId), `profiles/${accountId}/adaptive-profile.json`);
  assert.notEqual(adaptiveProfilePath(accountId), adaptiveProfilePath('e7a5a9c1-3f74-4f4a-9c2a-0c0a3b8c2f10'));
  assert.throws(() => adaptiveProfilePath('../other-user'), /Invalid account ID/);
});

test('a new account starts with a blank, enabled adaptive profile', () => {
  assert.deepEqual(emptyAdaptiveProfile(), {
    version: 1,
    enabled: true,
    observations: [],
    style: {},
    interests: [],
    knowledge: [],
    updatedAt: null
  });
});

test('an observation without an exact quote from the user is rejected', () => {
  const result = mergeAdaptiveObservation(emptyAdaptiveProfile(), observe({
    evidence: 'I love creating videos.',
    sourceText: 'I enjoy creating short-form videos.'
  }));
  assert.equal(result.accepted, false);
  assert.equal(result.reason, 'evidence_mismatch');
});

test('a single incidental mention does not become an established interest', () => {
  const result = mergeAdaptiveObservation(emptyAdaptiveProfile(), observe({
    value: 'Instagram',
    key: 'instagram',
    evidence: 'I saw an Instagram reel yesterday.'
  }));
  assert.equal(result.accepted, true);
  assert.equal(result.profile.interests.length, 0);
});

test('an interest becomes established only after repeated independent conversations', () => {
  let profile = emptyAdaptiveProfile();
  for (const [index, conversationId] of ['chat-a', 'chat-b', 'chat-c'].entries()) {
    const result = mergeAdaptiveObservation(profile, observe({
      key: 'video-editing',
      value: 'video editing',
      evidence: 'I enjoy video editing.',
      conversationId,
      observedAt: `2026-12-0${index + 1}T10:00:00.000Z`
    }));
    profile = result.profile;
  }
  assert.equal(profile.interests.length, 1);
  assert.equal(profile.interests[0].status, 'established');
  assert.equal(profile.interests[0].observations, 3);
});

test('repeating the same observation in one conversation does not inflate confidence', () => {
  let profile = emptyAdaptiveProfile();
  profile = mergeAdaptiveObservation(profile, observe({ conversationId: 'same-chat' })).profile;
  const second = mergeAdaptiveObservation(profile, observe({ conversationId: 'same-chat' }));
  assert.equal(second.accepted, false);
  assert.equal(second.reason, 'duplicate_conversation');
  assert.equal(second.profile.interests.length, 0);
});

test('unrelated interests are not inserted into the adaptive system context', () => {
  let profile = emptyAdaptiveProfile();
  for (const conversationId of ['chat-a', 'chat-b', 'chat-c']) {
    profile = mergeAdaptiveObservation(profile, observe({
      key: 'instagram-reels',
      value: 'Instagram reels',
      evidence: 'I enjoy watching Instagram reels.',
      conversationId
    })).profile;
  }
  assert.equal(buildAdaptiveContext(profile, 'Help me solve this algebra equation.'), '');
  assert.match(buildAdaptiveContext(profile, 'Give me ideas for Instagram reels.'), /Instagram reels/);
});


test('repeated communication patterns become account-level style guidance', () => {
  let profile = emptyAdaptiveProfile();
  for (const [index, conversationId] of ['style-a', 'style-b', 'style-c'].entries()) {
    profile = mergeAdaptiveObservation(profile, observe({
      kind: 'style',
      key: 'verbosity',
      value: 'concise',
      evidence: 'Please keep your answers concise.',
      sourceText: 'Please keep your answers concise.',
      conversationId,
      observedAt: `2026-12-0${index + 1}T10:00:00.000Z`
    })).profile;
  }
  assert.equal(profile.style.verbosity.status, 'established');
  assert.match(buildAdaptiveContext(profile, 'Explain this algebra problem.'), /verbosity: concise/);
});

test('disabled adaptive profiles never influence model context', () => {
  const profile = normalizeAdaptiveProfile({ ...emptyAdaptiveProfile(), enabled: false });
  assert.equal(buildAdaptiveContext(profile, 'Instagram reels'), '');
});

test('sensitive and high-risk personal observations are rejected', () => {
  assert.equal(isSafeAdaptiveObservation(observe({ value: 'medical diagnosis', evidence: 'I have a medical diagnosis.' })), false);
  assert.equal(isSafeAdaptiveObservation(observe({ value: 'home address', evidence: 'My home address is 12 Example Street.' })), false);
});

test('profile normalization drops malformed observations and bounds stored data', () => {
  const profile = normalizeAdaptiveProfile({
    version: 99,
    enabled: true,
    observations: [{ kind: 'unknown', key: 'x', value: 'y' }, ...Array.from({ length: 250 }, (_, i) => ({
      kind: 'interest', key: `topic-${i}`, value: `topic ${i}`, confidence: 0.8,
      conversationId: `chat-${i}`, observedAt: '2026-12-01T10:00:00.000Z'
    }))],
    style: {},
    interests: [],
    knowledge: []
  });
  assert.equal(profile.version, 1);
  assert.ok(profile.observations.length <= 200);
  assert.ok(profile.observations.every(item => item.kind !== 'unknown'));
});
