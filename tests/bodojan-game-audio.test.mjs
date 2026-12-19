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
 assert.match(html,/game-audio\.mjs\?v=49/);assert.match(html,/online-mode\.js\?v=49/);
 assert.match(adapter,/sfx-v2\.mjs\?v=2/);assert.doesNotMatch(html,/function beep\(|createOscillator\(/);
 for(const id of ['button','select','draw','discard','deal','sort','stick','reveal','start','reach','ron','tsumo','role','role-high','draw-round','clock','clock-end','score','rank','victory'])assert.ok((html+online+adapter).includes("'"+id+"'"),id);
});
