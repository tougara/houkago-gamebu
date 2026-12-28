import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {roleScore as serverScore} from '../worker/src/bodojan-dx-engine.js';
const source=fs.readFileSync(new URL('../games/bodojan/dx/play.html',import.meta.url),'utf8');
const core=source.slice(source.indexOf('const TILE_TYPES=34'),source.indexOf('function schedule('));
const ctx=vm.createContext({console,Math,window:{}});
vm.runInContext("let S=null,names=['P0','P1','P2','P3'],audio=null,selected=-1,inspectIndex=-1,tsumoSkipped=false,reachSkipped=false,waitShown=false,dialogPaused=false;const next=(i,n=S.n)=>(i+n-1)%n;function shuffle(a){return a};"+core+";globalThis.score=roleScore",ctx);
const plain=v=>v==null?v:JSON.parse(JSON.stringify(v));
const patterns=[...Array.from({length:34},(_,t)=>[t,t,t]),...Array.from({length:3},(_,s)=>Array.from({length:7},(_,r)=>[9*s+r,9*s+r+1,9*s+r+2])).flat()];
test('11 tile scoreRules14 CPU and authoritative worker agree on thousands of legal structures, kans, wind/dora and special circumstances',()=>{
 let seed=20261228,checks=0;const rand=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return Math.floor(seed/2**32*n)};
 for(let i=0;i<3200;i++){
  const g=Array.from({length:3},()=>patterns[rand(patterns.length)].slice()),pair=rand(34);g.push([pair,pair]);
  const m=rand(4),melds=g.slice(0,m),kinds=melds.map(m=>m.every(t=>t===m[0])?(rand(2)===0?(m.push(m[0]),rand(2)===0?'ankan':'minkan'):'pon'):'chi');
  const all=g.flat();if(all.some(t=>all.filter(v=>v===t).length>4))continue;
  for(let s=0;s<3;s++){const red=4+9*s;if(rand(2)===0){const group=g.find(x=>x.includes(red));if(group)group[group.indexOf(red)]=34+s;}}
  const h=g.slice(m).flat(),j=rand(h.length);h.push(h.splice(j,1)[0]);
  const closed=kinds.every(k=>k==='ankan'),reach=closed&&rand(2)===0,tsumo=!!rand(2),p={melds,meldKinds:kinds,reach,doubleReach:reach&&rand(7)===0,ippatsu:reach&&rand(5)===0},dora=rand(34);
  const extra={scoreRules:14,winds:{roundWind:27+rand(2),seatWind:27+rand(4)},doras:[dora,...Array.from({length:kinds.filter(k=>k.endsWith('kan')).length},()=>rand(34))],uraDoras:[rand(34),rand(34)],lastWall:rand(20)===0,rinshan:tsumo&&kinds.some(k=>k.endsWith('kan'))&&rand(2)===0,chankan:!tsumo&&rand(10)===0};
  if(tsumo&&!melds.length&&!reach&&rand(25)===0)extra.firstWin=rand(2)===0?'天和':'地和';
  const strict=!!rand(2);assert.deepEqual(plain(ctx.score(p,h,tsumo,dora,strict,extra)),plain(serverScore(p,h,tsumo,dora,strict,extra)),JSON.stringify({p,h,extra}));checks++;
 }
 assert(checks>2800);console.log('DX14 CPU/worker score parity',checks,'legal hands')
});
