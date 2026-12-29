import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {GameAudio,VoiceBank,victoryVoiceAge} from '../games/bodojan/game-audio.mjs';
test('delayed final recorded victory is audible when ordinary action voice would expire',async()=>{
 let now=0,finish,heard=[];
 const context={state:'running',currentTime:0,createGain:()=>({gain:{value:1},connect(){},disconnect(){}}),createBufferSource:()=>({connect(){},disconnect(){},start(){heard.push(this.buffer.id)},stop(){}})};
 const voices={load:id=>new Promise(r=>finish=()=>r({id})),failed:new Set()};
 const g=new GameAudio({player:{context,gain:{},stop(){}},voices,now:()=>now});
 assert(g.playVoice('first-place'));now=1700;finish();await Promise.resolve();assert.deepEqual(heard,['first-place']);
 assert(g.playVoice('first-place-high'));now=4500;finish();await Promise.resolve();assert.deepEqual(heard,['first-place','first-place-high']);
 assert(g.playVoice('ron'));now+=501;finish();await Promise.resolve();assert.equal(heard.length,2);
 assert(g.playVoice('first-place'));g.stop();now+=100;finish();await Promise.resolve();assert.equal(heard.length,2);
 assert(g.playVoice('first-place'));now+=5001;finish();await Promise.resolve();assert.equal(heard.length,2);
});
test('selecting a CV and unlocking the browser explicitly prime its supplied victory lines in all modes',()=>{
 const src=readFileSync(new URL('../games/bodojan/game-audio.mjs',import.meta.url),'utf8');
 assert.match(src,/game\.voices\.prefetch\('start'\);game\.prepareVictory\?\.\(cv\)/);
 assert.match(src,/warmReady\(\)\{\s*this\.prepareStart\?\.\(\);this\.prepareVictory\?\.\(\)/);
 assert((src.match(/this\.warmReady\(\)/g)||[]).length>=2);
 assert.match(src,/VICTORY_VOICE_IDS\.filter\(id=>bank\.urls\.has\(id\)\)/);
 assert.equal(victoryVoiceAge('first-place'),5000);assert.equal(victoryVoiceAge('first-place-high'),5000);assert.equal(victoryVoiceAge('ron'),500);
 for(const cv of ['ichika','kiho','yudai','momo','juri']){
  const bank=new VoiceBank(async()=>({ok:true,arrayBuffer:async()=>new ArrayBuffer(8)}),cv,true,true);
  assert.equal(bank.urls.has('first-place'),cv!=='juri');
  assert.equal(bank.urls.has('first-place-high'),cv==='momo');
 }
 for(const file of ['../games/bodojan/index.html','../games/bodojan/plus/index.html','../games/bodojan/plus/play.html','../online/lobby.js'])assert.match(readFileSync(new URL(file,import.meta.url),'utf8'),/game-audio\.mjs\?v=\d+/);
});
test('Plus final leaderboard calls victory exactly once across a reconnect for the same match and never gives a losing local player the winner voice',()=>{
 const src=readFileSync(new URL('../games/bodojan/plus/play.html',import.meta.url),'utf8');
 const fn=src.slice(src.indexOf('function showPlusFinalResult(actions={}){'),src.indexOf("document.addEventListener('keydown'",src.indexOf('function showPlusFinalResult(actions={}){')));
 const simulate=new Function('args',`
  let S,serial=0,plusFinalCueRef=null,plusFinalCuePlayedKey=null;\n  const plusCpuMatchAllowed=true,plusOnlinePage=false;
  const callbacks=[],heard=[],el={dataset:{view:'end'},classList:{contains:()=>false}};
  const $=()=>el,openDialog=()=>{},avatarIds=[],avatar=()=>'',formatPoints=String,escapePlusName=String,plusFinishText=String,resultLater=()=>{},startRound=()=>{},goHome=()=>{};
  const BodojanResults={finalMarkup:()=>'',finalAudio:opts=>callbacks.push(opts)};
  const audio={play:()=>{},victory:score=>heard.push(score)};
  ${fn}
  for(const x of args){
   if(x==='cue'){const cb=callbacks.at(-1);if(cb?.valid())cb.victory();continue}
   serial++;S={phase:'result',plan:{finished:true},players:x.scores.map(score=>({score})),detailRevealKey:x.key};showPlusFinalResult();
  }
  return {heard,count:callbacks.length};`);
 const WIN={scores:[28100,27300,24500,20100],key:'room-1:result'};
 const LOSE={scores:[20000,30000,25000,25000],key:'room-2:result'};
 assert.deepEqual(simulate([WIN,'cue',WIN,'cue',LOSE,'cue']),{heard:[28100,null],count:2});
 assert.deepEqual(simulate([WIN,WIN,'cue']),{heard:[28100],count:2});
});

test('new Yudai start, reach and victory recordings replace the shared assets in every edition',()=>{
 const bank=new VoiceBank(async()=>({ok:true,arrayBuffer:async()=>new ArrayBuffer(8)}),'yudai',true,true);
 const replacements={'start':'対局開始！ゆ.m4a','reach':'リーチゆ.m4a','first-place':'当然の結果だ…ゆ.m4a'};
 for(const [id,filename] of Object.entries(replacements)){
  const url=bank.urls.get(id);
  assert.equal(decodeURIComponent(url.pathname.split('/').at(-1)),filename);
  assert.equal(url.searchParams.get('v'),'119');
  const bytes=readFileSync(new URL('../'+encodeURIComponent(filename),import.meta.url));
  assert.equal(bytes.subarray(4,8).toString(),'ftyp');
  assert.ok(bytes.length>1000);
 }
 for(const id of ['ron','tsumo','title-classic','title-blacklist'])assert.equal(bank.urls.get(id).searchParams.get('v'),'100');
 for(const file of ['../games/bodojan/index.html','../games/bodojan/plus/index.html','../games/bodojan/plus/play.html','../games/bodojan/dx/index.html','../games/bodojan/dx/play.html','../online/lobby.js'])assert.match(readFileSync(new URL(file,import.meta.url),'utf8'),/game-audio\.mjs\?v=119/);
 assert.match(readFileSync(new URL('../online/index.html',import.meta.url),'utf8'),/lobby\.js\?v=204-yudai-cv/);
});
