import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root=process.cwd();
const read=(file)=>fs.readFileSync(path.join(root,file),'utf8');
const registry=read('game/game-registry.js');
const api=read('worker/game-api.js');
const sw=read('game/sw.js');
const ids=[...registry.matchAll(/id:'([^']+)'/g)].map(x=>x[1]);

test('registry IDs are unique, URL-safe and have matching backend rules',()=>{
  assert.ok(ids.length>=3,'expected registered games');
  assert.equal(new Set(ids).size,ids.length,'duplicate game IDs');
  const idBlock=api.match(/const GAME_IDS=new Set\(\[([^\]]+)\]\)/);
  assert.ok(idBlock,'backend GAME_IDS set missing');
  const backendIds=[...idBlock[1].matchAll(/'([^']+)'/g)].map(x=>x[1]);
  const thresholdBlock=api.match(/const WIN_THRESHOLDS=\{([\s\S]*?)\};/);
  assert.ok(thresholdBlock,'backend win thresholds missing');
  const thresholdIds=[...thresholdBlock[1].matchAll(/'([^']+)'\s*:/g)].map(x=>x[1]);
  for(const id of ids){
    assert.ok(backendIds.includes(id),'backend does not accept '+id);
    assert.ok(thresholdIds.includes(id),'missing win threshold for '+id);
  }
  assert.equal(backendIds.length,ids.length,'backend contains unregistered game IDs');
});

test('every registered game has an authenticated route and the shared result SDK',()=>{
  for(const id of ids){
    const file='game/'+id+'/index.html';
    assert.ok(fs.existsSync(path.join(root,file)),'missing route '+file);
    const html=read(file);
    assert.match(html,/\/game\/game-sdk\.js/ ,id+' does not load the shared result SDK');
    assert.match(html,/\/game\/game-registry\.js/ ,id+' does not load the central registry');
    if(id==='2048')assert.match(html,/\/game\/2048\.js/);
    else if(id==='red-dash')assert.match(html,/\/game\/red-dash\.js/);
    else assert.match(html,/\/game\/standalone\.js/);
    assert.ok(sw.includes(id+'/'),'route is missing from offline precache: '+id);
  }
});

test('standalone title pages share one stylesheet instead of duplicating inline CSS',()=>{
  for(const id of ['redrush','redlight','grid','memory','red-orbit','red-break']){
    const html=read('game/'+id+'/index.html');
    assert.match(html,/\/game\/standalone\.css/);
    assert.doesNotMatch(html,/<style>/i);
  }
  assert.ok(fs.existsSync(path.join(root,'game/standalone.css')));
});

test('all local assets referenced by Game HTML pages exist',()=>{
  const files=['game/index.html',...ids.map(id=>'game/'+id+'/index.html')];
  for(const file of files){
    const html=read(file);
    for(const match of html.matchAll(/(?:src|href)="([^"]+)"/g)){
      const raw=match[1];
      if(!raw.startsWith('/'))continue;
      const pathname=new URL(raw,'https://redlighte.ir').pathname;
      if(pathname==='/')continue;
      assert.ok(fs.existsSync(path.join(root,pathname.slice(1))),file+' references missing '+pathname);
    }
  }
});

test('navigation and progress screens contain no inactive duplicate controls',()=>{
  const nav=read('game/game-nav.js');
  const phase2=read('game/phase2.js');
  assert.doesNotMatch(nav,/gameSoundToggle|forceSound|p3Sound|redlighte-game-sound-ping/);
  assert.match(nav,/\/account\/\?next=%2Fgame%2F/);
  assert.doesNotMatch(phase2,/friendUser|challengeGame|gameOfDay|Events/);
  assert.match(phase2,/data-claim/);
  assert.match(phase2,/leaderboard/);
  assert.match(phase2,/\/api\/game\/progress/);
  assert.doesNotMatch(phase2,/\/api\/game\/social/);
  const social=read('game/social.js');
  assert.match(social,/socialChallengeSend/);
  assert.match(social,/data-challenge-accept/);
  assert.match(social,/data-challenge-play/);
});

test('challenge scores must match a saved run and the challenged game',()=>{
  assert.match(api,/url\.pathname==='\/api\/game\/progress'/);
  assert.match(api,/async function progress\(/);
  assert.match(api,/challengeId=clean\(body\?\.challengeId,80\)/);
  assert.match(api,/challenge\.game!==game/);
  assert.match(api,/run\.challengeId!==id\|\|run\.game!==c\.game\|\|run\.score!==score/);
  assert.match(read('game/game-sdk.js'),/JSON\.stringify\(\{id,score,runId\}\)/);
});

test('each game creates one run ID per playthrough for safe retries',()=>{
  assert.match(read('game/standalone.js'),/runId=crypto\.randomUUID\(\)/);
  assert.match(read('game/red-dash.js'),/runId=crypto\.randomUUID\(\)/);
  assert.match(read('game/2048.js'),/runId=crypto\.randomUUID\(\)/);
});

test('service worker precaches all shared game runtime assets',()=>{
  for(const asset of ['standalone.css','standalone.js','game-sdk.js','game-registry.js','phase2.js','phase3.js','game-nav.js','social.js','2048.js','red-dash.js']){
    assert.ok(sw.includes(asset),'missing precached asset '+asset);
  }
  assert.match(sw,/redlighte-game-v14/);
  assert.ok(sw.includes('game.css?v=20261203-unified-theme-1'));
  assert.ok(sw.includes('/ecosystem-theme.js?v=3'));
  assert.ok(sw.includes('/ecosystem-font.css?v=20261203-3'));
});
