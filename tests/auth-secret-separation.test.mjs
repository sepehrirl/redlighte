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
const line = (source, prefix) => source.split('\n').find(value => value.startsWith(prefix)) || '';

test('core issues and verifies account sessions only with AUTH_SECRET', () => {
  assert.match(core, /sign\(payload,env\.AUTH_SECRET\)/);
  const verifier = line(core, 'export async function readSession');
  assert.match(verifier, /sign\(payload,env\.AUTH_SECRET\)/);
  assert.doesNotMatch(verifier, /GITHUB_TOKEN/);
});

test('Google OAuth state, pending state, and sessions use AUTH_SECRET', () => {
  assert.match(google, /signPayload\(\{state,nonce,codeVerifier,returnTo,ageConfirmed:url\.searchParams\.get\('ageConfirmed'\)==='1',privacyAcknowledged:url\.searchParams\.get\('privacyAcknowledged'\)==='1',termsAccepted:url\.searchParams\.get\('termsAccepted'\)==='1',exp:Date\.now\(\)\+600000\},env\.AUTH_SECRET\)/);
  assert.match(google, /verifyPayload\(stateCookie,env\.AUTH_SECRET\)/);
  assert.match(google, /verifyPayload\(raw,env\.AUTH_SECRET\)/);
  assert.match(google, /sign\(payload,env\.AUTH_SECRET\)/);
  assert.match(google, /code_challenge_method','S256'/);
  assert.match(google, /code_verifier:statePayload\.codeVerifier/);
  assert.match(google, /import \{ readSession \} from '\.\/index-core\.js'/);
  assert.match(google, /getSessionVersion\(env,user\.id\)/);
  assert.doesNotMatch(google, /async function readSession/);
});

test('Pulse accepts only sessions signed with AUTH_SECRET', () => {
  assert.match(pulse, /import \{ readSession \} from '\.\/index-core\.js'/);
  assert.match(pulse, /return readSession\(request, env\)/);
});

test('Vault accepts only sessions signed with AUTH_SECRET', () => {
  assert.match(vault, /import \{ readSession \} from '\.\/index-core\.js'/);
  assert.doesNotMatch(vault, /async function readSession/);
});

test('Game accepts only sessions signed with AUTH_SECRET', () => {
  assert.match(game, /import \{ readSession \} from '\.\/index-core\.js'/);
  assert.doesNotMatch(game, /async function readSession/);
});

test('Articles engagement accepts only sessions signed with AUTH_SECRET', () => {
  const verifier = articles.match(/async function readArticleSession\([\s\S]*?\n\}/)?.[0] || '';
  assert.match(verifier, /sign\(payload,env\.AUTH_SECRET\)/);
  assert.doesNotMatch(verifier, /GITHUB_TOKEN/);
});
