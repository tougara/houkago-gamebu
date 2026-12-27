import {test} from 'node:test';
import assert from 'node:assert/strict';
import {CHARACTERS,CLUES,SCENES,ENDINGS} from '../games/last-message/story.mjs';
import {start,choose,valid,linesFor,readSave,available} from '../games/last-message/engine.mjs';
test('all scenes, clues, choices, requirements and destination nodes are valid',()=>{
 for(const p of CHARACTERS)assert.ok(SCENES[p.start]);
 for(const [id,s] of Object.entries(SCENES)){
  assert.ok(s.chapter>=1&&s.chapter<=5,id);
  assert.ok(s.body.length>0&&s.choices.length>=2&&s.choices.length<=4,id);
  for(const c of s.choices){
   assert.ok(c.to.startsWith('@')||SCENES[c.to],id);
   for(const k of [...(c.effect.clues||[]),...(c.effect.remove||[]),...(c.requires||[])])assert.ok(CLUES[k],id+':'+k);
  }
 }
});
test('every protagonist can reach every ending, all scenes are reachable, no cycles',()=>{
 let count=0,seen=new Set();
 for(const p of CHARACTERS){
  const endings=new Set(),walk=s=>{
   assert.ok(valid(s));assert.ok(s.history.length<=12);
   if(s.ending){endings.add(s.ending);count++;return}
   seen.add(s.node);assert.ok(linesFor(s).length);
   assert.ok(!s.history.some(h=>h.node===s.node),'cycle '+s.node);
   SCENES[s.node].choices.forEach((c,i)=>{if(available(s,c))walk(choose(s,i))});
  };walk(start(p.id));
  assert.deepEqual([...endings].sort(),Object.keys(ENDINGS).sort());
 }
 assert.deepEqual([...seen].sort(),Object.keys(SCENES).sort());assert.ok(count>50000);
});
test('an earlier choice can unlock a later action and alter a later scene',()=>{
 let s=start('ren');s=choose(s,0);s=choose(s,0);s=choose(s,0);s=choose(s,0);
 assert.equal(s.node,'locker');assert.ok(available(s,SCENES.locker.choices[0]));
 let t=start('ren');t=choose(t,1);t=choose(t,1);t=choose(t,1);t=choose(t,2);
 assert.equal(t.node,'locker');assert.equal(available(t,SCENES.locker.choices[0]),false);assert.throws(()=>choose(t,0));
 // An ally scene depends on trust; a pressured route can lose evidence.
 let a={...s,trust:5};a=choose(a,0);a=choose(a,0);assert.equal(a.node,'ally_tip');
 let b={...t,clues:['ledger'],pressure:7};b=choose(b,2);b=choose(b,2);assert.equal(b.node,'intercept');b=choose(b,1);assert.ok(!b.clues.includes('ledger'));
});
test('resume reconstructs a run from actual choices and discards altered state',()=>{
 let s=start('mio');s=choose(s,0);s=choose(s,0);s=choose(s,0);assert.deepEqual(readSave(JSON.stringify(s)),s);
 assert.equal(readSave('broken'),null);assert.equal(readSave(JSON.stringify({...s,node:'missing'})),null);
 assert.deepEqual(readSave(JSON.stringify({...s,trust:9999})),s);assert.equal(readSave(JSON.stringify({...s,history:[{node:'mio_log',index:0}]})),null);
});
