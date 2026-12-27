import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const dir=new URL('../games/bodojan/plus/',import.meta.url);
const ctx=vm.createContext({window:{}});
vm.runInContext(readFileSync(new URL('art.js',dir),'utf8')+readFileSync(new URL('reference.js',dir),'utf8'),ctx);
const ref=ctx.window.PlusReference,picks=[0,1,2,3,4,5,6];
const cards=html=>[...html.matchAll(/<section class="pr-card"><h3>(.*?)<\/h3>/g)].map(m=>m[1]);
const ids=html=>[...html.matchAll(/data-pr-tab="([^"]+)"/g)].map(m=>m[1]);
test('learning groups partition all reference cards without changing legacy scores',()=>{
 for(const ver of [5,6,7,8,9,10,11,12]){
  const all=cards(ref.roleList(picks,'all',ver)),groups=[];
  for(const level of ['first','next','rare']){
   const html=ref.roleList(picks,level+'|all',ver),members=cards(html);groups.push(...members);
   assert(members.length>0);
   assert(members.every(h=>h.includes('data-pr-level="'+level+'"')));
   assert(html.includes('value="'+level+'" selected'));
   for(const score of ids(html)){
    const filtered=ref.roleList(picks,level+'|'+score,ver);
    assert(filtered.includes('data-pr-tab="'+score+'" aria-selected="true"'));
    assert(cards(filtered).length>0);
    assert(cards(filtered).every(h=>members.includes(h)));
   }
   assert.deepEqual(members,all.filter(h=>h.includes('data-pr-level="'+level+'"')));
  }
  assert.equal(groups.length,all.length);
  assert.deepEqual(groups.slice().sort(),all.slice().sort());
 }
});
test('all and score tabs keep order; dora remains an additive bonus rather than a yaku',()=>{
 const all=ref.roleList(picks,'all',12),headers=cards(all);
 assert.equal(headers.length,25);
 assert.equal(headers[0].includes('基本の和了'),true);
 assert(headers.slice(-2).every(h=>h.includes('まず覚える加点')));
 const amounts=headers.slice(1,-2).map(h=>Number(h.match(/＋([\d,]+)点<\/strong>/)[1].replaceAll(',','')));
 assert.deepEqual(amounts,amounts.slice().sort((a,b)=>b-a));
 const bonus=ref.roleList(picks,'dora',12);assert.equal(cards(bonus).length,2);assert.match(bonus,/役ではありません/);
 assert.match(ref.roleList(picks,'first|dora',11),/1枚 ＋300点/);
 assert.match(ref.roleList(picks,'rare|4000',12),/チンロウトウ/);
 assert.doesNotMatch(ref.roleList(picks,'rare|all',10),/チンロウトウ/);
});
