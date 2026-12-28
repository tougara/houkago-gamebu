import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {evaluate} from '../worker/src/bodojan-engine.js';
const dir=new URL('../games/bodojan/',import.meta.url);
const html=fs.readFileSync(new URL('index.html',dir),'utf8');
test('base names and display order preserve every stable scoring ID',()=>{
 const c=vm.createContext({}),section=html.slice(html.indexOf('const roles='),html.indexOf('const patterns='));
 vm.runInContext(section,c);
 const get=x=>JSON.parse(vm.runInContext('JSON.stringify('+x+')',c));
 const roles=get('roles'),order=get('roleDisplayOrder()');
 assert.equal(roles[20][0],'レアボドゲ会');assert.equal(roles[21][0],'意外な仲間たち');
 assert.equal(evaluate([6,6,6,9,9,9,12,12,12]).name,'レアボドゲ会');
 assert.equal(evaluate([5,5,5,7,7,7,10,10,10]).name,'意外な仲間たち');
 assert.deepEqual(order,[0,1,20,2,3,4,5,6,7,8,9,10,11,12,22,13,14,15,16,17,21,18,19]);
 assert.deepEqual(get('roleDisplayOrder(20)'),Array.from({length:20},(_,i)=>i));
 assert.equal(new Set(order).size,23);
 assert.match(html,/sheets=order\.filter/);assert.match(html,/roleDisplayOrder\(\)\.map\(i=>'<button onclick="playRoleTest/);
 assert.match(html,/裏組織の集結','首領と精鋭','裏社会の女子会/);
});
test('Plus full role list keeps base first, bonus points descending and dora last for every scoring version',()=>{
 const p=vm.createContext({window:{}});
 vm.runInContext(fs.readFileSync(new URL('../games/bodojan/reference-ui.js',import.meta.url),'utf8')+fs.readFileSync(new URL('plus/art.js',dir),'utf8')+fs.readFileSync(new URL('plus/reference.js',dir),'utf8'),p);
 const r=p.window.PlusReference,picks=[0,1,2,3,4,5,6];
 for(const rules of [5,6,7,8,9,10]){
  const all=r.roleList(picks,'all',rules),headers=[...all.matchAll(/<section class="pr-card"><h3>(.*?)<\/h3>/g)].map(x=>x[1]);
  assert.match(headers[0],/基本の和了/);assert.match(headers.at(-2),/ドラ/);assert.match(headers.at(-1),/裏ドラ/);
  const points=headers.slice(1,-2).map(h=>Number(h.match(/<strong>＋([\d,]+)点<\/strong>/)[1].replaceAll(',','')));
  assert.deepEqual(points,points.slice().sort((a,b)=>b-a));
  assert.equal(points.length,rules>=7?14:13);
 }
});
