import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {createRequire} from 'node:module';
const root=new URL('../games/yudai-compatibility/',import.meta.url);
const c={window:{}};
vm.runInNewContext(readFileSync(new URL('data-v3.js',root),'utf8'),c);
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

test('v3 includes friendship, romance and intimacy as distinct profile evaluations',()=>{
 assert.equal(d.questions.filter(q=>q.prompt.includes('雄大')).length,21);
 for(const p of d.profiles)for(const k of ['friendship','romance','adult'])assert(p[k].length>10);
 const ks=['friendship','romance','intimacy'];
 function weight(k,i){return (k==='friendship'?i<9:k==='romance'?i>=3&&i<18:i>=18)?5:1}
 for(const target of ks){
  const a=Array.from(d.questions,(q,i)=>q.options.map(o=>o.metrics[target]*weight(target,i)-Math.max(...ks.filter(k=>k!==target).map(k=>o.metrics[k]*weight(k,i)))).reduce((best,v,j,arr)=>v>arr[best]?j:best,0));
  const r=engine.calculate(d,a);
  for(const k of ks)assert(Number.isInteger(r.motives[k])&&r.motives[k]>=0&&r.motives[k]<=100);
  assert(r.motives[target]-Math.max(...ks.filter(k=>k!==target).map(k=>r.motives[k]))>=5,target);
 }
});
test('versioned answer code is reversible, backward compatible, and disclosed before sharing',()=>{
 for(let n=0;n<128;n++){
  const a=Array.from({length:24},(_,i)=>(n+i*7+Math.floor(n/(i+1)))%4);
  const code=engine.encodeAnswers(a);
  assert.match(code,/^YQ3-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{2}$/);
  assert.deepEqual(engine.decodeAnswers(code),a);
  assert.deepEqual(engine.decodeAnswers(code.replace('YQ3-','YQ2-')),a);
  const bad=code.slice(0,-1)+(code.endsWith('0')?'1':'0');assert.throws(()=>engine.decodeAnswers(bad));
 }
 const html=readFileSync(new URL('index.html',root),'utf8');
 assert.match(html,/画像から全24問の回答（恋愛・大人の距離感を含む）を復元できます/);
 assert.match(html,/data-v3\.js/);
});

test('six adult relationship questions use gentler scenarios without changing old question mappings or scoring',()=>{
 const old={window:{}};
 vm.runInNewContext(readFileSync(new URL('data-v2.js',root),'utf8'),old);
 const previous=old.window.YUDAI_QUIZ_DATA;
 assert.equal(JSON.stringify(d.questions.slice(0,18)),JSON.stringify(previous.questions.slice(0,18)));
 assert.equal(JSON.stringify(d.profiles),JSON.stringify(previous.profiles));
 for(let i=18;i<24;i++){
  assert.notEqual(d.questions[i].prompt,previous.questions[i].prompt);
  assert.equal(d.questions[i].stage,'大人の距離感編');
  assert.doesNotMatch([d.questions[i].prompt,...d.questions[i].options.map(o=>o.text)].join(' '),/キス|抱きしめ|手をつなぐ|身体的/);
  for(let k=0;k<4;k++){
   const {text,analysis,...newScore}=d.questions[i].options[k];
   const {text:oldText,analysis:oldAnalysis,...oldScore}=previous.questions[i].options[k];
   assert.equal(JSON.stringify(newScore),JSON.stringify(oldScore));
  }
 }
 const html=readFileSync(new URL('index.html',root),'utf8');
 assert.match(html,/成人同士を想定した恋愛や親密な距離感の質問/);
});

test('relationship preferences reflect the selected answers, respect boundaries and preserve code version',()=>{
 const base=Array(24).fill(0);
 const baseline=engine.calculate(d,base);
 const seen=new Set();
 assert.equal(baseline.relationshipInsights.liked.length,4);
 assert.equal(baseline.relationshipInsights.wanted.length,5);
 for(const [key,n] of [['liked',4],['wanted',5]]){
  for(let k=0;k<n;k++){
   const item=baseline.relationshipInsights[key][k];
   assert(!seen.has(item.i));seen.add(item.i);
   const titles=new Set(),bodies=new Set();
   for(let v=0;v<4;v++){
    const a=base.slice();a[item.i]=v;
    const r=engine.calculate(d,a);
    titles.add(r.relationshipInsights[key][k].title);bodies.add(r.relationshipInsights[key][k].body);
    assert.match(engine.encodeAnswers(a),/^YQ3-/);
   }
   assert.equal(titles.size,4);assert.equal(bodies.size,4);
  }
 }
 const a=base.slice();a[16]=1;a[23]=0;
 const r=engine.calculate(d,a);
 assert.match(r.relationshipInsights.wanted.find(v=>v.i===16).body,/友人/);
 assert.match(r.relationshipInsights.wanted.find(v=>v.i===23).body,/親密さを増やすことは求めていない/);
});
