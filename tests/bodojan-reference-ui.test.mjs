import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {roleScore,complete} from '../worker/src/bodojan-plus-engine.js';
const base=new URL('../games/bodojan/',import.meta.url);
const file=n=>readFileSync(new URL(n,base),'utf8');
test('all 20 Donjara reference examples are physically legal and award the advertised role',()=>{
 const h=file('index.html'),ctx=vm.createContext({module:{exports:{}}});
 vm.runInContext(h.match(/<script>([\s\S]*?)<\/script>/)[1],ctx);
 const examples=vm.runInContext(h.match(/const roleExamples=\[.*?\];/)[0]+';roleExamples.map((hand,i)=>({i,valid:hand.length===9&&hand.every(t=>hand.filter(x=>x===t).length<=copies[t]),role:evaluate(hand,i===7)?.i}))',ctx);
 assert.equal(examples.length,20);for(const x of examples){assert(x.valid);assert.equal(x.role,x.i)}
});
test('all Plus reference roles, tabs and examples stay aligned with 100-tile rules',()=>{
 const ctx=vm.createContext({window:{}});vm.runInContext(file('plus/art.js')+file('plus/reference.js'),ctx);
 const r=ctx.window.PlusReference,picks=[0,1,2,3,4,5,6],all=r.roleList(picks,'all');
 assert.equal((all.match(/class="pr-card"/g)||[]).length,10);
 for(const [name,points,desc,groups] of r.roles){const tiles=groups.flat();assert(complete(tiles));const got=roleScore({melds:[],reach:name==='リーチ'},tiles,name==='門前ツモ',name==='ドラ'?21:-1);assert(got.roles.some(([n,p])=>name==='ドラ'?n==='ドラ×2'&&p===600:n===name&&p===points),name)}
 assert.match(r.rules(picks,'play'),/ポンしていても形がそろえば和了/);
 assert.match(r.rules(picks,'reach'),/山の残りが4枚以上/);
 assert.match(r.rules(picks,'roles'),/25種類が各4枚、合計100枚/);
 assert.match(r.rules(picks.slice(0,6),'roles'),/24種類が各4枚、合計96枚/);
});
test('settings and reference share consistent routes and compact styles',()=>{
 const baseHTML=file('index.html'),plus=file('plus/index.html'),play=file('plus/play.html'),online=file('plus/online.js');
 for(const h of [baseHTML,plus,play])assert.match(h,/settings-ui\.css\?v=\d+/);
 assert.match(baseHTML,/function cancelMatchSettings\(\)/);
 assert.match(baseHTML,/bodojan\.cpuMatchSettings/);
 assert.match(baseHTML,/cvPreviewTimer=setTimeout\(\(\)=>done\(false\),12000\)/);
 assert.match(plus,/キャンセル/);assert.match(online,/plus-setup-audio/);assert.match(online,/plus-setup-roles/);
 assert.match(file('plus/audio.js'),/data-plus-cv-status/);
});
test('Plus role readings are display-only and support repeated roles',()=>{
 const ctx=vm.createContext({window:{}});vm.runInContext(file('plus/art.js')+file('plus/reference.js'),ctx);
 const r=ctx.window.PlusReference;
 assert.equal(r.roleReading('対々和'),'トイトイホー');
 assert.equal(r.roleReading('キャラ刻子×2'),'キャラコーツ');
 assert.equal(r.roleReading('ドラ×2'),'');
 assert.match(r.roleList([0,1,2,3,4,5,6],'all'),/トイトイホー/);
 assert.match(file('plus/play.html'),/PlusReference\.roleReading\(name\)/);
});
