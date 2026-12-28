import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const dir=new URL('../games/bodojan/plus/',import.meta.url);
const ctx=vm.createContext({window:{}});
vm.runInContext(readFileSync(new URL('../games/bodojan/reference-ui.js',import.meta.url),'utf8')+readFileSync(new URL('art.js',dir),'utf8')+readFileSync(new URL('reference.js',dir),'utf8'),ctx);
const ref=ctx.window.PlusReference,picks=[0,1,2,3,4,5,6];
const cards=html=>[...html.matchAll(/<section class="pr-card"><h3>(.*?)<\/h3>/g)].map(m=>m[1]);
const ids=html=>[...html.matchAll(/data-pr-tab="([^"]+)"/g)].map(m=>m[1]);
test('removed learning category UI; score tabs still partition all available roles, including legacy games',()=>{
 for(const ver of [5,6,7,8,9,10,11,12,13]){
  const html=ref.roleList(picks,'all',ver),all=cards(html),groups=[];
  assert.doesNotMatch(html,/覚える目安|まず覚える|慣れたら狙う|レア役|data-pr-level|pr-role-level/);
  for(const tab of ids(html).filter(t=>t!=='all')){
   const filtered=ref.roleList(picks,tab,ver),members=cards(filtered);
   assert(members.length>0);
   assert(filtered.includes('data-pr-tab="'+tab+'" aria-selected="true"'));
   assert(members.every(h=>all.includes(h)));groups.push(...members);
  }
  assert.deepEqual(groups.slice().sort(),all.slice().sort());
  // Obsolete category-prefixed requests must no longer hide any roles.
  assert.equal(ref.roleList(picks,'rare|all',ver),html);
 }
});
test('all and score tabs keep descending points; dora remains an additive bonus rather than a yaku',()=>{
 for(const ver of [12,13]){
  const all=ref.roleList(picks,'all',ver),headers=cards(all),dora=ver>=13?3:2;
  assert.equal(headers.length,ver>=13?26:25);
  assert.equal(headers[0].includes('基本の和了'),true);
  const amounts=headers.slice(1,-dora).map(h=>Number(h.match(/＋([\d,]+)点<\/strong>/)[1].replaceAll(',','')));
  assert.deepEqual(amounts,amounts.slice().sort((a,b)=>b-a));
  const bonus=ref.roleList(picks,'dora',ver);assert.equal(cards(bonus).length,dora);assert.match(bonus,/役ではありません/);
 }
 assert.match(ref.roleList(picks,'first|dora',11),/1枚 ＋300点/);
 assert.match(ref.roleList(picks,'rare|4000',12),/チンロウトウ/);
 assert.doesNotMatch(ref.roleList(picks,'all',10),/チンロウトウ/);
});
