import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

for(const edition of ['plus','dx'])test(edition+' renders 一発 consistently, preserving the legacy alias',()=>{
 const ctx=vm.createContext({window:{},NAMES:Array(20).fill('キャラ'),COLORS:Array(20).fill('#123456'),C:Array.from({length:20},(_,i)=>i),ART:Array(20).fill('example.webp'),isPlusHead:()=>false});
 vm.runInContext(fs.readFileSync(new URL('../games/bodojan/reference-ui.js',import.meta.url),'utf8')+fs.readFileSync(new URL('../games/bodojan/'+edition+'/reference.js',import.meta.url),'utf8'),ctx);
 const r=ctx.window.PlusReference,picks=Array.from({length:edition==='plus'?7:10},(_,i)=>i);
 for(const key of ['一発','イッパツ']){
  assert.equal(r.roleKey(key),'一発');
  assert.equal(r.roleLabel(key),'一発');
  assert.equal(r.roleLabel(key,true),'一発');
  assert.equal(r.roleNameMarkup(key),'一発');
  assert.equal(r.roleResultReading(key),'');
 }
 const list=r.roleList(picks,'all'),rule=r.rules(picks,'reach');
 for(const html of [list,rule]){assert.match(html,/一発/);assert.doesNotMatch(html,/イッパツ/)}
});
