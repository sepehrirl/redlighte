import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = file => fs.readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const core = read('worker/index-core.js');
const google = read('worker/google-auth.js');
const pulse = read('worker/pulse-auth.js');
const vault = read('worker/vault.js');
const game = read('worker/game-api.js');
const articles = read('worker/article-engagement.js');

test('core issues and verifies account sessions only with AUTH_SECRET', () => {
  assert.match(core, /sign\(payload,env\.AUTH_SECRET\)/);
  const verifier = core.match(/export async function readSession\([\s\S]*?\n\}/)?.[0] || '';
  assert.match(verifier, /sign\(payload,env\.AUTH_SECRET\)/);
  assert.doesNotMatch(verifier, /GITHUB_TOKEN/);
});

test('Google OAuth state, pending state, and sessions use AUTH_SECRET', () => {
  assert.match(google, /signPayload\(\{state,nonce,returnTo,exp:Date\.now\(\)\+600000\},env\.AUTH_SECRET\)/);
  assert.match(google, /verifyPayload\(stateCookie,env\.AUTH_SECRET\)/);
  assert.match(google, /verifyPayload\(raw,env\.AUTH_SECRET\)/);
  assert.match(google, /sign\(payload,env\.AUTH_SECRET\)/);
  const verifier = google.match(/async function readSession\([\s\S]*?\n\}/)?.[0] || '';
  assert.match(verifier, /sign\(payload,env\.AUTH_SECRET\)/);
  assert.doesNotMatch(verifier, /GITHUB_TOKEN/);
});

test('Pulse accepts only sessions signed with AUTH_SECRET', () => {
  const verifier = pulse.match(/export async function getPulseSession\([\s\S]*?\n\}/)?.[0] || '';
  assert.match(verifier, /sign\(payload, env\.AUTH_SECRET\)/);
  assert.doesNotMatch(verifier, /GITHUB_TOKEN/);
});

test('Vault accepts only sessions signed with AUTH_SECRET', () => {
  const verifier = vault.match(/async function readSession\([\s\S]*?\}\n/ )?.[0] || '';
  assert.match(verifier, /sign\(payload,env\.AUTH_SECRET\)/);
  assert.doesNotMatch(verifier, /GITHUB_TOKEN/);
});

test('Game accepts only sessions signed with AUTH_SECRET', () => {
  const verifier = game.match(/async function readSession\([\s\S]*?\}\n/ )?.[0] || '';
  assert.match(verifier, /sign\(p,env\.AUTH_SECRET\)/);
  assert.doesNotMatch(verifier, /GITHUB_TOKEN/);
});

test('Articles engagement accepts only sessions signed with AUTH_SECRET', () => {
  const verifier = articles.match(/async function readArticleSession\([\s\S]*?\n\}/)?.[0] || '';
  assert.match(verifier, /sign\(payload,env\.AUTH_SECRET\)/);
  assert.doesNotMatch(verifier, /GITHUB_TOKEN/);
});
