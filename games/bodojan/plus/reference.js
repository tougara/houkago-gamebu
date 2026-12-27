/* Shared Plus reference screens. No game or scoring state is changed here. */
(function(){
'use strict';
const numbers=['1234567','一二三四五六七','①②③④⑤⑥⑦'];
const roles=[
 ['基本の和了',1000,'面子（3枚の組）2組と雀頭（同じ牌2枚）1組。通常はこれだけで和了できます（ポン後の役必須設定を除く）。',[ [0,1,2],[7,7,7],[21,21] ],'base'],
 ['トイトイ',2000,'同じ牌3枚の刻子が2組。数字牌・字牌どちらでも可。',[[0,0,0],[7,7,7],[21,21]],'2000'],
 ['一色揃え',2000,'雀頭も含めて、8枚すべてが同じ数字色。字牌は含めない。',[[0,1,2],[3,4,5],[6,6]],'2000'],
 ['二色同順',1500,'異なる数字色で、同じ数字の並びの順子を2組。ボド雀＋独自の役（麻雀では三色同順）。',[[1,2,3],[8,9,10],[21,21]],'1500'],
 ['二色同刻',2000,'異なる数字色で、同じ数字の刻子を2組。ボド雀＋独自の役（麻雀では三色同刻）。',[[1,1,1],[8,8,8],[21,21]],'2000'],
 ['タンヤオ(中の数字)',800,'雀頭も含めて、8枚すべてが2〜6の数字牌。',[[1,2,3],[10,11,12],[15,15]],'800'],
 ['キャラ刻子',800,'字牌（数字なしのキャラ牌）の刻子1組につき加点。2組なら＋1,600点。',[[21,21,21],[0,1,2],[7,7]],'800'],
 ['ホンイツ',1500,'数字牌1色と字牌だけで和了。数字牌と字牌の両方を含み、数字牌だけのチンイツとは重なりません。ポンしても成立。',[[0,1,2],[3,4,5],[21,21]],'1500'],
 ['イーペーコー',2000,'同じ数字色・同じ数字の順子を2組。ポンしていないときだけ成立。',[[1,2,3],[1,2,3],[21,21]],'2000'],
 ['スートイツ',1000,'四対子。異なる4種類の同じ牌2枚組を4組、ポンせずにそろえる。4枚同じ牌は2組として数えません。面子役とは重複せず、タンヤオ・ホンイツなどと複合できます。',[[0,0],[9,9],[18,18],[21,21]],'1000'],
 ["チャンタ",1000,"面子2組と雀頭のすべてに1・7・キャラ牌のどれかを含む。順子とキャラ牌を含む。ポン可。",[[0,1,2],[11,12,13],[21,21]],"1000"],
 ["ジュンチャン",1500,"面子2組と雀頭のすべてに1か7を含む。順子が必要で、キャラ牌なし。ポン可。チャンタとは重複しない。",[[0,1,2],[11,12,13],[14,14]],"1500"],
 ["ホンロウトウ",2000,"全8枚が1・7・キャラ牌だけで、端数字とキャラ牌の両方を含む。スートイツ・ポンも可。チンロウトウ・ショウサンゲンとは重複しない。",[[0,0,0],[21,21,21],[6,6]],"2000"],
 ["ミニイッツー",1500,"同じ数字色の1〜7をすべて揃え、そのうち1・4・7のどれか1枚を重ねて2順子と雀頭を作る。麻雀の一気通貫の8枚版。",[[0,1,2],[3,4,5],[6,6]],"1500"],
 ["ピンフ",500,"ポンなし。2組とも順子、雀頭は数字牌。最後は両面待ちで和了（例：2・3の待ちに1または4）。",[[1,2,3],[10,11,12],[4,4]],"500"],
 ["リャンアンコー",1500,"ポンなしで刻子2組。ツモ和了、または刻子が完成済みで雀頭をロンして和了。ロンで最後の刻子を作ると成立しない。",[[2,2,2],[10,10,10],[4,4]],"1500"],
 ["ショウサンゲン",3000,"異なるキャラ牌3種類を3枚・3枚・2枚で揃える。ポン可。麻雀の小三元の8枚版。",[[21,21,21],[22,22,22],[23,23]],"3000"],
 ["チンロウトウ",4000,"全8枚が数字の1か7だけ。キャラ牌なし。スートイツ・ポンも可。ホンロウトウとは重複しない。",[[0,0,0],[7,7,7],[6,6]],"4000"],
 ['リーチ',1000,'ポンしていない状態であと1枚で和了できる形を残して宣言。1,000点を供託。',[[0,1,2],[7,8,9],[21,21]],'1000'],
 ['門前ツモ',500,'ポンせず、自分で引いた牌で和了。',[[0,1,2],[7,8,9],[21,21]],'500'],
 ['一発',500,'リーチ成立後、次の自分の打牌までにロン・ツモで和了。途中で誰かがポンするとイッパツは消えます。',[[0,1,2],[7,8,9],[21,21]],'500'],
 ['海底',1000,'山に残った最後の1枚を自分で引き、ツモで和了。ポンしていても成立。',[[0,1,2],[7,8,9],[21,21]],'1000'],
 ['河底',1000,'山が空になったあとの最後の捨て牌でロン和了。ポンしていても成立。',[[0,1,2],[7,8,9],[21,21]],'1000'],
 ['ドラ',500,'役ではなく加点。和了した8枚（ポンした牌を含む）の中のドラと同じ牌1枚につき＋500点。',[[0,1,2],[7,8,9],[21,21]],'dora'],
 ['裏ドラ',500,'リーチして和了したときだけ公開される加点用の牌。和了した8枚のうち裏ドラと同じ牌1枚につき＋500点。通常のドラと同じ牌なら両方加点。役ではありません。',[[0,1,2],[7,8,9],[21,21]],'dora'],
 ['赤ドラ',500,'各数字色の5のうち1枚は赤ドラ。通常の5と同じ牌として組になり、和了時に1枚＋500点。ドラ・裏ドラとも重複加点。役ではありません。',[[2,3,25],[9,10,26],[21,21]],'dora']
];
// Readings and labels are display-only; score identifiers stay unchanged.
const readings={'基本の和了':'キホンノホーラ','対々和':'トイトイホー','一色揃え':'イッショクゾロエ','二色同順':'ニショクドウジュン','二色同刻':'ニショクドウコウ','中の数字':'ナカノスウジ','キャラ刻子':'キャラコーツ','門前ツモ':'メンゼンツモ','混一色':'ホンイーソー','一盃口':'イーペーコー','一発':'イッパツ','海底':'ハイテイ','河底':'ホウテイ','裏ドラ':'ウラドラ'};
function roleReading(name){return readings[String(name).replace(/×\d+$/,'')]||''}
// The scoring keys remain stable across CPU/online and older saved rounds.
// Long learning labels, short in-game labels and formal names share one source.
const roleAliases={'ニショクドウジュン':'二色同順','ニショクドウコウ':'二色同刻','キャラコーツ':'キャラ刻子','メンゼンツモ':'門前ツモ','イッパツ':'一発','中の数字':'タンヤオ(中の数字)','対々和':'トイトイ','混一色':'ホンイツ','一盃口':'イーペーコー'};
const rolePresentation={
 '二色同順':['ニショクドウジュン','ニショクドウジュン','二色同順'],
 '二色同刻':['ニショクドウコウ','ニショクドウコウ','二色同刻'],
 'キャラ刻子':['キャラコーツ','キャラコーツ','キャラ刻子'],
 '門前ツモ':['メンゼンツモ','メンゼンツモ','門前ツモ'],
 '一発':['イッパツ','イッパツ','一発'],
 'タンヤオ(中の数字)':['タンヤオ(中の数字)','タンヤオ','断么九'],
 'トイトイ':['トイトイ','トイトイ','対々和'],
 'ホンイツ':['ホンイツ','ホンイツ','混一色'],
 'イーペーコー':['イーペーコー','イーペーコー','一盃口'],
 'スートイツ':['スートイツ','スートイツ','四対子'],
 "チャンタ":["チャンタ","チャンタ","混全帯么九"],
 "ジュンチャン":["ジュンチャン","ジュンチャン","純全帯么九"],
 "ホンロウトウ":["ホンロウトウ","ホンロウトウ","混老頭"],
 "ミニイッツー":["ミニイッツー","ミニイッツー","一気通貫（8枚版）"],
 "ピンフ":["ピンフ","ピンフ","平和"],
 "リャンアンコー":["リャンアンコー","リャンアンコー","二暗刻（8枚版）"],
 "ショウサンゲン":["ショウサンゲン","ショウサンゲン","小三元（8枚版）"],
 "チンロウトウ":["チンロウトウ","チンロウトウ","清老頭"],
 '一色揃え':['チンイツ(一色揃え)','チンイツ','清一色'],
 '海底':['ハイテイ(最後のツモ)','ハイテイ','海底摸月'],
 '河底':['ホウテイ(最後のロン)','ホウテイ','河底撈魚']
};
function roleParts(name){
 const raw=String(name),suffix=raw.match(/×\d+$/)?.[0]||'',base=suffix?raw.slice(0,-suffix.length):raw,key=Object.prototype.hasOwnProperty.call(roleAliases,base)?roleAliases[base]:base;
 return {key,suffix,presentation:Object.prototype.hasOwnProperty.call(rolePresentation,key)?rolePresentation[key]:null}
}
function roleKey(name){const {key,suffix}=roleParts(name);return key+suffix}
function roleLabel(name,compact=false){const {key,suffix,presentation}=roleParts(name);return (presentation?.[compact?1:0]||key)+suffix}
// Presentation order only: feature the hand's shape before situational bonuses.
const resultShapePriority=['チンロウトウ','ショウサンゲン','ホンロウトウ','ミニイッツー','ジュンチャン','リャンアンコー','チャンタ','ピンフ','スートイツ','イーペーコー','二色同刻','一色揃え','二色同順','トイトイ','ホンイツ','キャラ刻子','タンヤオ(中の数字)'];
function resultRoles(rows){
 const classified=rows.map((row,index)=>{
  const {key}=roleParts(row[0]),shape=resultShapePriority.indexOf(key);
  return {row,index,shape,group:shape>=0?0:key==='基本の和了'?2:key==='ドラ'||key==='裏ドラ'||key==='赤ドラ'?3:1}
 });
 // More valuable hand roles first. Distinctive shapes break equal-point ties;
 // the scoring rows themselves remain untouched, including the original amounts.
 return classified.sort((a,b)=>a.group-b.group||(a.group<2?b.row[1]-a.row[1]:0)||(a.group===0?a.shape-b.shape:0)||a.index-b.index).map(x=>x.row);
}
function roleResultReading(name){const {presentation}=roleParts(name);return presentation?(presentation[0].slice(presentation[1].length)|| (roleKey(name)==='スートイツ'?'（四対子）':'')):roleReading(roleKey(name))}
function roleNameMarkup(name){
 const {presentation}=roleParts(name),reading=presentation?.[2]||roleReading(roleKey(name));
 return roleLabel(name)+(reading?' <small class="plus-role-reading">'+reading+'</small>':'')
}
const examples=roles.slice(0,18).map(r=>r[3]);
const ruleTabs=[['play','遊び方'],['roles','役・ドラ'],['reach','リーチ'],['points','得点・進行']];
const legacyRolePoints={'タンヤオ(中の数字)':500,'トイトイ':1000,'一色揃え':1500,'二色同順':1000,'二色同刻':1500,'キャラ刻子':500,'ホンイツ':1000,'イーペーコー':1500,'海底':500,'河底':500};
const newRoles=new Set(["チャンタ","ジュンチャン","ホンロウトウ","ミニイッツー","ピンフ","リャンアンコー","ショウサンゲン","チンロウトウ"]);
function scoringRoles(scoreRules){return roles.filter(r=>(scoreRules>=13||r[0]!=='赤ドラ')&&(scoreRules>=7||r[0]!=='スートイツ')&&(scoreRules>=11||!newRoles.has(r[0]))).map(r=>{
 if(r[0]==='ドラ'||r[0]==='裏ドラ')return scoreRules>=12?r:[r[0],300,r[2].replace('＋500点','＋300点'),r[3],r[4]];
 if(r[0]==='基本の和了'&&scoreRules>=7)return [r[0],r[1],'面子（3枚の組）2組と雀頭（同じ牌2枚）1組、またはポンなしの異なる対子4組で和了。ポン後の役必須設定では、ポンした手に加点役が必要です。',r[3],r[4]];
 if(scoreRules>=9)return r;
 if(scoreRules===8)return r[0]==='タンヤオ(中の数字)'?[r[0],500,r[2],r[3],'500']:r;
 const [name,points,desc,groups,tab]=r,n=scoreRules===5&&['二色同刻','イーペーコー'].includes(name)?1000:legacyRolePoints[name]??points;
 return [name,n,name==='キャラ刻子'?desc.replace('1,600点','1,000点'):desc,groups,tab==='base'||tab==='dora'?tab:String(n)];
})}
const themeOptions={tileColor:[['ivory','アイボリー'],['silver','シルバー'],['gold','ゴールド'],['dark','ダーク']],tilePattern:[['plain','無地'],['line','斜線'],['dots','ドット']],boardColor:[['green','緑'],['blue','青'],['red','赤'],['black','黒']],boardPattern:[['plain','無地'],['line','斜線'],['grid','格子'],['dots','ドット']]};
const themeLabels={tileColor:'牌の裏面色',tilePattern:'牌の裏面柄',boardColor:'卓の色',boardPattern:'卓の柄'};
const tileColors={ivory:'#e4d7b6',silver:'#b9c7d0',gold:'#d6ae61',dark:'#46565e'},boardColors={green:'#397264',blue:'#416f96',red:'#925759',black:'#505961'};
const fmt=n=>Number(n).toLocaleString('ja-JP');
const refBaseTile=t=>Number.isInteger(t)&&t>=25&&t<=27?4+(t-25)*7:t;
function tile(t,picks,highlight=false){
 const red=t>=25&&t<=27,base=refBaseTile(t),honor=base>=21,s=honor?base-18:Math.floor(base/7),n=picks[s],number=honor?'':numbers[s][base%7],name=NAMES[n]+(honor?'（字牌）':' '+number)+(red?'（赤ドラ）':'');
 return '<span class="pr-tile'+(honor?' pr-honor':'')+(isPlusHead(n)?' pr-head-art':'')+(highlight||red?' pr-dora':'')+'" data-tile="'+t+'" data-suit="'+s+'" aria-label="'+name+'" title="'+name+'" style="--pr-color:'+COLORS[C[n]]+';--pr-art:url(&quot;'+ART[n]+'&quot;)"><span class="pr-face" data-mahjong-face="'+(window.MahjongDisplay?.face(s,base%7+1,honor,red)||"")+'"><i class="pr-art"></i>'+(honor?'':'<b class="pr-number'+(red?' pr-aka':'')+'">'+number+'</b>')+'</span></span>'
}
function flat(ts,picks,dora=-1){return '<div class="pr-tiles" style="--pr-count:'+ts.length+'">'+ts.map(t=>tile(t,picks,refBaseTile(t)===refBaseTile(dora))).join('')+'</div>'}
function grouped(gs,picks,dora=-1,labels=false){return '<div class="pr-groups" style="--pr-total:'+gs.flat().length+'">'+gs.map((g,i)=>'<div class="pr-group" style="--pr-length:'+g.length+'">'+flat(g,picks,dora)+(labels?'<small>'+(g.length===2?(gs.length===4?'対子':'雀頭'):refBaseTile(g[0])===refBaseTile(g[1])?'刻子':'順子')+'</small>':'')+'</div>').join('')+'</div>'}
function head(title,back='closePlusReference()'){return '<div class="pr-head"><h2 id="dialog-title">'+title+'</h2><button type="button" onclick="'+back+'">戻る</button></div>'}
function tabs(page,list,active,level='all'){return '<div class="pr-tabs" data-pr-count="'+list.length+'" role="tablist" aria-label="'+(page==='roles'?'役の加点':'ルールの項目')+'">'+list.map(([id,n])=>'<button type="button" role="tab" data-pr-tab="'+id+'" aria-selected="'+(active===id)+'" onclick="openPlusReference(\''+page+'\',\''+(level==='all'?id:level+'|'+id)+'\')">'+n+'</button>').join('')+'</div>'}
function card(title,html){return '<section class="pr-card"><h3>'+title+'</h3>'+html+'</section>'}
function action(page,label,arg=''){return '<button type="button" class="pr-link" onclick="openPlusReference(\''+page+'\',\''+arg+'\')">'+label+'</button>'}
// Learning order is a guide, not a scoring rule. Keep every legacy role
// available in exactly one category; dora remain bonuses, not qualifying yaku.
const learningGroups=[
 ['first','まず覚える役',['基本の和了','リーチ','門前ツモ','一発','タンヤオ(中の数字)','キャラ刻子','トイトイ','スートイツ','ドラ','裏ドラ','赤ドラ']],
 ['next','慣れたら狙う役',['ホンイツ','一色揃え','二色同順','ピンフ','チャンタ']],
 ['rare','レア役',['イーペーコー','二色同刻','ジュンチャン','ホンロウトウ','ミニイッツー','リャンアンコー','ショウサンゲン','チンロウトウ','海底','河底']]
];
function roleLevel(name){return learningGroups.find(g=>g[2].includes(name))}
function roleLevelPicker(level,table){
 const groups=[['all','すべての役'],...learningGroups.map(([id,label])=>[id,label])];
 return '<label class="pr-level-picker"><span>覚える目安</span><select aria-label="役の学習分類" data-pr-level-select onchange="openPlusReference(\'roles\',this.value===\'all\'?\'all\':this.value+\'|all\')">'+groups.map(([id,label])=>'<option value="'+id+'"'+(level===id?' selected':'')+'>'+label+'（'+(id==='all'?table.length:table.filter(r=>roleLevel(r[0])?.[0]===id).length)+'）</option>').join('')+'</select></label>';
}
function roleList(picks,tab='all',scoreRules=13){
 let level='all';if(typeof tab==='string'&&tab.includes('|')){const [id,score]=tab.split('|');if(learningGroups.some(g=>g[0]===id))level=id;tab=score||'all'}
 // The base payment is explained first; real bonuses descend by their
 // current value, and the per-tile dora bonuses remain separate at the end.
 const section=r=>r[4]==='base'?0:r[4]==='dora'?2:1;
 const allTable=scoringRoles(scoreRules).slice().sort((a,b)=>section(a)-section(b)||b[1]-a[1]);
 const table=level==='all'?allTable:allTable.filter(r=>roleLevel(r[0])?.[0]===level),values=[...new Set(table.filter(r=>r[4]!=='base'&&r[4]!=='dora').map(r=>r[1]))].sort((a,b)=>b-a);
 const roleTabs=[['all','すべて'],...(table.some(r=>r[4]==='base')?[['base','基本']]:[]),...values.map(n=>[String(n),'＋'+fmt(n)+'点']),...(table.some(r=>r[4]==='dora')?[['dora',scoreRules>=13?'ドラ3種':'ドラ・裏ドラ']]:[])];
 if(!roleTabs.some(([id])=>id===tab))tab='all';
 const items=table.filter(r=>tab==='all'||r[4]===tab).map(([name,n,desc,gs,k])=>card('<span>'+roleNameMarkup(name)+(roleLevel(name)?'<span class="pr-role-level" data-pr-level="'+roleLevel(name)[0]+'">'+(k==='dora'?'まず覚える加点':roleLevel(name)[1])+'</span>':'')+'</span><strong>'+(k==='base'?'':k==='dora'?'1枚 ＋':'＋')+fmt(n)+'点</strong>','<p>'+desc+'</p>'+grouped(gs,picks,k==='dora'&&name!=='赤ドラ'?21:-1)+(k==='dora'?'<p class="pr-note">'+(name==='赤ドラ'?'この例の赤5は2枚。':'この例の加点牌は字牌A。2枚あるので')+'＋'+fmt(n*2)+'点。</p>':['ピンフ','リャンアンコー'].includes(name)?'<p class="pr-note">'+(name==='ピンフ'?'この例では1組目の4で両面待ち和了。':'この例では雀頭の5でロン、またはツモで和了。')+'</p>':['リーチ','門前ツモ','一発','海底','河底'].includes(name)?'<p class="pr-note">完成形の一例。和了時の状況によって成立します。</p>':''))).join('');
 return '<div class="pr-screen">'+head('役一覧')+'<p class="pr-lead">基本1,000点＋'+(scoreRules>=11?22:scoreRules>=7?14:13)+'種類の加点役＋ドラ・裏ドラ'+(scoreRules>=13?'・赤ドラ':'')+'。同時に成立する役を加算します。</p>'+'<div class="pr-role-filters">'+roleLevelPicker(level,allTable)+tabs('roles',roleTabs,tab,level)+'</div><div class="pr-scroll" role="region" aria-label="説明・一覧" tabindex="0">'+items+'</div></div>'
}
function rules(picks,tab='play',settings={dealerBonus:true,honbaBonus:true},scoreRules=13){
 if(!ruleTabs.some(([id])=>id===tab))tab='play';
 let content='';
 if(tab==='play')content=[
 card('8枚で和了しよう！','<p>基本は面子（メンツ）を2組と雀頭（ジャントウ）を1組そろえる形です。</p>'+grouped([[0,1,2],[21,21,21],[14,14]],picks,-1,true)+'<p>同じ色の数字が3枚連続した組を順子（シュンツ）、同じ牌3枚を刻子（コーツ）、同じ牌2枚を対子（トイツ）と呼びます。面子2組の形で使う対子を雀頭と呼びます。字牌（キャラ牌）は刻子・対子に使えます。</p>'+(scoreRules>=7?'<p>もう一つの和了形はスートイツ（四対子）。異なる4種類の対子を4組そろえます。ポンなしで、同じ牌4枚を2対子とは数えません。</p>'+grouped([[0,0],[9,9],[18,18],[21,21]],picks,-1,true):'')),
 card('1　牌を引く（ツモ）','<p>最初の手牌は7枚。自分の番で1枚引いて8枚になります。</p><div class="pr-equation">7枚 ＋ 1枚 ＝ 8枚</div>'+flat([0,1,2,7,8,9,21,21],picks)),
 card('2　いらない牌を捨てる','<p>牌を2回タップ、または上へスワイプして1枚捨てます。ポンした組も含めて7枚の状態に戻り、次の人の番になります。</p>'),
 card('3　ポンする','<p>他の人が捨てた牌と同じ牌を手元に2枚持っているとき、ポンして刻子を作れます。ポンしたら1枚捨てます。組にした牌は変更できません。</p>'+grouped([[21,21,21]],picks,-1,true)+'<p>ポンは最大2組。ポンするとリーチ・メンゼンツモ'+(scoreRules>=7?'・スートイツ':'')+'など、ポンなしが条件の役は成立しません。役が不要な設定では形だけで和了できます。ロンが優先されます。最後の捨て牌はポンできません。チー・カンはありません。</p>'),
 card('4　和了する','<div class="pr-pair"><div><b>ツモ</b><p>自分で引いて完成</p></div><div><b>ロン</b><p>他の人が捨てた牌で完成</p></div></div><p>通常はポンしていても形がそろえば和了できます。対局設定の「ポン後の役」を必須にすると、ポン後はトイトイ・ホンイツ・タンヤオ(中の数字)・キャラコーツなどの加点役が1つ以上必要です。最後の牌のハイテイ・ホウテイも役になります。ドラ・裏ドラ'+(scoreRules>=13?'・赤ドラ':'')+'は役ではありません。ポンしていない手は、リーチや別の役がなくても形がそろえば和了できます。対局終了時に点数が最も高い人の勝ちです。</p>')
 ].join('');
 if(tab==='roles')content=[
 card('牌の種類','<p>数字牌は3色・各1〜7、字牌は'+(picks.length-3)+'種類。'+(picks.length+18)+'種類が各4枚、合計'+((picks.length+18)*4)+'枚です。同じ数字でも種類（萬子・筒子・索子、またはキャラの色）が違えば別の牌です。字牌は順子にできません。麻雀牌表示では数字3色を萬子・筒子・索子、字牌4種類を東・南・西・北に対応させます。表示を切り替えても8枚和了のルール・牌の種類・得点は同じです。</p>'+flat([0,7,14,...Array.from({length:picks.length-3},(_,i)=>21+i)],picks)+action('inventory','牌一覧・枚数を確認')),
 card('役を組み合わせる','<p>和了の基本点は1,000点。ポン後の役必須設定では、この基本点とドラだけでは和了できません。トイトイ、ホンイツ、イーペーコーなど、成立した役の点数を加算します。ハイテイ・ホウテイはポンしていても有効な役です。複数役が重なることもあります。'+(scoreRules>=7?'面子2組＋雀頭とスートイツの両方で解釈できる手は、高い方の点数を採用し、両方の形を一度には加算しません。':'')+(scoreRules>=11?'チャンタとジュンチャン、ホンロウトウとチンロウトウ・ショウサンゲンは重複加点しません。ピンフは両面待ち、リャンアンコーは刻子2組をポンせずに完成させることが条件です。':'')+'</p>'+grouped([[1,2,3],[8,9,10],[15,15]],picks)+'<p>役候補をタップすると、狙っている完成例を確認できます。待ち方や和了時の状況が条件の役は、形だけでは確定しません。</p>'+action('roles','役一覧を見る','all')),
 card('ドラ・裏ドラ','<p>毎局、ドラ牌と裏ドラ牌を山から1枚ずつ取り分けます。表示されたドラ牌と同じ牌1枚につき＋'+fmt(scoreRules>=12?500:300)+'点（ポンした牌も含む）。裏ドラはリーチして和了した人だけが対象で、同じ牌1枚につき別に＋'+fmt(scoreRules>=12?500:300)+'点。ドラと裏ドラが同じ牌なら両方加点されます。ドラ・裏ドラは役ではありません。</p>'+flat([21],picks,21)),
 ...(scoreRules>=13?[card('赤ドラ','<p>3種類の数字牌それぞれの5は4枚中1枚が赤色（計3枚）。牌の種類や合計枚数は変わりません。通常の5と同じ牌として順子・刻子・対子、待ち牌、フリテンを判定します。和了した8枚（ポンも含む）にある赤ドラ1枚につき＋500点。通常のドラや裏ドラと重なる場合もそれぞれ加点されます。赤ドラだけでは役必須条件を満たしません。</p>'+flat([25,26,27],picks))]:[]),
 card('最後の牌で和了','<p>山の最後の1枚をツモで和了するとハイテイ(最後のツモ)、山が空になったあとの最後の捨て牌をロンで和了するとホウテイ(最後のロン)。どちらも＋'+fmt(scoreRules>=8?1000:500)+'点で、ポン後の役必須設定でも有効です。最後の捨て牌はポンできません。</p>')
 ].join('');
 if(tab==='reach')content=[
 card('リーチ','<p>ポンせず、あと1枚で和了できる形（テンパイ）を残して宣言します。持ち点が1,000点以上、山の残りが4枚以上必要です。1,000点を卓に預け（供託）、以降は引いた牌を捨てます。和了時は＋1,000点。リーチ成立後、次の自分の打牌までに和了するとイッパツ（＋500点）。途中のポンでイッパツは消えます。リーチ和了時は裏ドラも公開されます。</p>'+flat([0,1,2,7,8,9,21],picks)+'<div class="pr-equation">あと1枚：字牌A</div>'+flat([21],picks)),
 card('待ち牌・自動和了','<p>テンパイになると表示が出ます。ポン後の役必須設定では、形の待ちはあるのに役がなければ「役なしテンパイ」、和了できない待ち牌には「役なし」と表示します。捨ててもテンパイを維持できる牌は明るい枠で表示します。牌を1回タップすると、その牌を捨てた場合の待ち牌を確認できます。また、河やポンの同じ牌も強調されます。待ち牌ボタンでは待ち牌と残り枚数を確認できます。自動和了ONならロン・ツモを自動で行います。</p>'),
 card('フリテン','<p>設定で「あり／なし」を選べます。ありの場合、自分が捨てた牌が現在の待ち牌に含まれると、どの待ち牌でもロンできません。役必須でも役なしの形の待ちを含めて判定します。ロンを見送ると次のツモまで（リーチ中はその局が終わるまで）ロンできません。ツモは可能です。</p><p>複数人がロンできるときは、設定で全員ロンまたは頭ハネ（捨てた人から手番順で最初の1人）になります。</p>')
 ].join('');
 if(tab==='points')content=[
 card('点数をもらう','<p>25,000点からスタート。ロンは捨てた人から、ツモは他の全員から受け取ります（支払う人ごとに100点単位で切り上げ）。親倍率なしではツモは均等払いです。リーチの供託は和了した人に渡ります。同時ロンの場合は手番順の最初の和了者に渡ります。</p>'),
 card('親・局・連荘','<p>親が和了するか、流局時に親がテンパイしていると連荘します。流局・連荘で本場が増え、子が和了すると0本場に戻ります。役必須設定でも流局時は形のテンパイを数えます。流局時の罰点はありません。</p>'),
 card('親倍率・本場ボーナス（選択）','<p>親の得点倍率：'+(settings.dealerBonus?'あり':'なし')+' ／ 本場の追加点：'+(settings.honbaBonus?'あり':'なし')+'（現在の設定）</p><p>親倍率ありでは、基本点・役・ドラなどを合計した和了点が親のとき1.5倍（100点単位で切り上げ）。子のツモは親が他の子の2倍を負担します。本場ボーナスありでは、ロンは1本場につき300点、ツモは他の各プレイヤーが100点ずつ支払います。初期設定は両方あり。入門向けには個別にオフにできます。</p>'),
 card('対局の終了','<p>1局勝負は1局、東風戦は親1周、半荘戦は親2周。'+(settings.negativeBust===false?'誰かが0点以下になったときも終了します。':'誰かの持ち点がマイナスになったときも終了します（0点は続行）。')+'最後の局で親が首位（同点含む）で連荘条件を満たした場合は終了。残った供託は首位に渡ります。</p>'),
 card('CPU難易度','<p>やさしい：初心者向け。CPUはロン・ツモを見送ることがあります。'+(scoreRules>=10?'山の残りが少なくなると和了を選びやすくなります。':'')+'ふつう：手の完成を優先して、基本的に和了の機会を逃しません。むずかしい：'+(scoreRules>=9?'見えている牌・待ちの残り枚数・役の得点を考え、リーチせずに和了を狙うダマテンも選びます。':'場に見えている牌も活用して判断します。')+'オンライン対局ではホストが選び、CPUのみの強さに影響します。</p>'),
 card('持ち時間','<p>対局設定で1手番の制限時間を選べます（初期設定は30秒＋予備20秒）。5〜30秒の場合は使い切りの予備20秒、60秒以上は予備なしです。時間切れでは自動で打牌・見送りになります。</p>')
 ].join('');
 return '<div class="pr-screen">'+head('ルール')+tabs('rules',ruleTabs,tab)+'<div class="pr-scroll" role="region" aria-label="説明・一覧" tabindex="0">'+content+'</div></div>'
}
function inventory(picks,mode='types',scoreRules=13){
 mode=mode==='all'?'all':'types';const types=picks.length+18,total=types*4;
 const count=t=>'<div class="inventory-type-card">'+tile(t,picks)+'<b class="inventory-count">'+(t>=21?(window.MahjongDisplay?.labels(NAMES[picks[t-18]],window.MahjongDisplay.label(t-18,0,true,false))||NAMES[picks[t-18]])+'　':'')+(scoreRules>=13&&t<21&&t%7===4?'通常3・赤1':'4枚')+'</b></div>';
 const family=(title,qty,body)=>'<section class="inventory-family"><h3 class="inventory-family-title"><span>'+title+'</span><small>'+qty+'枚</small></h3>'+body+'</section>';
 const controls='<div class="inventory-mode-controls" aria-label="表示方法">'+[['types','種類別'],['all','全'+total+'枚']].map(([id,label])=>'<button type="button" aria-pressed="'+(mode===id)+'" data-inventory-mode="'+id+'" onclick="openPlusReference(\'inventory\',\''+id+'\')">'+label+'</button>').join('')+'</div>';
 const numbersGrid=Array.from({length:3},(_,i)=>{
  const ts=Array.from({length:7},(_,j)=>i*7+j);
  return family(NAMES[picks[i]]+'・'+(window.MahjongDisplay?.labels(['数字','漢数字','丸数字'][i],['萬子','筒子','索子'][i])||['数字','漢数字','丸数字'][i]),28,mode==='types'?'<div class="inventory-type-grid inventory-number-types">'+ts.map(count).join('')+'</div>':'<div class="inventory-physical-grid inventory-physical-numbers">'+Array.from({length:4},(_,j)=>ts.map(t=>scoreRules>=13&&j===0&&t%7===4?25+i:t)).flat().map(t=>tile(t,picks)).join('')+'</div>');
 }).join('');
 const honors=Array.from({length:picks.length-3},(_,i)=>21+i);
 const honorGrid=family('キャラ牌（字牌）',honors.length*4,mode==='types'?'<div class="inventory-type-grid inventory-honor-types">'+honors.map(count).join('')+'</div>':'<div class="inventory-honor-physical">'+honors.map(t=>'<div class="inventory-honor-row"><strong>'+(window.MahjongDisplay?.labels(NAMES[picks[t-18]],window.MahjongDisplay.label(t-18,0,true,false))||NAMES[picks[t-18]])+'</strong><div class="inventory-physical-grid inventory-physical-honors">'+Array.from({length:4},()=>tile(t,picks)).join('')+'</div></div>').join('')+'</div>');
 return '<div class="pr-screen inventory-plus">'+head('牌一覧')+controls+'<p class="pr-lead">全'+types+'種類・'+total+'枚（各4枚'+(scoreRules>=13?'・各色5の1枚は赤ドラ':'')+'）</p><div class="pr-scroll inventory-scroll" role="region" aria-label="牌一覧" tabindex="0"><div class="inventory-families">'+numbersGrid+honorGrid+'</div></div></div>';
}
function themes(picks,theme){
 const sw=(k,v)=>k==='tileColor'?tileColors[v]:k==='boardColor'?boardColors[v]:'#598080';
 const controls=Object.entries(themeOptions).map(([k,opts])=>'<fieldset class="pr-theme-group"><legend>'+themeLabels[k]+'</legend><div style="--pr-options:'+opts.length+'">'+opts.map(([v,n])=>'<button type="button" aria-pressed="'+(theme[k]===v)+'" onclick="choosePlusTheme(\''+k+'\',\''+v+'\')"><i class="pr-swatch" data-pattern="'+v+'" style="--pr-swatch:'+sw(k,v)+'"></i>'+n+'</button>').join('')+'</div></fieldset>').join('');
 return '<div class="pr-screen">'+head('牌・卓デザイン')+'<div class="pr-scroll pr-theme-layout" role="region" aria-label="牌・卓の設定" tabindex="0"><div class="pr-theme-preview" data-pattern="'+theme.boardPattern+'" style="--pr-board:'+boardColors[theme.boardColor]+';--pr-back:'+tileColors[theme.tileColor]+'"><h3>プレビュー</h3>'+flat([0,7,14,...Array.from({length:picks.length-3},(_,i)=>21+i)],picks)+'<div class="pr-backs">'+Array.from({length:3},()=>'<i data-pattern="'+theme.tilePattern+'"></i>').join('')+'</div><p>表面はキャラ牌・麻雀牌を切替できます。色・柄の変更は牌の裏面と卓に反映されます。</p></div>'+(window.MahjongDisplay?.setting()||'')+controls+'</div></div>'
}
function updateTab(root,page,html){
 const current=root.querySelector('.pr-tabs'),scroll=root.querySelector('.pr-scroll');
 if(!current||!scroll||current.getAttribute('aria-label')!==(page==='roles'?'役の加点':'ルールの項目'))return false;
 const fresh=document.createElement('template');fresh.innerHTML=html;
 const next=fresh.content.querySelector('.pr-scroll'),active=fresh.content.querySelector('[data-pr-tab][aria-selected="true"]');
 if(!next||!active)return false;
 if(page==='roles'){
  const controls=root.querySelector('.pr-role-filters'),nextControls=fresh.content.querySelector('.pr-role-filters');
  if(!controls||!nextControls)return false;
  const focus=document.activeElement,levelFocused=focus?.matches?.('[data-pr-level-select]'),tabFocus=focus?.dataset?.prTab;
  controls.replaceWith(nextControls);
  if(levelFocused)nextControls.querySelector('[data-pr-level-select]')?.focus({preventScroll:true});
  else if(tabFocus)nextControls.querySelector('[data-pr-tab][aria-selected="true"]')?.focus({preventScroll:true});
 }else current.querySelectorAll('[data-pr-tab]').forEach(b=>b.setAttribute('aria-selected',String(b.dataset.prTab===active.dataset.prTab)));
 scroll.innerHTML=next.innerHTML;scroll.scrollTop=0;return true;
}
window.PlusReference={roles,examples,roleReading,roleKey,roleLabel,resultRoles,roleResultReading,roleNameMarkup,themeOptions,tile,grouped,roleList,rules,inventory,themes,updateTab};
})();
