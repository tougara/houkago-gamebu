import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {roleScore} from '../worker/src/bodojan-plus-engine.js';
const dir=new URL('../games/bodojan/plus/',import.meta.url);
const html=readFileSync(new URL('play.html',dir),'utf8');
const cut=(a,b)=>html.slice(html.indexOf(a),html.indexOf(b,html.indexOf(a)));
const context=vm.createContext({window:{},picks:[0,1,2,3,4,5,6],
  S:{players:[{name:'P0',melds:[],drawn:21,hand:[]}],dealer:0,dora:21,winFrom:null,winWord:'ツモ！'},
  avatarIds:[0],NAMES:Array.from({length:7},(_,i)=>'P'+i),ART:Array(7).fill(''),COLORS:Array(7).fill('#fff'),C:[0,1,2,3,4,5,6],
  suit:t=>t<21?Math.floor(t/7):t-18,plusWinTier:()=> 'standard',escapePlusName:x=>x,avatar:()=>'',formatPoints:String,tile:()=> '',
  BodojanResults:{roleMarkup:x=>x},BodojanResultDetail:{panel:x=>x}});
vm.runInContext(readFileSync(new URL('../games/bodojan/reference-ui.js',import.meta.url),'utf8')+readFileSync(new URL('reference.js',dir),'utf8'),context);
context.PlusReference=context.window.PlusReference;
const plain=x=>JSON.parse(JSON.stringify(x));
vm.runInContext(cut('const plusRoleScenes=','function showPlusRoleCutins(')+cut('function plusWinPanel(','function showResult('),context);
const r=context.PlusReference;
const cases=[
 {name:'タンヤオ',hand:[1,2,3,9,10,11,15,15],leader:'タンヤオ'},
 {name:'スートイツ',hand:[0,0,9,9,18,18,21,21],leader:'スートイツ'},
 {name:'ホンイツ＋スートイツ（新配点）',hand:[1,1,3,3,21,21,22,22],leader:'ホンイツ'},
 {name:'高得点のチンイツ',hand:[0,1,2,3,4,5,6,6],leader:'チンイツ'},
 {name:'形役のないリーチ',hand:[0,1,2,8,9,10,21,21],leader:'リーチ'}
];
test('the cut-in preserves hand-role priority while score details follow basic, situation, shape, dora and adjustment order',()=>{
 for(const {hand,leader,name} of cases){
  const score=roleScore({melds:[],reach:true,ippatsu:true},hand,true,21,false,{uraDora:9,lastWall:true});
  assert.ok(score,name);
  const rows=plain(score.roles),copy=plain(rows),ordered=plain(r.resultRoles(rows));
  assert.equal(r.roleLabel(ordered[0][0],true),leader,name);
  assert.deepEqual(rows,copy,'input scoring rows remain unchanged');
  assert.deepEqual(ordered.slice().sort(),copy.slice().sort(),'rows and original amounts identical');
  assert.equal(ordered.reduce((sum,[,n])=>sum+n,0),score.total);
  const win={roles:rows,groups:score.groups,i:0,points:score.total+300,adjustments:[['本場ボーナス ×1',300]]};
  const cutin=context.plusRoleCutinMarkup(win,0,1,0),panel=context.plusWinPanel(win);
  assert.equal(cutin.name,leader,name);
  assert.equal(panel.rows[0][0],'基本の和了',name);
  assert.deepEqual(plain(panel.rows).slice(0,rows.length).map(([label,points])=>[label,points]),rows.map(([label,points])=>[r.roleLabel(label,true),points]));
  assert.equal(panel.rows.reduce((sum,[,n])=>sum+n,0),win.points);
  assert.equal(panel.amount,win.points);
  assert.equal(panel.rows.at(-1)[0],'本場ボーナス ×1');
 }
});
test('higher hand bonus and distinctive equal-point roles precede situation bonuses; aliases and suffixes remain valid',()=>{
 const names=rows=>plain(r.resultRoles(rows)).map(([n])=>n);
 assert.deepEqual(names([['基本の和了',1000],['リーチ',1000],['スートイツ',1000],['ホンイツ',1000],['一色揃え',1500],['ドラ×3',900]]),['一色揃え','スートイツ','ホンイツ','リーチ','基本の和了','ドラ×3']);
 assert.deepEqual(names([['基本の和了',1000],['リーチ',1000],['中の数字',500],['キャラ刻子×2',1000],['裏ドラ×2',600],['ドラ×1',300]]),['キャラ刻子×2','中の数字','リーチ','基本の和了','裏ドラ×2','ドラ×1']);
 assert.deepEqual(names([['基本の和了',1000],['ドラ×2',600]]),['基本の和了','ドラ×2']);
 assert.equal(r.roleLabel(r.resultRoles([['リーチ',1000],['混一色',1000]])[0][0],true),'ホンイツ');
});

test('the example breakdown starts with basic then riichi, four pairs, and dealer multiplier',()=>{
 const score=roleScore({melds:[],reach:true},[0,0,9,9,18,18,21,21],false,3);
 const win={roles:plain(score.roles),groups:score.groups,i:0,points:4500,adjustments:[['親倍率 ×1.5',1500]]};
 const panel=context.plusWinPanel(win);
 assert.deepEqual(plain(panel.rows).map(([name,n])=>[name,n]),[['基本の和了',1000],['リーチ',1000],['スートイツ',1000],['親倍率 ×1.5',1500]]);
 assert.equal(context.plusRoleCutinMarkup(win,0,1,0).name,'スートイツ');
});
