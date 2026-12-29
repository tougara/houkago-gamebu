import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
const worker=read('worker/src/bodojan-dx-engine.js'),page=read('games/bodojan/dx/play.html');
const extract=(src,name)=>src.match(new RegExp('function '+name+'\\([\\s\\S]*?\\n\\}'))[0];
const accept=src=>vm.runInNewContext(extract(src,'cpuAcceptWin')+';cpuAcceptWin');
test('DX easy win acceptance increases by remaining draws and matches online and offline',()=>{
 const a=accept(worker),b=accept(page);
 for(const seats of [2,3,4])for(let remaining=0;remaining<90;remaining++)for(const kind of ['ron','tsumo'])for(const level of ['easy','normal','hard']){
  let hits=0;
  for(let r=0;r<100;r++){
   const v=a(level,kind,remaining,seats,()=>r/100,true);
   assert.equal(v,b(level,kind,remaining,seats,()=>r/100,true));hits+=Number(v)
  }
  const expected=level!=='easy'?100:remaining<=seats*3?100:remaining<=seats*6?(kind==='ron'?90:100):remaining<=seats*10?(kind==='ron'?75:90):remaining<=seats*14?(kind==='ron'?45:55):35;
  assert.equal(hits,expected)
 }
 assert.equal(a('easy','ron',12,4,()=>.55,false),false);
 assert.equal(a('easy','tsumo',12,4,()=>.59,false),true);
});
test('DX easy discard selection matches online and offline; clear shape beats random worse choices more often',()=>{
 const easy=src=>extract(src,'cpuDiscardPlan').match(/if\(level==='easy'\)\{[\s\S]*?\n \}/)[0];
 assert.equal(easy(worker),easy(page));
 const select=vm.runInNewContext('(best,candidates,rng,level="easy")=>{'+easy(worker)+'}');
 const best={i:0,q:100,w:[],shape:4},worse={i:1,q:10,w:[],shape:3},candidates=[best,worse];
 assert.equal(select(best,candidates,()=>.39).i,1);
 assert.equal(select(best,candidates,()=>.40).i,0);
 const ready={...best,w:[4]},notReady={...worse,w:[]};
 assert.equal(select(ready,[ready,notReady],()=>0).i,0)
});
