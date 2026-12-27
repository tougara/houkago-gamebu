import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const dir=new URL('../games/bodojan/',import.meta.url);
const source=readFileSync(new URL('result-flow.js',dir),'utf8');
const base=readFileSync(new URL('index.html',dir),'utf8'),plus=readFileSync(new URL('plus/play.html',dir),'utf8');
const context={};vm.createContext(context);vm.runInContext(source,context);
const R=context.BodojanResults,plain=x=>JSON.parse(JSON.stringify(x));
const players=[{name:'A',score:21000},{name:'B',score:29000},{name:'C',score:29000},{name:'D',score:21000}];
const format=x=>Math.round(x).toLocaleString('en-US'),escape=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;');
test('three editions share the score stage, final ranks and role cut-in',()=>{
 for(const html of [base,plus]){assert.match(html,/result-flow\.js\?v=1/);for(const method of ['scoreStage','finalMarkup','finalAudio','roleMarkup'])assert.ok(html.includes('BodojanResults.'+method))}
 assert.deepEqual(plain(R.placements(players)).map(x=>[x.p.name,x.rank]),[['B',1],['C',1],['A',3],['D',3]]);
 assert.deepEqual(players.map(p=>p.name),['A','B','C','D']);
 const result=R.finalMarkup({players,avatar:()=>'',format,escape,initial:25000,reason:'終局',actions:()=>''});
 assert.match(result,/同率1位/);assert.match(result,/\+4,000/);assert.match(result,/-4,000/);
});
test('shared rank animation counts from opening score, preserves ties, and unlocks only afterward',()=>{
 const c={};vm.createContext(c);vm.runInContext(source,c);
 const cards=players.map((p,i)=>{const nodes={'.delta':{textContent:'',classList:{add(){}}},'small':{textContent:''},'.scoretext strong':{textContent:''},'.rank':{textContent:''}};return {dataset:{player:String(i)},querySelector:k=>nodes[k],getBoundingClientRect:()=>({left:0,top:0})}});
 const grid={children:[...cards],isConnected:true,append(e){this.children=this.children.filter(x=>x!==e);this.children.push(e)}},button={dataset:{},disabled:true},stage={},timers=[],cues=[];
 c.document={getElementById:id=>({'scoregrid':grid,'scorenext':button,'scorestage':stage})[id]};c.matchMedia=()=>({matches:true});c.performance={now:()=>0};c.requestAnimationFrame=f=>f(1000);
 c.BodojanResults.scoreStage({players,before:[25000,25000,25000,25000],settlementBefore:[24000,25000,25000,25000],after:players.map(p=>p.score),flow:'score',avatar:()=>'',format,escape,open:()=>{},later:(f,ms)=>timers.push([f,ms]),valid:()=>true,onScore:()=>cues.push('score'),onRank:()=>cues.push('rank'),onNext:()=>{},onReady:()=>cues.push('ready'),nextLabel:'次の局へ'});
 assert.equal(button.disabled,true);timers.shift()[0]();assert.match(stage.textContent,/リーチ供託/);
 assert.equal(button.disabled,true);timers.shift()[0]();assert.deepEqual(grid.children.map(e=>Number(e.dataset.player)),[1,2,0,3]);
 assert.deepEqual(grid.children.map(e=>e.querySelector('.rank').textContent),['1位','1位','3位','3位']);assert.equal(button.disabled,true);
 timers.shift()[0]();assert.equal(button.disabled,false);assert.equal(stage.textContent,'順位確定');assert.deepEqual(cues,['score','rank','ready']);
 assert.deepEqual(cards.map(e=>e.querySelector('.scoretext strong').textContent),['21,000','29,000','29,000','21,000'])
});
test('role cut-in supports Plus multiple-winner sequence and escapes its names',()=>{
 const s=R.roleMarkup({role:2,name:'F&M',player:'<A>',word:'ダブロン！',cast:[{id:0,src:'art.webp',name:'A&B',color:'#fff'}],accent:'#123',accent2:'#456',motif:'prism',tier:'high',index:1,count:2,elapsed:300,escape});
 assert.match(s,/2 \/ 2/);assert.match(s,/F&amp;M/);assert.match(s,/&lt;A>/);assert.match(s,/--elapsed:300ms/);assert.equal(R.roleCutinMs,2400)
});

test('head-only animal art in cut-ins is aligned with the bottom of each image area',()=>{
 const css=readFileSync(new URL('../games/bodojan/cutin-layout.css',import.meta.url),'utf8');
 assert.match(css,/img:is\(\[data-character-alt="15"\],\[data-character-alt="16"\],\[data-character-alt="17"\],\[data-character-alt="18"\]\)\{\s*object-fit:contain;\s*object-position:center bottom/);
 assert.match(css,/padding-bottom:clamp\(8px,2.5vmin,16px\)/);
 assert.doesNotMatch(plus,/\.cutin-character img:is\([^}]+object-position:center\}/);
 for(const html of [base,plus])assert.match(html,/cutin-layout\.css\?v=4/);
});
