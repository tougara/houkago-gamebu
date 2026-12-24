import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
const context=vm.createContext({});
vm.runInContext(fs.readFileSync(new URL('../games/bodojan/result-detail.js',import.meta.url),'utf8'),context);
const make=props=>context.BodojanResultDetail.panel({avatar:'',name:'<CPU>',character:'A',groups:[[0,0,0],[0,1,2],[3,3]],openGroups:1,winningTile:0,dora:3,drawLabel:'ロン',rows:[['基本の和了',1000],['ドラ×2',600]],amount:1600,pot:2000,format:n=>n.toLocaleString('en-US'),tile:t=>'<i data-id="'+t+'"></i>',...props});
test('shared result displays all scores, tiles, and deposit-inclusive gain without markup injection',()=>{
 const html=make();
 assert.match(html,/&lt;CPU&gt;/);
 assert.match(html,/基本の和了/);assert.match(html,/ドラ×2/);assert.match(html,/獲得点（供託込み）/);assert.match(html,/3,600/);
 assert.equal((html.match(/class="rd-tile/g)||[]).length,9); // hand container + eight tiles
 assert.equal((html.match(/rd-winning/g)||[]).length,1);
 assert.doesNotMatch(html.split('class="rd-group rd-open"')[1].split('class="rd-group"')[0],/rd-winning/);
 assert.match(html,/rd-dora/);
});
test('missing winning tile and no deposit do not fabricate extra information',()=>{
 const html=make({winningTile:null,dora:null,pot:0});
 assert.doesNotMatch(html,/rd-winning|rd-key|rd-dora|供託/);
 assert.match(html,/1,600/);
});
test('optional katakana readings are shown only for provided labels',()=>{
 const html=make({rows:[['対々和',1000,'トイトイホー'],['ドラ×2',600]]});
 assert.match(html,/対々和 <small class="rd-reading">トイトイホー<\/small>/);
 assert.doesNotMatch(html,/ドラ×2 <small/);
});

test('ura-dora indicator is optional and tile ID zero is valid',()=>{
 const html=make({uraDora:0});
 assert.match(html,/rd-dora-pair/);assert.match(html,/ドラ牌<\/span><i data-id="3"/);assert.match(html,/裏ドラ牌<\/span><i data-id="0"/);
 assert.doesNotMatch(make({uraDora:null}),/裏ドラ牌|rd-dora-pair/);
});

test('single-winner art grows responsively without reducing the hand or score type sizes',()=>{
 const css=fs.readFileSync(new URL('../games/bodojan/result-detail.css',import.meta.url),'utf8');
 assert.match(css,/--rd-hero-size:clamp\(78px,min\(31vmin,18vh\),170px\)/);
 assert.match(css,/grid-template-columns:var\(--rd-hero-size\) minmax\(0,1fr\)/);
 assert.match(css,/height:clamp\(96px,42vh,255px\)/);
 assert.match(css,/max-height:300px\)\{\s*\.result-details:not\(\.rd-multi\) \.rd-card:has\(\.rd-breakdown dl>div:nth-child\(7\)\)/);
 assert.match(css,/\.rd-person \.heroavatar img\{display:block;[^}]*object-fit:contain/);
});


test('other fulfilled roles are visibly reference-only; no additional score rows or amount changes',()=>{
 const short=make({secondaryRoles:['役A','役B','役A']});
 assert.match(short,/参考役（加点なし）/);
 assert.match(short,/役A・役B/);
 assert.doesNotMatch(short,/<dt>役A|<dt>役B/);
 assert.match(short,/3,600/);
 const long=make({secondaryRoles:['役A','役B','<役C>','役D']});
 assert.match(long,/<details class="rd-secondary rd-secondary-more"/);
 assert.match(long,/参考役 4件（加点なし）/);
 assert.match(long,/<li>&lt;役C&gt;<\/li>/);
 assert.doesNotMatch(long,/<dt>役A/);
 assert.match(long,/3,600/);
 assert.doesNotMatch(make(),/rd-secondary|参考役/); // Plus remains unchanged unless explicitly supplied
});
