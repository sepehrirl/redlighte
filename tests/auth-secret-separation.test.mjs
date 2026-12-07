import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = file => fs.readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const core = read('worker/index-core.js');
const google = read('worker/google-auth.js');
const pulse = read('worker/pulse-auth.js');
const vault = read('worker/vault.js');
const game = read('worker/game-api.js');

test('core issues new account sessions with AUTH_SECRET and accepts legacy sessions', () => {
  assert.match(core, /sign\(payload,env\.AUTH_SECRET\)/);
  assert.match(core, /sign\(payload,env\.GITHUB_TOKEN\)/);
});

test('Google OAuth state, pending state, and sessions use AUTH_SECRET with legacy verification', () => {
  assert.match(google, /signPayload\(\{state,nonce,returnTo,exp:Date\.now\(\)\+600000\},env\.AUTH_SECRET\)/);
  assert.match(google, /verifyPayload\(stateCookie,env\)/);
  assert.match(google, /verifyPayload\(raw,env\)/);
  assert.match(google, /sign\(payload,env\.AUTH_SECRET\)/);
  assert.match(google, /sign\(payload,env\.GITHUB_TOKEN\)/);
});

test('Pulse accepts sessions signed with the new or legacy secret', () => {
  assert.match(pulse, /sign\(payload, env\.AUTH_SECRET\)/);
  assert.match(pulse, /sign\(payload, env\.GITHUB_TOKEN\)/);
});

test('Vault accepts sessions signed with the new or legacy secret', () => {
  assert.match(vault, /sign\(payload,env\.AUTH_SECRET\)/);
  assert.match(vault, /sign\(payload,env\.GITHUB_TOKEN\)/);
});

test('Game accepts sessions signed with the new or legacy secret', () => {
  assert.match(game, /sign\(p,env\.AUTH_SECRET\)/);
  assert.match(game, /sign\(p,env\.GITHUB_TOKEN\)/);
});
