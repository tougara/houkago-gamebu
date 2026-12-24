import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {createRequire} from 'node:module';
const root=new URL('../games/yudai-compatibility/',import.meta.url);
const c={window:{}};
vm.runInNewContext(readFileSync(new URL('data.js',root),'utf8'),c);
const d=c.window.YUDAI_QUIZ_DATA;
const require=createRequire(import.meta.url),engine=require(new URL('app.js',root).pathname);
test('24 distinct questions, four balanced stages, 64 unique profiles and complete text',()=>{
 engine.validateData(d);
 assert.equal(new Set(d.questions.map(q=>q.prompt)).size,24);
 const counts=new Map();for(const q of d.questions)counts.set(q.stage,(counts.get(q.stage)||0)+1);
 assert.deepEqual([...counts.values()],[6,6,6,6]);
 assert.equal(new Set(d.profiles.map(p=>p.name)).size,64);
 assert.equal(new Set(d.profiles.map(p=>p.quote)).size,64);
 assert.equal(new Set(d.profiles.map(p=>p.group)).size,8);
 for(const p of d.profiles){
  assert.equal(p.tags.length,4);
  assert(['summary','behavior','weakness','hidden','advice','future','verdict'].every(k=>p[k].length>10));
 }
});
test('64 chart cells can be reached by real answers; all fictional scores are bounded',()=>{
 const reached=new Set();
 for(let x=0;x<8;x++)for(let y=0;y<8;y++){
  const nx=x*3+1,ny=y*3+1;
  const answers=d.questions.map((q,i)=>q.options.findIndex(o=>o.x===(i<nx?3:0)&&o.y===(i<ny?3:0)));
  const r=engine.calculate(d,answers);
  assert.equal(r.x,x);assert.equal(r.y,y);
  assert(r.liking>=80&&r.liking<=100);assert(r.compatibility>=75&&r.compatibility<=100);
  assert(Object.values(r.metrics).every(n=>n>=0&&n<=100));
  assert.equal(r.bars.length,8);assert(r.bars.every(v=>v.value>=0&&v.value<=100));
  assert.equal(r.remarks.length,4);
  reached.add(r.profile.name);
 }
 assert.equal(reached.size,64);
});
test('invalid or incomplete answers do not produce misleading results; site keeps data local',()=>{
 assert.throws(()=>engine.calculate(d,[]));assert.throws(()=>engine.calculate(d,Array(24).fill(null)));
 const html=readFileSync(new URL('index.html',root),'utf8'),js=readFileSync(new URL('app.js',root),'utf8');
 assert.match(html,/娯楽・ジョーク目的/);assert.match(html,/外部に送信されません/);
 assert.doesNotMatch(js,/fetch\(|XMLHttpRequest|sendBeacon/);
 assert.match(html,/id="share"/);assert.match(html,/id="save"/);assert.match(html,/id="copy"/);
});
