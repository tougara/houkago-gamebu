import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {GameAudio} from '../games/bodojan/game-audio.mjs';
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
test('production loads the approved audio bridge, not the old oscillators, and all 20 cues are routed',()=>{
 const html=readFileSync(new URL('../games/bodojan/index.html',import.meta.url),'utf8');
 const online=readFileSync(new URL('../games/bodojan/online-mode.js',import.meta.url),'utf8');
 const adapter=readFileSync(new URL('../games/bodojan/game-audio.mjs',import.meta.url),'utf8');
 assert.match(html,/game-audio\.mjs\?v=51/);assert.match(html,/online-mode\.js\?v=51/);
 assert.match(adapter,/sfx-v2\.mjs\?v=2/);assert.doesNotMatch(html,/function beep\(|createOscillator\(/);
 for(const id of ['button','select','draw','discard','deal','sort','stick','reveal','start','reach','ron','tsumo','role','role-high','draw-round','clock','clock-end','score','rank','victory'])assert.ok((html+online+adapter).includes("'"+id+"'"),id);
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
 connected=true;engine.play('ron');assert.equal(hits.length,1);
 engine.play('clock');assert.equal(gains.at(-1).gain.value,.8);
 engine.setLevels({master:0});engine.play('discard',null,true);assert.equal(hits.length,2);
 enabled=false;engine.setLevels({master:55});engine.play('discard',null,true);assert.equal(hits.length,2);
});
