import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
const context=vm.createContext({});
vm.runInContext(fs.readFileSync(new URL('../games/bodojan/result-detail.js',import.meta.url),'utf8'),context);
const make=props=>context.BodojanResultDetail.panel({avatar:'',name:'<CPU>',character:'A',groups:[[0,0,0],[0,1,2],[3,3]],openGroups:1,winningTile:0,dora:3,drawLabel:'ロン',rows:[['基本の和了',1000],['ドラ×2',600]],amount:1600,pot:2000,format:n=>n.toLocaleString('en-US'),tile:t=>'<i data-id="'+t+'"></i>',...props});
test('shared result displays all scores, tiles, and deposit-inclusive gain without markup injection',()=>{
 const html=make();
 assert.match(html,/&lt;CPU&gt;/);
 assert.match(html,/基本の和了/);assert.match(html,/ドラ×2/);assert.match(html,/獲得点（供託込み）/);assert.match(html,/3,600/);
 assert.equal((html.match(/class="rd-tile/g)||[]).length,9); // hand container + eight tiles
 assert.equal((html.match(/rd-winning/g)||[]).length,1);
 assert.doesNotMatch(html.split('class="rd-group rd-open"')[1].split('class="rd-group"')[0],/rd-winning/);
 assert.match(html,/rd-dora/);
});
test('missing winning tile and no deposit do not fabricate extra information',()=>{
 const html=make({winningTile:null,dora:null,pot:0});
 assert.doesNotMatch(html,/rd-winning|rd-key|rd-dora|供託/);
 assert.match(html,/1,600/);
});
test('optional katakana readings are shown only for provided labels',()=>{
 const html=make({rows:[['対々和',1000,'トイトイホー'],['ドラ×2',600]]});
 assert.match(html,/対々和 <small class="rd-reading">トイトイホー<\/small>/);
 assert.doesNotMatch(html,/ドラ×2 <small/);
});

test('ura-dora indicator is optional and tile ID zero is valid',()=>{
 const html=make({uraDora:0});
 assert.match(html,/rd-dora-pair/);assert.match(html,/ドラ牌<\/span><i data-id="3"/);assert.match(html,/裏ドラ牌<\/span><i data-id="0"/);
 assert.doesNotMatch(make({uraDora:null}),/裏ドラ牌|rd-dora-pair/);
});

test('single-winner art grows responsively without reducing the hand or score type sizes',()=>{
 const css=fs.readFileSync(new URL('../games/bodojan/result-detail.css',import.meta.url),'utf8');
 assert.match(css,/--rd-hero-size:clamp\(78px,min\(31vmin,18vh\),170px\)/);
 assert.match(css,/grid-template-columns:var\(--rd-hero-size\) minmax\(0,1fr\)/);
 assert.match(css,/height:clamp\(96px,42vh,255px\)/);
 assert.match(css,/max-height:300px\)\{\s*\.result-details:not\(\.rd-multi\) \.rd-card:has\(\.rd-breakdown dl>div:nth-child\(7\)\)/);
 assert.match(css,/\.rd-person \.heroavatar img\{display:block;[^}]*object-fit:contain/);
});


test('other fulfilled roles are visibly reference-only; no additional score rows or amount changes',()=>{
 const short=make({secondaryRoles:['役A','役B','役A']});
 assert.match(short,/参考役（加点なし）/);
 assert.match(short,/役A・役B/);
 assert.doesNotMatch(short,/<dt>役A|<dt>役B/);
 assert.match(short,/3,600/);
 const long=make({secondaryRoles:['役A','役B','<役C>','役D']});
 assert.match(long,/<details class="rd-secondary rd-secondary-more"/);
 assert.match(long,/参考役 4件（加点なし）/);
 assert.match(long,/<li>&lt;役C&gt;<\/li>/);
 assert.doesNotMatch(long,/<dt>役A/);
 assert.match(long,/3,600/);
 assert.doesNotMatch(make(),/rd-secondary|参考役/); // Plus remains unchanged unless explicitly supplied
});

// The presenter owns timers; a fake clock lets us test ordering and cancellation
// without depending on rendering speed or audio device availability.
function revealFixture(counts=[3,2],{reduced=false,pot=false}={}){
 const timers=new Map(),calls=[],events=new Map();let serial=0,valid=true,stops=0;
 const clock={setTimeout(fn,delay){const id=++serial;timers.set(id,{fn,delay});return id},clearTimeout(id){timers.delete(id)},matchMedia:()=>({matches:reduced}),document:{hidden:false,addEventListener(name,fn){events.set(name,fn)},removeEventListener(name,fn){if(events.get(name)===fn)events.delete(name)}},addEventListener(name,fn){events.set(name,fn)},removeEventListener(name,fn){if(events.get(name)===fn)events.delete(name)}};
 const c=vm.createContext(clock);vm.runInContext(fs.readFileSync(new URL('../games/bodojan/result-detail.js',import.meta.url),'utf8'),c);
 const node=()=>{const cls=new Set();return {classList:{add(v){cls.add(v)},remove(...v){v.forEach(x=>cls.delete(x))},contains:v=>cls.has(v)}}};
 const cards=counts.map((n,i)=>{const rows=Array.from({length:n},node),total=node(),refs=i===1?[node()]:[],subtotals=pot&&i===0?[node()]:[];return {rows,total,refs,subtotals,querySelectorAll(selector){return selector==='.rd-breakdown dl>div'?rows:selector==='.rd-secondary'?refs:selector==='.rd-subtotal'?subtotals:selector==='.rd-amount'?[total]:[]}}});
 const nodes=cards.flatMap(card=>[...card.rows,...card.refs,...card.subtotals,card.total]),container={querySelectorAll:s=>s==='.rd-card'?cards:nodes};
 const detail=c.BodojanResultDetail,run=(key='round',animate=true)=>detail.reveal(container,{key,animate,valid:()=>valid,play:id=>calls.push(id),stop:()=>stops++});
 const step=()=>{const next=timers.entries().next().value;if(!next)return null;const [id,{fn,delay}]=next;timers.delete(id);fn();return delay};
 const hidden=n=>n.classList.contains('rd-pending');
 return {detail,container,cards,nodes,run,step,hidden,calls,timers,events,invalid:()=>{valid=false},stopCount:()=>stops};
}
test('score rows reveal one wave at a time, deposit before final amount, with one existing SE per wave',()=>{
 const f=revealFixture([3,2],{pot:true});const [a,b]=f.cards;
 assert.equal(f.run(),true);assert.ok(f.nodes.every(f.hidden));
 assert.equal(f.step(),250);assert.deepEqual(f.calls,['role']);assert.equal(f.hidden(a.rows[0]),false);assert.equal(f.hidden(b.rows[0]),false);assert.equal(f.hidden(a.rows[1]),true);
 assert.equal(f.step(),650);assert.equal(f.hidden(a.rows[1]),false);assert.equal(f.hidden(b.rows[1]),false);
 assert.equal(f.step(),650);assert.equal(f.hidden(a.rows[2]),false);assert.ok(f.hidden(a.total));assert.ok(f.hidden(b.total));
 assert.equal(f.step(),650);assert.equal(f.hidden(a.subtotals[0]),false);assert.equal(f.hidden(b.refs[0]),false);assert.ok(f.hidden(a.total));
 assert.equal(f.step(),1000);assert.equal(f.hidden(a.total),false);assert.equal(f.hidden(b.total),false);assert.deepEqual(f.calls,['role','role','role','role','role-high']);
 assert.equal(f.step(),1450);assert.equal(f.stopCount(),0);assert.equal(f.timers.size,0);
 assert.equal(f.run('round'),false);assert.deepEqual(f.calls,['role','role','role','role','role-high']);
});
test('proceed, exit, or rerender cancels pending and currently playing cues; re-opening the same result is silent',()=>{
 const f=revealFixture([2]);f.run();f.step();assert.equal(f.detail.cancel(f.container),true);
 assert.equal(f.stopCount(),1);assert.equal(f.timers.size,0);assert.ok(f.nodes.every(n=>!f.hidden(n)));
 assert.equal(f.run(),false);assert.equal(f.timers.size,0);
 f.run('next-round');f.step();f.invalid();f.step();assert.equal(f.stopCount(),2);assert.deepEqual(f.calls,['role','role']);
 const g=revealFixture([1]);g.run();g.step();g.step();assert.deepEqual(g.calls,['role','role-high']);assert.equal(g.detail.cancel(g.container),true);assert.equal(g.stopCount(),1);assert.equal(g.timers.size,0);
});
test('late result or reduced motion displays all values without playing a cue',()=>{
 const f=revealFixture([4],{reduced:true});assert.equal(f.run(),false);assert.ok(f.nodes.every(n=>!f.hidden(n)));assert.equal(f.timers.size,0);
 const g=revealFixture([4]);assert.equal(g.run('reconnect',false),false);assert.ok(g.nodes.every(n=>!g.hidden(n)));assert.equal(g.timers.size,0);
});
