import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
const ctx=vm.createContext({window:{},NAMES:Array(20).fill('キャラ'),COLORS:Array(20).fill('#123456'),C:Array.from({length:20},(_,i)=>i),ART:Array(20).fill('example.webp'),isPlusHead:()=>false});
vm.runInContext(fs.readFileSync(new URL('../games/bodojan/reference-ui.js',import.meta.url),'utf8')+fs.readFileSync(new URL('../games/bodojan/dx/reference.js',import.meta.url),'utf8'),ctx);
const r=ctx.window.PlusReference,picks=Array.from({length:10},(_,i)=>i),plain=x=>JSON.parse(JSON.stringify(x));
test('DX reference preserves the structural role indices and adds three physically valid 11-tile yakuman',()=>{
 assert.equal(r.roles[0][0],'基本の和了');assert.equal(r.roles[14][0],'ピンフ');assert.equal(r.roles[17][0],'チンロウトウ');
 assert.equal(r.examples.length,21);
 assert.deepEqual(plain(r.roles.slice(18,21).map(row=>row[0])),['ツーイーソー','ショウスーシー','リューイーソー']);
 for(const row of r.roles.slice(18,21)){
  const [name,points,,gs,tag]=row;assert.equal(points,13,name);assert.equal(tag,'yakuman',name);
  assert.deepEqual(plain(gs.map(g=>g.length)),[3,3,3,2],name);
  const n=Array(37).fill(0);gs.flat().forEach(t=>n[t]++);assert(n.every(k=>k<=4),name);
 }
});
test('new situational roles, Kan and waiting shapes appear in the reference, filtered by han correctly',()=>{
 const all=r.roleList(picks),yakuman=r.roleList(picks,'yakuman'),two=r.roleList(picks,'2'),one=r.roleList(picks,'1');
 for(const name of ['字一色','小四喜','緑一色','天和','地和'])assert(yakuman.includes(name),name);
 assert(!yakuman.includes('ダブルリーチ'));
 assert(two.includes('ダブルリーチ'));
 for(const name of ['リンシャン','チャンカン','嶺上開花','槍槓'])assert(one.includes(name),name);
 assert(all.includes('両面待ち'));assert(all.includes('単騎待ち'));assert(all.includes('役満は重複せず'));
 assert(r.rules(picks,'play').includes('ポン・明カン ＞ チー'));assert(r.rules(picks,'play').includes('暗カン'));
 assert(r.rules(picks,'play').includes('加カン'));assert(!r.rules(picks,'play').includes('拡張予定'));
 assert(r.rules(picks,'reach').includes('通常リーチとの重複なし'));
 assert(r.rules(picks,'roles').includes('対応する裏ドラ表示牌'));
});
test('the score display preserves exact individual wind and dragon role labels and shape priority',()=>{
 assert.equal(r.roleKey('ヤクハイ(自風・東)'),'ヤクハイ(自風・東)');
 assert.equal(r.roleLabel('ヤクハイ(自風・東)',true),'ヤクハイ(自風・東)');
 assert.equal(r.roleKey('ヤクハイ(白)'),'ヤクハイ(白)');
 assert.equal(r.roleKey('緑一色'),'リューイーソー');assert.equal(r.roleKey('テンホー'),'天和');
 assert.deepEqual(plain(r.resultRoles([['リーチ',1],['ヤクハイ(自風・東)',1],['ドラ×2',2]])),[['ヤクハイ(自風・東)',1],['リーチ',1],['ドラ×2',2]]);
 assert.equal(r.roleLabel('天和',true),'テンホー');
});
test('scoreRules 13 retains the original 26 reference entries and legacy Pon-only rules',()=>{
 const list=r.roleList(picks,'all',13);
 for(const name of ['ツーイーソー','ショウスーシー','リューイーソー','ダブルリーチ','テンホー','チーホー','リンシャン','チャンカン'])assert(!list.includes(name),name);
 assert.equal((list.match(/class="pr-card"/g)||[]).length,26);
 const settings={dealerBonus:true,honbaBonus:true};
 const play=r.rules(picks,'play',settings,13),reach=r.rules(picks,'reach',settings,13),roles=r.rules(picks,'roles',settings,13);
 assert(play.includes('ポンする')&&!play.includes('チー')&&!play.includes('槓子'));
 assert(!reach.includes('ダブルリーチ')&&!reach.includes('暗カン'));
 assert(!roles.includes('カン成立')&&!roles.includes('槓子'));
 assert(r.rules(picks,'play',settings,14).includes('8枚モードに面子をもう1組追加'));
});
