import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {GameAudio,VoiceBank,VOICE_IDS} from '../games/bodojan/game-audio.mjs';
function fixture(){
 let time=0,enabled=true,visible=true;
 const played=[],active=new Set();
 const context={state:'suspended',currentTime:2,createBufferSource(){return{connect(){},disconnect(){},start(...v){played.push(['segment',...v])}}}};
 const player={context,gain:{},active,unlock(){context.state='running';return Promise.resolve()},play(id,variant){played.push([id,variant])},buffer(){return{duration:1.04}},stop(){active.clear();played.push(['stop'])}};
 const engine=new GameAudio({player,enabled:()=>enabled,visible:()=>visible,now:()=>time});
 return{engine,player,played,advance:n=>time+=n,mute:()=>enabled=false,hide:()=>visible=false};
}
test('no autoplay, gesture unlock, mute and visibility stop, rapid selection throttled',async()=>{
 const f=fixture();f.engine.play('ron');assert.deepEqual(f.played,[]);
 f.engine.gesture();f.engine.play('select');f.engine.play('select');assert.deepEqual(f.played,[['select','standard']]);
 f.advance(60);f.engine.play('select');assert.equal(f.played.length,2);
 f.engine.play('discard');assert.deepEqual(f.played.at(-1),['discard','standard']);
 f.engine.play('ron-beam');assert.deepEqual(f.played.at(-1),['ron-beam','standard']);assert.equal(f.engine.category('ron-beam'),'scene');
 f.mute();f.engine.stop();f.engine.play('ron');assert.deepEqual(f.played.at(-1),['stop']);
 const g=fixture();g.engine.gesture();g.hide();g.engine.stop();g.engine.play('victory');assert.deepEqual(g.played,[['stop']]);
});
test('each visible deal step uses one matching slice of the approved nine-hit sample',()=>{
 const f=fixture();f.engine.gesture();
 for(let j=0;j<9;j++){f.advance(110);f.engine.play('deal',j)}
 assert.equal(f.played.length,9);
 for(let i=0;i<9;i++){const [kind,t,offset,dur]=f.played[i];assert.equal(kind,'segment');assert.equal(t,2);assert.ok(Math.abs(offset-i*.11)<1e-8);assert.ok(dur>0&&dur<=.11)}
 f.engine.play('deal',9);assert.equal(f.played.length,9);f.engine.stop();assert.equal(f.player.active.size,0);
});
test('pending unlock cannot replay stale or muted cues',async()=>{
 const f=fixture();let finish;
 f.player.unlock=()=>new Promise(resolve=>{finish=()=>{f.player.context.state='running';resolve()}});
 f.engine.gesture();f.engine.play('ron');f.engine.stop();finish();await f.engine.unlocking;assert.deepEqual(f.played,[['stop']]);
 const g=fixture();g.player.unlock=()=>new Promise(resolve=>{finish=()=>{g.player.context.state='running';resolve()}});
 g.engine.gesture();g.engine.play('draw');g.advance(300);finish();await g.engine.unlocking;assert.deepEqual(g.played,[]);
});
test('production loads the approved audio bridge, not the old oscillators, and all 21 cues are routed',()=>{
 const html=readFileSync(new URL('../games/bodojan/index.html',import.meta.url),'utf8');
 const online=readFileSync(new URL('../games/bodojan/online-mode.js',import.meta.url),'utf8');
 const adapter=readFileSync(new URL('../games/bodojan/game-audio.mjs',import.meta.url),'utf8');
 assert.match(html,/game-audio\.mjs\?v=\d+/);assert.match(html,/online-mode\.js\?v=\d+/);
 assert.match(adapter,/sfx-v2\.mjs\?v=\d+/);assert.doesNotMatch(html,/function beep\(|createOscillator\(/);
 for(const id of ['button','select','draw','discard','deal','sort','stick','reveal','start','reach','ron','ron-beam','tsumo','role','role-high','draw-round','clock','clock-end','score','rank','victory'])assert.ok((html+online+adapter).includes("'"+id+"'"),id);
});

test('a guest can activate audio while disconnected and retry a pending mobile unlock',async()=>{
 let time=0,connected=false,enabled=true,tries=0,updates=0;
 const played=[],context={state:'suspended',currentTime:0};
 const player={context,unlock(){tries++;if(tries===1)return new Promise(()=>{});context.state='running';return Promise.resolve()},play(id){played.push(id)},stop(){}};
 const engine=new GameAudio({player,enabled:()=>connected&&enabled,unlockEnabled:()=>enabled,now:()=>time,onStateChange:()=>updates++});
 engine.gesture();assert.equal(tries,1);assert.equal(engine.ready(),false);
 time+=30;engine.gesture();await engine.unlocking;assert.equal(tries,2);assert.equal(engine.ready(),true);assert.equal(updates,1);
 engine.play('start');assert.deepEqual(played,[]);
 connected=true;engine.play('start');assert.deepEqual(played,['start']);
 enabled=false;context.state='suspended';engine.gesture();assert.equal(tries,2);
});

test('audio mixer respects master, individual levels, and silent categories; previews do not require connection',()=>{
 let connected=false,enabled=true;const hits=[],gains=[];
 const context={state:'running',currentTime:0,createGain(){const node={gain:{value:1},connect(){},disconnect(){}};gains.push(node);return node},createBufferSource(){return{connect(){},disconnect(){},start(...args){hits.push(args)}}}};
 const player={context,gain:{},active:new Set(),volume:0,setVolume(v){this.volume=v},buffer(){return{duration:.8}},play(id){hits.push(id)},stop(){}};
 const engine=new GameAudio({player,enabled:()=>connected&&enabled,unlockEnabled:()=>enabled,now:()=>0});
 engine.setLevels({master:35,tiles:25,scene:0,timer:80});
 assert.equal(player.volume,.35);engine.play('discard');assert.equal(hits.length,0);
 engine.play('discard',null,true);assert.equal(gains.at(-1).gain.value,.25);
 connected=true;engine.play('ron');engine.play('ron-beam');assert.equal(hits.length,1);
 engine.play('clock');assert.equal(gains.at(-1).gain.value,.8);
 engine.setLevels({master:0});engine.play('discard',null,true);assert.equal(hits.length,2);
 enabled=false;engine.setLevels({master:55});engine.play('discard',null,true);assert.equal(hits.length,2);
});


test('all seven local voice files are small, valid MP3 files; bank caches decoding and tolerates missing files',async()=>{
 const requested=[],decoded=[];
 const bank=new VoiceBank(async url=>{requested.push(url.pathname);return {ok:!url.pathname.includes('title-classic'),arrayBuffer:async()=>new ArrayBuffer(12)}});
 const context={decodeAudioData:async a=>{decoded.push(a);return {duration:1}}};
 const ids=VOICE_IDS.filter(id=>id!=='first-place-high');
 const results=await Promise.all(ids.map(id=>bank.load(id,context)));
 assert.equal(requested.length,7);assert.equal(decoded.length,6);assert.equal(results[5],null);assert.ok(bank.failed.has('title-classic'));
 await bank.load('ron',context);assert.equal(decoded.length,6);
 for(const id of ids){
  const bytes=readFileSync(new URL('../games/bodojan/voices/'+id+'.mp3',import.meta.url));
  assert.ok(bytes.length>1000&&bytes.length<25000,id);assert.equal(bytes.subarray(0,3).toString(),'ID3');
 }
});

test('voice uses independent gain, ducks only the matching effect and interrupts stale calls',async()=>{
 let now=0,enabled=true,visible=true;
 const hits=[],gains=[],stopped=[],pending=new Map();
 const context={state:'running',currentTime:3,createGain(){const g={gain:{value:1},connect(){},disconnect(){}};gains.push(g);return g},createBufferSource(){return{connect(){},disconnect(){},start(){hits.push(this.buffer.id)},stop(){stopped.push(this.buffer.id);this.onended?.()}}}};
 const player={context,gain:{},active:new Set(),setVolume(){},buffer:id=>({id:'effect-'+id,duration:.9}),play(id){hits.push('effect-'+id)},stop(){}};
 const voices={load:id=>new Promise(resolve=>pending.set(id,()=>resolve({id,duration:1}))),failed:new Set()};
 const engine=new GameAudio({player,voices,enabled:()=>enabled,visible:()=>visible,now:()=>now});
 engine.setLevels({voice:65,scene:80});engine.play('reach',null,false,'reach');
 assert.deepEqual(hits,['effect-reach']);assert.ok(Math.abs(gains.at(-1).gain.value-.32)<1e-9);
 engine.play('ron',null,false,'ron');pending.get('reach')();await Promise.resolve();assert.ok(!hits.includes('reach'));
 pending.get('ron')();await Promise.resolve();assert.equal(hits.at(-1),'ron');assert.equal(gains.at(-1).gain.value,.65);
 engine.setLevels({voice:25});assert.equal(gains.at(-1).gain.value,.25);
 engine.playVoice('tsumo');assert.deepEqual(stopped,['ron']);now+=600;pending.get('tsumo')();await Promise.resolve();assert.ok(!hits.includes('tsumo'));
 engine.playVoice('start');visible=false;engine.stop();pending.get('start')();await Promise.resolve();assert.ok(!hits.includes('start'));
 visible=true;engine.setLevels({voice:0});assert.equal(engine.playVoice('start'),false);engine.play('reach',null,false,'reach');assert.equal(gains.at(-1).gain.value,.8);
 engine.setLevels({voice:100});enabled=false;assert.equal(engine.playVoice('ron'),false);
});

test('game connects declaration voices, edition title, local first place, and the dedicated volume setting',()=>{
 const html=readFileSync(new URL('../games/bodojan/index.html',import.meta.url),'utf8');
 assert.match(html,/function playSE\(id,step=null,voice=\['start','reach','ron','tsumo'\]\.includes\(id\)\?id:null,eventCV=null\)/);
 assert.match(html,/playVoice\(classicEdition\?'title-classic':'title-blacklist',false,cv\)/);
 assert.match(html,/x\.p===S\.players\[0\]&&x\.rank===1\).*?'first-place-high':'first-place'\):null/);
 assert.match(html,/\['voice','ボイス','voice'\]/);
 assert.match(html,/id==='voice'\)window\.BodojanSE\?\.playVoice\('start',true\)/);
});

test('start cue survives slow trusted unlock and decoding, but not mute or a new round',async()=>{
 let now=0,enabled=true,resolveUnlock,resolveVoice;
 const hits=[],ctx={state:'suspended',currentTime:0,createGain(){return {gain:{value:1},connect(){},disconnect(){}}},createBufferSource(){return {connect(){},disconnect(){},start(){hits.push(this.buffer.id)},stop(){}}}};
 const player={context:ctx,gain:{},active:new Set(),unlock:()=>new Promise(r=>{resolveUnlock=()=>{ctx.state='running';r()}}),buffer:id=>({id:'SE '+id,duration:1}),play:id=>hits.push('SE '+id),stop(){}};
 const voices={failed:new Set(),warm(){},load:()=>new Promise(r=>{resolveVoice=()=>r({id:'CV start',duration:1})})};
 const engine=new GameAudio({player,voices,enabled:()=>enabled,now:()=>now});
 engine.gesture();now=700;engine.play('start',null,false,'start');now=1100;resolveUnlock();await engine.unlocking;await Promise.resolve();
 assert.deepEqual(hits,['SE start']);
 now=1700;resolveVoice();await Promise.resolve();assert.deepEqual(hits,['SE start','CV start']);
 engine.play('start',null,false,'start');engine.stop();resolveVoice();await Promise.resolve();assert.equal(hits.filter(x=>x==='CV start').length,1);
 enabled=false;engine.play('start',null,false,'start');assert.equal(hits.filter(x=>x==='SE start').length,2)
});
test('Plus starts a hosted match from the original trusted CPU button and shares both audio players',()=>{
 const home=readFileSync(new URL('../games/bodojan/plus/index.html',import.meta.url),'utf8');
 const play=readFileSync(new URL('../games/bodojan/plus/play.html',import.meta.url),'utf8');
 const adapter=readFileSync(new URL('../games/bodojan/game-audio.mjs',import.meta.url),'utf8');
 const music=readFileSync(new URL('../games/bodojan/bgm.mjs',import.meta.url),'utf8');
 assert.match(home,/PlusAudio\.gesture\(\);window\.BodojanSE\?\.prepareStart/);
 assert.match(home,/frame\.src='play\.html\?v=\d+&cpu=1&hosted=1'/);
 assert.match(play,/window\.BodojanSE=host\.BodojanSE;window\.BodojanBGM=host\.BodojanBGM/);
 assert.match(adapter,/const game=hosted\|\|new GameAudio/);
 assert.match(music,/const music=hosted\|\|new Music/);
 assert.match(play,/plusFlash\('対局開始'\)/)
});

test('online Ready keeps the same unlocked audio host when the match opens',()=>{
 const lobby=readFileSync(new URL('../online/lobby.js',import.meta.url),'utf8');
 const base=readFileSync(new URL('../games/bodojan/index.html',import.meta.url),'utf8');
 assert.match(lobby,/if\(me\)\{if\(isBodojan\(room.gameId\)\)unlockBoardAudio\(\);send\(\{type:'ready'/);
 assert.match(lobby,/boardWaiting=!viewing&&isBodojan\(room.gameId\)&&!audioReady\(\)&&!boardAudioFailed/);
 assert.match(lobby,/frame\.src=url\+'&hosted=1'/);
 assert.match(lobby,/boardFrame\.contentWindow!==child/);
 assert.match(base,/window\.BodojanSE=host\.BodojanSE;window\.BodojanBGM=host\.BodojanBGM/)
});

test('Plus recordings are registered only for their actual CV, kan/chi are preview-only',async()=>{
 for(const cv of ['ichika','yudai','kiho','momo']){
  const seen=[];
  const bank=new VoiceBank(async url=>{seen.push(url.pathname);return {ok:true,arrayBuffer:async()=>new ArrayBuffer(12)}},cv,true);
  const has=['ichika','yudai','kiho','momo'].includes(cv);
  for(const id of ['pon','title-plus'])assert.equal(bank.urls.has(id),has);
  for(const id of ['kan','chi'])assert.equal(bank.urls.has(id),has);
  const audio=new GameAudio({voices:bank});
  for(const id of ['kan','chi'])assert.equal(audio.playVoice(id,false),false);
  await Promise.all(['pon','title-plus'].map(id=>bank.prefetch(id)));
  assert.equal(seen.length,has?2:0);
  bank.warm({decodeAudioData:async()=>({duration:1})});await new Promise(r=>setTimeout(r,0));assert.ok(seen.every(x=>!/(?:kan2?|chi)\.m4a$/.test(x)));
  const base=new VoiceBank(async()=>({ok:true,arrayBuffer:async()=>new ArrayBuffer(12)}),cv,false);
  assert.equal(base.urls.has('pon'),false);assert.equal(base.urls.has('title-plus'),false);
  if(has)for(const id of ['pon','title-plus','kan','chi']){
   const data=readFileSync(new URL('../games/bodojan/voices/plus/'+cv+'/'+id+'.m4a',import.meta.url));
   assert.equal(data.subarray(4,8).toString(),'ftyp');assert.ok(data.length>1000);
  }
 }
});
test('Plus raises the actor-specific Pon voice and preserves the same online presentation path',()=>{
 const home=readFileSync(new URL('../games/bodojan/plus/index.html',import.meta.url),'utf8');
 const play=readFileSync(new URL('../games/bodojan/plus/play.html',import.meta.url),'utf8');
 const online=readFileSync(new URL('../games/bodojan/plus/online.js',import.meta.url),'utf8');
 const adapter=readFileSync(new URL('../games/bodojan/plus/audio.js',import.meta.url),'utf8');
 assert.match(play,/audio\?\.play\('reveal',null,'pon',i\?\?0\)/);
 assert.match(play,/function presentPon\(i\).*?plusFlash\('ポン！',i\)/);
 assert.match(online,/plusFlash\('ポン！',S.turn,!wasResync\)/);
 assert.match(adapter,/window\.plusOnlineVoices\?\.\[i\]/);
 assert.match(home,/PlusAudio\.titleVoice\(complete\)/);

});

test('Kiho revised recordings replace the shared assets and have new cache keys in both editions',()=>{
 for(const lazy of [true,false]){
  const bank=new VoiceBank(async()=>({ok:true,arrayBuffer:async()=>new ArrayBuffer(12)}),'kiho',lazy);
  for(const [id,filename] of [['ron','ロンきほ.m4a'],['tsumo','ツモきほ.m4a'],['first-place','みんなに自慢しちゃおうきほ.m4a']]){
   const url=bank.urls.get(id);assert.equal(url.searchParams.get('v'),'100');
   assert.ok(decodeURIComponent(url.pathname).endsWith(filename));
   const data=readFileSync(new URL('../../'+encodeURIComponent(filename),new URL('../games/bodojan/game-audio.mjs',import.meta.url)));
   assert.equal(data.subarray(4,8).toString(),'ftyp');
  }
 }
});

test('voice completion callback distinguishes finished and interrupted playback',async()=>{
 const sources=[],done=[];
 const context={state:'running',currentTime:0,createGain(){return{gain:{value:1},connect(){},disconnect(){}}},createBufferSource(){const source={connect(){},disconnect(){},start(){},stop(){this.onended?.()}};sources.push(source);return source}};
 const engine=new GameAudio({player:{context,gain:{}},voices:{failed:new Set(),load:async()=>({duration:1})}});
 assert.equal(engine.playVoice('kan',true,null,ok=>done.push(ok)),true);await Promise.resolve();
 assert.deepEqual(done,[]);sources[0].onended();assert.deepEqual(done,[true]);
 assert.equal(engine.playVoice('title-plus',true,null,ok=>done.push(ok)),true);await Promise.resolve();
 engine.stopVoice();assert.deepEqual(done,[true,false]);
 assert.equal(engine.playVoice('chi',false,null,ok=>done.push(ok)),false);assert.deepEqual(done,[true,false]);
});

test('every published CV file including each title and Plus preview uses the new asset revision',()=>{
 for(const cv of ['ichika','kiho','yudai','momo']){
  const bank=new VoiceBank(async()=>({ok:true,arrayBuffer:async()=>new ArrayBuffer(12)}),cv,true);
  assert.equal(bank.urls.size,cv==='momo'?14:13);
  for(const [id,url] of bank.urls){
   assert.equal(url.searchParams.get('v'),['dora-discard','title-dx'].includes(id)?'1':cv==='yudai'&&id==='reach'?'108':cv==='ichika'&&id==='chi'?'117':cv==='momo'&&['pon','kan','kan2','chi','title-plus'].includes(id)?'105':'100',cv+':'+id);
   assert.ok(readFileSync(url).length>1000,cv+':'+id);
  }
 }
});

test('partial Juri CV loads exactly the supplied clips, with Kan and Chi preview-only',async()=>{
 const bank=new VoiceBank(async()=>({ok:true,arrayBuffer:async()=>new ArrayBuffer(12)}),'juri',true,true);
 assert.deepEqual([...bank.urls.keys()],['title-classic','pon','kan','chi']);
 for(const id of bank.urls.keys()){
  const url=bank.urls.get(id);assert(url.pathname.endsWith('/voices/'+(id==='title-classic'?'':'plus/')+'juri/'+id+'.m4a'));
  assert.equal(readFileSync(url).subarray(4,8).toString(),'ftyp');
 }
 assert.equal(await bank.prefetch('reach'),null);
 const f=fixture();f.engine.voices=bank;f.engine.gesture();
 assert.equal(f.engine.playVoice('kan',false),false);assert.equal(f.engine.playVoice('chi',false),false);assert.equal(f.engine.playVoice('reach',true),false);
 assert.equal(f.engine.playVoice('pon',false),true);
 assert.equal(f.engine.playVoice('title-classic',false),true);assert.equal(f.engine.playVoice('title-blacklist',false),false);
});

test('Plus 勝負 plays only its introduction SE; title is limited to the home screen and explicit preview',()=>{
 const home=readFileSync(new URL('../games/bodojan/plus/index.html',import.meta.url),'utf8');
 const play=readFileSync(new URL('../games/bodojan/plus/play.html',import.meta.url),'utf8');
 const intro=play.slice(play.indexOf('function playIntroSE(){'),play.indexOf('function showPlusIntro(){'));
 assert.match(intro,/audio\.play\('start'\)/);
 assert.doesNotMatch(intro,/title-plus|plusTitlePlayed/);
 assert.match(home,/stopVoice\(\);\s*PlusAudio\.gesture\(\);window\.BodojanSE\?\.prepareStart/);
 assert.match(home,/PlusAudio\.titleVoice\(complete\)/);
 assert.match(play,/S\.phase='ready';render\(\);plusFlash\('対局開始'\)/);
});

test('title allowed at request and decode only on title screen; explicit previews and start voice remain valid',async()=>{
 let onTitle=true,resolve;
 const heard=[],finished=[];
 const ctx={state:'running',currentTime:0,createGain(){return {gain:{value:1},connect(){},disconnect(){}}},createBufferSource(){return {connect(){},disconnect(){},start(){heard.push(this.buffer.id);this.onended?.()},stop(){}}}};
 const player={context:ctx,gain:{},stop(){}};
 const voice={load:id=>new Promise(r=>{resolve=()=>r({id})})};
 const game=new GameAudio({player,voices:voice,now:()=>0,titleAllowed:()=>onTitle});
 assert.equal(game.playVoice('title-plus',false,null,v=>finished.push(v)),true);
 onTitle=false;resolve();await Promise.resolve();
 assert.deepEqual(heard,[]);assert.deepEqual(finished,[false]);
 assert.equal(game.playVoice('title-plus'),false);
 assert.equal(game.playVoice('title-classic'),false);
 assert.equal(game.playVoice('title-blacklist'),false);
 assert.equal(game.playVoice('title-plus',true),true);resolve();await Promise.resolve();
 assert.equal(game.playVoice('start'),true);resolve();await Promise.resolve();
 onTitle=true;assert.equal(game.playVoice('title-plus'),true);resolve();await Promise.resolve();
 assert.deepEqual(heard,['title-plus','start','title-plus']);
});

test('Momo extra recordings are shared across editions, and the two Kan takes are randomized only in preview',async()=>{
 const ctx={state:'running',currentTime:0,createGain(){return {gain:{value:1},connect(){},disconnect(){}}},createBufferSource(){return {connect(){},disconnect(){},start(){heard.push(this.buffer.id)},stop(){this.onended?.()}}}};
 const heard=[],momo=new VoiceBank(async()=>({ok:true,arrayBuffer:async()=>new ArrayBuffer(12)}),'momo',false,true);
 for(const id of ['pon','chi','kan','kan2','title-plus']){
  assert(momo.urls.has(id));const file=readFileSync(momo.urls.get(id));assert.equal(file.subarray(4,8).toString(),'ftyp');
 }
 assert.equal(momo.assetId('kan',()=>0.1),'kan');assert.equal(momo.assetId('kan',()=>0.9),'kan2');assert.equal(momo.assetId('pon',()=>0.9),'pon');
 momo.failed.add('kan2');assert.equal(momo.assetId('kan',()=>0.9),'kan');momo.failed.clear();
 const pick=momo.assetId.bind(momo);let rng=0.1;momo.assetId=id=>pick(id,()=>rng);momo.load=async id=>({id,duration:1});
 const engine=new GameAudio({player:{context:ctx,gain:{}},voices:momo});
 assert.equal(engine.playVoice('kan',false),false);assert.equal(engine.playVoice('chi',false),false);assert.equal(engine.playVoice('kan2',false),false);
 assert(engine.playVoice('kan',true));await Promise.resolve();rng=0.9;assert(engine.playVoice('kan',true));await Promise.resolve();
 assert.deepEqual(heard,['kan','kan2']);
 assert(engine.playVoice('title-plus',false));await Promise.resolve();assert(engine.playVoice('pon',false));await Promise.resolve();
 assert.deepEqual(heard.slice(-2),['title-plus','pon']);
 const base=readFileSync(new URL('../games/bodojan/index.html',import.meta.url),'utf8');
 const plus=readFileSync(new URL('../games/bodojan/plus/audio.js',import.meta.url),'utf8');
 assert.match(base,/function cvPreviewLines\(\)\{const bank=window\.BodojanSE/);
 assert.match(plus,/\['ichika','yudai','kiho','momo','juri'\]\.includes\(prefs.cv\)/);
 assert.match(plus,/function titleVoice\(onComplete=null\).*\['ichika','yudai','kiho','momo'\]/);
});

test('a temporary voice network failure retries on the next eligible playback without flooding or repeating fetch/decode',async()=>{
 let attempts=0,decodes=0;
 const bank=new VoiceBank(async()=>{attempts++;if(attempts===1)throw new TypeError('offline');return {ok:true,arrayBuffer:async()=>new ArrayBuffer(12)}},'ichika',true);
 const context={decodeAudioData:async()=>{decodes++;return {duration:1}}};
 assert.equal(await bank.load('start',context),null);
 assert.equal(await bank.load('start',context),null);
 assert.equal(attempts,1);assert.equal(bank.canAttempt('start'),false);
 bank.retryAt.set('start',0);assert.equal(bank.canAttempt('start'),true);
 const a=bank.load('start',context),b=bank.load('start',context);
 assert.equal(a,b);assert.deepEqual(await a,{duration:1});assert.equal(await b,await a);
 assert.equal(attempts,2);assert.equal(decodes,1);assert.equal(bank.failed.has('start'),false);
});

test('missing voices stay cached, explicit preview can retry them, and Kan skips a briefly unavailable take',async()=>{
 let missing=true,attempts=0;
 const bank=new VoiceBank(async url=>{attempts++;return missing?{ok:false,status:404}:{ok:true,arrayBuffer:async()=>new ArrayBuffer(8)}},'momo',true,true);
 const context={decodeAudioData:async()=>({duration:1})};
 assert.equal(await bank.load('kan2',context),null);assert.equal(bank.canAttempt('kan2'),false);
 assert.equal(bank.assetId('kan',()=>.9),'kan');assert.equal(await bank.load('kan2',context),null);assert.equal(attempts,1);
 missing=false;bank.resetFailure('kan2');assert.deepEqual(await bank.load('kan2',context),{duration:1});assert.equal(bank.assetId('kan',()=>.9),'kan2');
 bank.recordFailure('kan2',true);assert.equal(bank.assetId('kan',()=>.9),'kan');bank.retryAt.set('kan2',0);assert.equal(bank.assetId('kan',()=>.9),'kan2');
});

test('invalid audio decoding remains a cached failure but interrupted decoding may retry',async()=>{
 let decodes=0;
 const bank=new VoiceBank(async()=>({ok:true,arrayBuffer:async()=>new ArrayBuffer(12)}),'ichika',true);
 const context={decodeAudioData:async()=>{decodes++;const err=new Error('bad encoding');err.name='EncodingError';throw err}};
 assert.equal(await bank.load('ron',context),null);assert.equal(await bank.load('ron',context),null);assert.equal(decodes,1);assert.equal(bank.canAttempt('ron'),false);
 bank.resetFailure('ron');
 const interrupted={decodeAudioData:async()=>{const err=new Error('interrupted');err.name='AbortError';throw err}};
 assert.equal(await bank.load('ron',interrupted),null);assert.equal(bank.canAttempt('ron'),false);
 bank.retryAt.set('ron',0);assert.deepEqual(await bank.load('ron',{decodeAudioData:async()=>({duration:1})}),{duration:1});
});

test('dora discard voice is optional, actual dora only, own actor CV, riichi takes precedence',()=>{
 const base=readFileSync(new URL('../games/bodojan/index.html',import.meta.url),'utf8');
 const plus=readFileSync(new URL('../games/bodojan/plus/play.html',import.meta.url),'utf8');
 for(const [source,name,cutEnd,dora] of [[base,'playDiscardCue','\nfunction discard(',9],[plus,'playPlusDiscardCue','\nfunction applyDiscard(',0]]){
  const chunk=source.slice(source.indexOf('function '+name+'('),source.indexOf(cutEnd,source.indexOf('function '+name+'(')));
  let available=true;const calls=[],c={S:{dora},DORA_TILES:[9],validTile:t=>Number.isInteger(t)&&t>=0&&t<28,sameTile:(a,b)=>(a>=25?4+(a-25)*7:a)===(b>=25?4+(b-25)*7:b),isRed:t=>t>=25&&t<28,eventPlayerCV:i=>'cv'+i,playSE:(...x)=>calls.push(x),audio:{playerCV:i=>'cv'+i,play:(...x)=>calls.push(x)},window:{BodojanSE:{getCVBank:cv=>({urls:new Set(available&&cv==='cv2'?['dora-discard']:[])})}}};
  // Evaluate the actual UI helper, independently from the game state machine.
  const invoke=new Function(...Object.keys(c),chunk+';return '+name)(...Object.values(c));
  invoke(dora,2);invoke(dora,1);invoke(dora+1,2);invoke(dora,2,true);available=false;invoke(dora,2);
  assert.deepEqual(calls.map(x=>x[2]),['dora-discard',null,null,null,null]);
 }
});

test('mobile interruption recovers current cues without replaying a stale cue or autoplaying before the first tap',async()=>{
 const f=fixture();let resumed=0;
 f.player.unlock=()=>{resumed++;f.player.context.state='running';return Promise.resolve()};
 f.engine.play('start');assert.equal(resumed,0);
 f.engine.gesture();await f.engine.unlocking;assert.equal(resumed,1);
 f.advance(2000);f.player.context.state='interrupted';
 f.engine.play('discard');assert.equal(resumed,2);assert.deepEqual(f.played,[['discard','standard']]);
 f.advance(2000);f.player.context.state='suspended';f.engine.recover();assert.equal(resumed,3);
 f.mute();f.player.context.state='interrupted';f.advance(2000);f.engine.recover();assert.equal(resumed,3)
});
test('a second trusted mobile gesture flushes a fresh cue even if the first resume promise never settles',async()=>{
 const f=fixture(),ctx=f.player.context;let attempts=0;
 f.player.unlock=()=>{attempts++;if(attempts===1)return new Promise(()=>{});ctx.state='running';return Promise.resolve()};
 f.engine.gesture();f.engine.play('draw');f.advance(100);
 f.engine.gesture();await f.engine.unlocking;await Promise.resolve();
 assert.deepEqual(f.played,[['draw','standard']]);assert.equal(attempts,2);
 f.advance(2000);ctx.state='interrupted';
 f.player.unlock=()=>new Promise(()=>{});f.engine.play('discard');f.advance(300);
 f.player.unlock=()=>{ctx.state='running';return Promise.resolve()};f.engine.gesture();await f.engine.unlocking;
 assert.deepEqual(f.played,[['draw','standard']])
});
test('callback-only WebKit audio decoding caches the actual voice',async()=>{
 const bank=new VoiceBank(async()=>({ok:true,arrayBuffer:async()=>new ArrayBuffer(8)}),'ichika',true);
 const ctx={decodeAudioData(bytes,done){queueMicrotask(()=>done({duration:1}));}};
 assert.deepEqual(await bank.load('start',ctx),{duration:1});
 assert.equal(bank.failed.has('start'),false)
});


test('live DX Chi and logical Kan opt in explicitly; ordinary series remain preview-only and Kan2 stays an internal variant',async()=>{
 const ctx={state:'running',currentTime:0,createGain(){return {gain:{value:1},connect(){},disconnect(){}}},createBufferSource(){return {connect(){},disconnect(){},start(){heard.push(this.buffer.id)},stop(){this.onended?.()}}}};
 const heard=[],bank=new VoiceBank(async()=>({ok:true,arrayBuffer:async()=>new ArrayBuffer(12)}),'momo',true,true);
 bank.load=async id=>({id,duration:1});let take=0.1;const pick=bank.assetId.bind(bank);bank.assetId=id=>pick(id,()=>take);
 const engine=new GameAudio({player:{context:ctx,gain:{}},voices:bank});
 assert.equal(engine.playVoice('chi'),false);assert.equal(engine.playVoice('kan'),false);
 assert.equal(engine.playVoice('kan2',false,null,null,{dxCall:true}),false);
 assert(engine.playVoice('chi',false,null,null,{dxCall:true}));await Promise.resolve();
 assert(engine.playVoice('kan',false,null,null,{dxCall:true}));await Promise.resolve();
 take=0.9;assert(engine.playVoice('kan',false,null,null,{dxCall:true}));await Promise.resolve();
 assert.deepEqual(heard,['chi','kan','kan2']);
});

test('queued audio cancellation from an unavailable view cannot interrupt match teardown',()=>{
 const f=fixture();let cancelled=false,stopped=false;
 f.engine.queued=[{cancel(){throw Error('detached view')}},{cancel(){cancelled=true}}];
 f.engine.voiceSource={stop(){stopped=true}};
 assert.doesNotThrow(()=>f.engine.stop());assert(cancelled);assert(stopped);
 assert.equal(f.engine.queued.length,0);assert.deepEqual(f.played,[['stop']]);
});
