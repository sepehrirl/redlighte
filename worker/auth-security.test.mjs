import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = path => fs.readFileSync(new URL(path, import.meta.url), 'utf8');
const core = read('./index-core.js');
const google = read('./google-auth.js');
const pulse = read('./pulse-auth.js');
const game = read('./game-api.js');
const vault = read('./vault.js');
const memory = read('./memory.js');
const room = read('./room.js');
const accountPage = fs.readFileSync(new URL('../account/index.html', import.meta.url), 'utf8');

test('signup and password changes enforce the same 12-character minimum', () => {
  assert.match(core, /password\.length<12/);
  assert.match(core, /newPassword\.length<12/);
});

test('password changes increment the shared session version', () => {
  assert.match(core, /bumpSessionVersion\(env,session\.id\)/);
  assert.match(core, /getSessionVersion\(env,data\.id\)/);
  assert.match(core, /Number\(data\.sv\|\|0\)!==currentVersion/);
});

test('Google, Pulse, Game and Vault use the shared revocable session verifier', () => {
  assert.match(google, /import \{ readSession \} from '\.\/index-core\.js'/);
  assert.match(google, /getSessionVersion\(env,user\.id\)/);
  assert.match(pulse, /return readSession\(request, env\)/);
  assert.match(game, /import \{ readSession \} from '\.\/index-core\.js'/);
  assert.match(vault, /import \{ readSession \} from '\.\/index-core\.js'/);
});

test('Google and password sessions use the same seven-day lifetime', () => {
  assert.match(core, /exp:Date\.now\(\)\+604800000/);
  assert.match(google, /exp:Date\.now\(\)\+604800000/);
  assert.match(google, /Max-Age=604800/);
});

test('login, signup, chat and speech throttles use persistent D1 storage', () => {
  assert.match(core, /consumeRateLimit\(env,`signup:/);
  assert.match(core, /consumeRateLimit\(env,`login:/);
  assert.match(core, /consumeRateLimit\(env,`chat:/);
  assert.match(core, /consumeRateLimit\(env,`speech:/);
  assert.doesNotMatch(core, /speechRequestWindows/);
});

test('authentication no longer collects per-user device telemetry', () => {
  assert.doesNotMatch(core, /await logDeviceInput\(/);
});

test('sensitive account mutations reject untrusted browser origins', () => {
  assert.match(core, /Untrusted request origin/);
  assert.match(core, /request\.method!=='GET'&&!trustedOrigin\(origin\)/);
  assert.match(core, /trustedOrigin\(request\.headers\.get\('Origin'\)\)/);
});

test('memory extraction rejects more address and contact information patterns', () => {
  assert.match(memory, /آدرس منزل/);
  assert.match(memory, /کد پستی/);
  assert.match(memory, /phone number/);
});

test('Room user search is query-gated and rate-limited', () => {
  assert.match(room, /consumeRateLimit\(env,`room-users:/);
  assert.match(room, /if\(n\.length<2\)/);
  assert.match(room, /startsWith\(n\)/);
});

test('Room chat messages are throttled per participant', () => {
  assert.match(room, /window\.count>=5/);
  assert.match(room, /CHAT_RATE_LIMITED/);
});

test('users can revoke all sessions from account security settings', () => {
  assert.match(core, /api\/account\/sessions\/revoke/);
  assert.match(core, /All sessions have been revoked/);
  assert.match(accountPage, /securityLogoutAll/);
  assert.match(accountPage, /api\/account\/sessions\/revoke/);
});

test('username changes do not migrate legacy device-input telemetry', () => {
  const start = core.indexOf('async function changeUsername(');
  const end = core.indexOf('function validAvatar', start);
  assert.ok(start >= 0 && end > start, 'changeUsername implementation is present');
  const implementation = core.slice(start, end);
  assert.equal(implementation.includes('device-input/'), false);
});

test('username changes keep linked Google sign-in mappings pointed at the renamed account', () => {
  const start = core.indexOf('async function changeUsername(');
  const end = core.indexOf('function validAvatar', start);
  assert.ok(start >= 0 && end > start, 'changeUsername implementation is present');
  const implementation = core.slice(start, end);
  assert.match(implementation, /authProviders\?\.google\?\.sub/);
  assert.match(implementation, /google-accounts\//);
  assert.match(implementation, /userId/);
  assert.match(implementation, /username:next/);
});
