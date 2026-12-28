import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {roleScore,complete} from '../worker/src/bodojan-plus-engine.js';
const base=new URL('../games/bodojan/',import.meta.url);
const file=n=>readFileSync(new URL(n,base),'utf8');
test('all 23 Donjara reference examples are physically legal and award the advertised role',()=>{
 const h=file('index.html'),ctx=vm.createContext({module:{exports:{}}});
 vm.runInContext(h.match(/<script>([\s\S]*?)<\/script>/)[1],ctx);
 const examples=vm.runInContext(h.match(/const roleExamples=\[.*?\];/)[0]+';roleExamples.map((hand,i)=>({i,valid:hand.length===9&&hand.every(t=>hand.filter(x=>x===t).length<=copies[t]),role:evaluate(hand,i===7)?.i}))',ctx);
 assert.equal(examples.length,23);for(const x of examples){assert(x.valid);assert.equal(x.role,x.i)}
});
test('all Plus reference roles, tabs and examples stay aligned with 100-tile rules',()=>{
 const ctx=vm.createContext({window:{}});vm.runInContext(file('plus/art.js')+file('reference-ui.js')+file('plus/reference.js'),ctx);
 const r=ctx.window.PlusReference,picks=[0,1,2,3,4,5,6],all=r.roleList(picks,'all');
 assert.equal((all.match(/class="pr-card"/g)||[]).length,26);
 assert.equal(r.examples.length,19);
 for(const [name,points,desc,groups] of r.roles){const tiles=groups.flat();assert(complete(tiles));if(name==='ピンフ'){const win=groups[0][2];tiles.splice(tiles.indexOf(win),1);tiles.push(win)}const got=roleScore({melds:[],reach:['リーチ','一発','裏ドラ'].includes(name),ippatsu:name==='一発'},tiles,['門前ツモ','海底'].includes(name),name==='ドラ'?21:-1,false,{lastWall:['海底','河底'].includes(name),uraDora:name==='裏ドラ'?21:null});assert(got.roles.some(([n,p])=>name==='ドラ'||name==='裏ドラ'||name==='赤ドラ'?n===name+'×2'&&p===1000:n===name&&p===points),name)}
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
 assert.match(file('reference-ui.js'),/キャンセル/);assert.match(online,/plus-setup-audio/);assert.match(online,/plus-setup-roles/);
 assert.match(file('plus/audio.js'),/data-plus-cv-status/);
});
test('Plus role readings are display-only and support repeated roles',()=>{
 const ctx=vm.createContext({window:{}});vm.runInContext(file('plus/art.js')+file('reference-ui.js')+file('plus/reference.js'),ctx);
 const r=ctx.window.PlusReference;
 assert.equal(r.roleReading('対々和'),'トイトイホー');
 assert.equal(r.roleReading('キャラ刻子×2'),'キャラコーツ');
 assert.equal(r.roleReading('ドラ×2'),'');
 assert.equal(r.roleReading('裏ドラ×2'),'ウラドラ');
 assert.equal(r.roleReading('混一色'),'ホンイーソー');
 assert.equal(r.roleReading('一盃口'),'イーペーコー');
 for(const name of ['トイトイ','ホンイツ','イーペーコー']){assert.equal(r.roleReading(name),'');assert(r.roles.some(([n,pts])=>n===name&&pts===(name==='ホンイツ'?1500:2000)))}
 assert.equal(r.roleReading('一発'),'');
 assert.equal(r.roleReading('海底'),'ハイテイ');
 assert.equal(r.roleReading('河底'),'ホウテイ');
 assert(r.roles.some(([name,points])=>name==='タンヤオ(中の数字)'&&points===800));
 assert.match(r.rules([0,1,2,3,4,5,6],'play'),/最後の捨て牌はポンできません/);
 assert.match(r.rules([0,1,2,3,4,5,6],'roles'),/ドラ・裏ドラは役ではありません/);
 assert.match(r.roleList([0,1,2,3,4,5,6],'dora'),/裏ドラ/);
 assert.match(r.roleList([0,1,2,3,4,5,6],'all'),/トイトイ/);
 assert.match(file('plus/play.html'),/PlusReference\.roleResultReading\(name\)/);
});

test('role presentation keeps long list labels, formal kanji and compact table names without changing scoring keys',()=>{
 const ctx=vm.createContext({window:{}});vm.runInContext(file('plus/art.js')+file('reference-ui.js')+file('plus/reference.js'),ctx);
 const r=ctx.window.PlusReference;
 for(const [key,full,short,formal] of [
  ['一色揃え','チンイツ(一色揃え)','チンイツ','清一色'],
  ['海底','ハイテイ(最後のツモ)','ハイテイ','海底摸月'],
  ['河底','ホウテイ(最後のロン)','ホウテイ','河底撈魚'],
  ['タンヤオ(中の数字)','タンヤオ(中の数字)','タンヤオ','断么九'],
  ['トイトイ','トイトイ','トイトイ','対々和'],
  ['ホンイツ','ホンイツ','ホンイツ','混一色'],
  ['イーペーコー','イーペーコー','イーペーコー','一盃口']
 ]){assert.equal(r.roleLabel(key),full);assert.equal(r.roleLabel(key,true),short);assert(r.roleNameMarkup(key).includes(formal));assert.equal(r.roleResultReading(key),full.slice(short.length));assert(r.roles.some(row=>row[0]===key))}
 assert.equal(r.roleKey('対々和'),'トイトイ');assert.equal(r.roleLabel('キャラ刻子×2',true),'キャラコーツ×2');
 assert.equal(r.roleResultReading('キャラ刻子×2'),'');
 assert.match(file('plus/play.html'),/PlusReference\.roleLabel\(r.name,true\)/);
});

test('Plus explains current optional dealer and honba bonuses independently and reports the new default and selectable beginner options',()=>{
 const ctx=vm.createContext({window:{}});vm.runInContext(file('plus/art.js')+file('reference-ui.js')+file('plus/reference.js'),ctx);
 const r=ctx.window.PlusReference,picks=[0,1,2,3,4,5,6];
 assert.match(r.rules(picks,'points'),/親の得点倍率：あり ／ 本場の追加点：あり/);
 assert.match(r.rules(picks,'points',{dealerBonus:false,honbaBonus:false}),/親の得点倍率：なし ／ 本場の追加点：なし/);
 assert.match(r.rules(picks,'points',{dealerBonus:true,honbaBonus:false}),/親の得点倍率：あり ／ 本場の追加点：なし/);
 assert.match(r.rules(picks,'points',{dealerBonus:false,honbaBonus:true}),/親の得点倍率：なし ／ 本場の追加点：あり/);
 assert.match(r.rules(picks,'points'),/CPU難易度/);
 const home=file('plus/index.html'),online=file('plus/online.js'),play=file('plus/play.html');
 assert.match(home,/BodojanReferenceUI\.plusCpuForm\(/);
 const markup=ctx.window.BodojanReferenceUI.plusCpuForm({count:4,length:1,multi:true,limit:30,furiten:false,requireYaku:false,cpuDifficulty:'normal',dealerBonus:true,honbaBonus:true},['1局勝負','東風戦','半荘戦'],[5,30,60],[['normal','ふつう']],'ポン後の役',(rows,value)=>rows.map(([v,t])=>'<option value="'+v+'"'+(v===value?' selected':'')+'>'+t+'</option>').join(''));
 for(const id of ['match-cpu','match-dealer-bonus','match-honba-bonus'])assert.match(markup,new RegExp('id="'+id+'"'));
 for(const id of ['plus-cpu','plus-dealer-bonus','plus-honba-bonus'])assert.ok(online.includes(id));
 for(const field of ['cpuDifficulty','dealerBonus','honbaBonus']){
  assert.ok(play.includes(field+':matchSettings.'+field));
  assert.ok(online.includes(field+':'));
 }
});

test('rare Plus yaku appear in +2000 tab and preserve rules 5 and 7',()=>{
 const ctx=vm.createContext({window:{}});vm.runInContext(file('plus/art.js')+file('reference-ui.js')+file('plus/reference.js'),ctx);
 const r=ctx.window.PlusReference,picks=[0,1,2,3,4,5,6];
 for(const name of ['二色同刻','イーペーコー']){
  assert(r.roles.some(([n,pts,_d,_g,tab])=>n===name&&pts===2000&&tab==='2000'));
  assert.match(r.roleList(picks,'2000'),new RegExp(name));
  assert.match(r.roleList(picks,'1500',7),new RegExp(name));
  assert.doesNotMatch(r.roleList(picks,'1500'),new RegExp(name));
  assert.doesNotMatch(r.roleList(picks,'1000'),new RegExp(name));
  assert.match(r.roleList(picks,'1000',5),new RegExp(name));
  assert.doesNotMatch(r.roleList(picks,'1500',5),new RegExp(name));
 }
});
