import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=resolve(process.env.BODOBAT_QA_ROOT||fileURLToPath(new URL('../',import.meta.url)));
const protectedBlobs={
 'games/bodo-battle/engine.mjs':'43378cc8429c6107eebad7f4fb80fdfa897af60a',
 'games/bodo-battle/style.css':'0474c8fce07bdb14e25daf84dc9d0d62113111c0',
 'games/bodo-battle/online.mjs':'0742a4635c1e87ccaa707191b401e2b666510ecd',

};
test('the three protected legacy online/engine files remain byte-for-byte identical to source main',()=>{
 for(const [path,wanted] of Object.entries(protectedBlobs)){
  const bytes=readFileSync(resolve(root,path));
  const actual=createHash('sha1').update(Buffer.from('blob '+bytes.length+'\0')).update(bytes).digest('hex');
  assert.equal(actual,wanted,path);
 }
});
test('v17 approved balance marker and legacy match fallback are present',()=>{const text=readFileSync(resolve(root,'games/bodo-battle-offline/engine.mjs'),'utf8');assert.match(text,/BALANCE_VERSION=2/);assert.match(text,/balanceVersion:g.balanceVersion===BALANCE_VERSION\?BALANCE_VERSION:1/);assert.match(text,/DRAFT_PATTERN=Object.freeze\(\[0,1,0,1,0,1,0,1,0,1,0,1\]\)/);});

test('authorized lobby/Worker update keeps legacy and new game IDs distinct, health gate and route contracts',()=>{
 const lobby=readFileSync(resolve(root,'online/lobby.js'),'utf8'),worker=readFileSync(resolve(root,'worker/src/index.js'),'utf8'),html=readFileSync(resolve(root,'online/index.html'),'utf8');
 assert.match(lobby,/bodo-battle-v2/);assert.match(lobby,/'bodo-battle':/);
 assert.match(lobby,/bodoBattleV2===true/);assert.match(lobby,/bodoBattleV2Rules===2/);
 const gateSource=lobby.match(/function supportsBattleServer\([^\n]+/)[0];
 const gate=new Function(gateSource+';return supportsBattleServer')();
 assert.equal(gate({ok:true,bodoBattle:true},'bodo-battle'),true);
 assert.equal(gate({ok:true,bodoBattle:true},'bodo-battle-v2'),false);
 assert.equal(gate({ok:true,bodoBattle:true,bodoBattleV2:true,bodoBattleV2Rules:1},'bodo-battle-v2'),false);
 assert.equal(gate({ok:true,bodoBattle:true,bodoBattleV2:true,bodoBattleV2Rules:2},'bodo-battle-v2'),true);
 assert.match(lobby,/gameId==='bodo-battle-v2'\?'\.\.\/games\/bodo-battle-offline\/\?mode=online/);
 assert.match(lobby,/games\/bodo-battle\/\?online=1/);
 assert.match(html,/value="bodo-battle-v4-standard">ボドバト<\/option>/);assert.doesNotMatch(html,/value="bodo-battle(?:-v[23]|-v4-advance)?"/);assert.match(lobby,/currentBodoBattleOnly:true/);
 assert.match(worker,/BATTLE_ID='bodo-battle', BATTLE_V2_ID='bodo-battle-v2'/);
 assert.match(worker,/bodoBattleV2Rules:BATTLE_V2_VERSION/);
});
