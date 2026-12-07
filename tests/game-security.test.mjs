import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const api = fs.readFileSync(new URL('../worker/game-api.js', import.meta.url), 'utf8');

test('client-submitted scores are never treated as verified wins', () => {
  assert.match(api, /const won\s*=\s*false/);
  assert.match(api, /verified:\s*false/);
  assert.doesNotMatch(api, /const won=score>=\(WIN_THRESHOLDS\[game\]/);
});

test('unverified scores cannot change leaderboard XP, coins, or wins', () => {
  assert.match(api, /rewardedRunsToday/);
  assert.match(api, /rewardDay/);
  assert.match(api, /rewardGranted/);
  assert.match(api, /g\.xp=Math\.max\(0,Number\(g\.xp\)\|\|0\)\+\(rewardGranted\?10:0\)/);
  assert.match(api, /g\.coins=Math\.max\(0,Number\(g\.coins\)\|\|0\)\+\(rewardGranted\?5:0\)/);
  assert.doesNotMatch(api, /g\.xp\s*\+=\s*10\s*\+\s*Math\.min\(30,score\)/);
  assert.doesNotMatch(api, /g\.wins\s*=/);
});

test('challenge scores require a server-verified run', () => {
  assert.match(api, /run\.verified\s*!==\s*true/);
});

test('daily play quests progress independently without trusting score thresholds', () => {
  assert.match(api, /id:'play5'/);
  assert.match(api, /id:'play10'/);
  assert.match(api, /for\s*\(const def of QUESTS\.filter\(x=>x\.action===action\)\)/);
  assert.doesNotMatch(api, /applyQuestProgress\(q,'win',1\)/);
  assert.doesNotMatch(api, /applyQuestProgress\(q,'score20',1\)/);
});

test('client SDK does not submit unverified challenge scores', () => {
  const sdk = fs.readFileSync(new URL('../game/game-sdk.js', import.meta.url), 'utf8');
  assert.match(sdk, /if\(id&&j\.verified===true\)/);
});
