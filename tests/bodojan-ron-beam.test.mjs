import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {renderSE} from '../games/bodojan/sfx-v2.mjs';
const ctx=vm.createContext({});
const read=p=>readFileSync(new URL('../games/bodojan/'+p,import.meta.url),'utf8');
vm.runInContext(read('result-flow.js'),ctx);
const R=ctx.BodojanResults;
test('all four score levels preserve the actual discarded tile impact, with progressively stronger beam',()=>{
 const levels=['standard','high','grand','legend'];
 for(const [w,h] of [[320,450],[390,720],[640,245],[844,390],[768,1024],[1366,768]]){
  const x=w*.64,y=h*.58, widths=[];
  for(const [i,level] of levels.entries()){
   const el={dataset:{}},tileWidth=28,tileHeight=36;R.renderRonBeam(el,{x,y,w,h,tileWidth,tileHeight,level});
   assert.equal(el.className,'strike');assert.equal(el.dataset.winTier,level);
   assert(el.innerHTML.includes('M'+x+' -40 L'+x+' '+y));
   assert(el.innerHTML.includes('class="ron-impact-anchor" transform="translate('+x+' '+y+')"'));
   assert.match(el.innerHTML,/class="ron-crown-back"/);
   assert.match(el.innerHTML,/class="ron-crown-front"/);
   assert.doesNotMatch(el.innerHTML,/<circle\b|class="beam-hit"|class="beam-source"/);
   assert.match(el.innerHTML,/ronCrownRise \.60s calc\(var\(--delay\) \+ 180ms\)/);
   widths.push(+el.innerHTML.match(/beam-aura"[^>]*stroke-width:([\d.]+)/)[1]);
   assert.equal((el.innerHTML.match(/class="beam-core"/g)||[]).length,i<2?1:3);
   assert.doesNotMatch(el.innerHTML,/class="ron-crown-drop"|class="ron-crown-lip"|<ellipse\b/);
   assert.match(el.innerHTML,/stroke-linejoin="miter"/);
   const [,sx,sy]=el.innerHTML.match(/class="ron-crown-size" transform="scale\(([\d.]+) ([\d.]+)\)"/).map(Number);
   assert(sx*3.82>tileWidth*1.04,'upper spikes flare outward beyond the contact root');
   assert(sx*3.82<tileWidth*1.42,'limit widening at peak to a modest spread');
   assert.equal(sy,[24,31,39,51][i]*(i===0?1:Math.min(1,Math.max(.65,Math.min(w,h)/300))),'restore full vertical energy height');
   assert.match(el.innerHTML,/clip-path="url\(#ronBeamLandingClip\)"/);
   for(const name of ['back','front','core']){
    const silhouette=el.innerHTML.match(new RegExp('class="ron-crown-'+name+'" d="([^"]+)"'))?.[1];
    assert(silhouette, 'every energy layer must remain anchored');
    assert.match(silhouette,/^M[\d .LZ-]+Z$/);
    assert((silhouette.match(/L/g)||[]).length>=12);
    if(name==='back'){
     const tops=[...silhouette.matchAll(/[ML]([\d.-]+) ([\d.-]+)/g)].map(m=>[Number(m[1]),Number(m[2])]);
     const spread=Math.max(...tops.map(v=>v[0]))-Math.min(...tops.map(v=>v[0]));
     assert(Math.abs(spread-3.82)<.001,'only the rising outer spikes get wider');
    }
    if(name==='front'||name==='core'){
     const vertices=[...silhouette.matchAll(/[ML]([\d.-]+) ([\d.-]+)/g)].map(m=>[Number(m[1])*sx,Number(m[2])*sy]);
     const ratio=name==='front'?1.04:.92;
     const left=vertices[0],right=vertices.find(([vx,vy])=>Math.abs(vx+left[0])<.02&&Math.abs(vy-left[1])<.02);
     assert(right&&Math.abs(right[0]-left[0]-tileWidth*ratio)<.02,'contact base width follows the actual tile, not just the crown tips');
     assert(Math.max(...vertices.map(v=>v[1]))>tileHeight*.44,'contact fills the lower half of the tile');
     assert(left[1]<-tileHeight*.35,'contact starts in the upper half of the tile');
    }
   }
   const wave=renderSE(R.ronBeamCue(level));
   assert(wave.length<=44100&&wave.every(Number.isFinite));
  }
  assert(widths.every((v,i)=>i===0||v>widths[i-1]));
 }
});
test('actual base, Plus and DX strike handlers use the winning payout and highest multi-Ron tier',()=>{
 for(const file of ['index.html','plus/play.html','dx/play.html']){
  const source=read(file),base=file==='index.html';
  const lines=source.split('\n');
  const beam=lines.find(l=>l.startsWith('function playRonBeam('));
  const tier=lines.find(l=>l.startsWith(base?'function baseWinTier(':'function plusCelebrationTier('));
  const rect={left:50,top:90,width:30,height:40},el={dataset:{}},classes=[],sounds=[];
  const tile={querySelector:()=>null,getBoundingClientRect:()=>rect,classList:{add:v=>classes.push(v)}};
  const seat={classList:{add:v=>classes.push(v)}};
  const c=vm.createContext({BodojanResults:R,document:{querySelector:()=>tile},seatElement:()=>seat,clearRonBeam:()=>{},$:()=>el,innerWidth:390,innerHeight:720,playSE:id=>sounds.push(id),audio:{play:id=>sounds.push(id)}});
  vm.runInContext(tier+'\n'+beam,c);const win=(i,points)=>base?{i,amount:points}:{i,points};
  c.playRonBeam(0,[win(1,2000),win(2,file==='plus/play.html'?12000:16000)]);
  assert.equal(el.dataset.winTier,'legend');assert(el.innerHTML.includes('M65 -40 L65 110'));
  const [,sx,sy]=el.innerHTML.match(/class="ron-crown-size" transform="scale\(([\d.]+) ([\d.]+)\)"/).map(Number);
  assert.equal(sx,rect.width*1.27/3.5);assert.equal(sy,51);assert.deepEqual(sounds,['ron-beam-legend']);assert(classes.includes('win-tile'));
  c.playRonBeam(0,[win(1,4000)],false);assert.equal(el.dataset.winTier,'high');assert.equal(sounds.length,1);
 }
});
test('full-tile impact adapts to narrow, wide and rotated discard rectangles',()=>{
 for(const [tileWidth,tileHeight] of [[12,22],[18,25],[25,18],[42,62],[65,42]]){
  const el={dataset:{}};R.renderRonBeam(el,{x:100,y:100,w:390,h:720,tileWidth,tileHeight,level:'legend'});
  const [,sx,sy]=el.innerHTML.match(/class="ron-crown-size" transform="scale\(([\d.]+) ([\d.]+)\)"/).map(Number);
  assert(sx*3.82>tileWidth*1.04);assert(sx*3.82<tileWidth*1.42);assert.equal(sy,51,'vertical height is independent of the discarded tile height');
 }
});
