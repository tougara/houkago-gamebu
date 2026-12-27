/* Shared Plus reference screens. No game or scoring state is changed here. */
(function(){
'use strict';
const numbers=['123456789','123456789','123456789'],suits=['萬','筒','索'],honors=['東','南','西','北','白','發','中'];
// Index 0 is the practice-only basic form. The next 17 definitions follow
// the Plus-derived DX engine's bonusDefs order, so candidate examples match.
const demo=[[0,1,2],[9,10,11],[18,19,20],[27,27]];
const roles=[
 ['基本の和了',1,'面子3組と雀頭1組。練習設定のみ、成立した役がない場合に1翻として扱います。',demo,'base'],
 ['トイトイ',2,'刻子を3組。鳴いても成立。',[[0,0,0],[9,9,9],[18,18,18],[27,27]],'2'],
 ['チンイツ',6,'数字牌1色のみ。鳴くと5翻。',[[0,1,2],[3,4,5],[6,7,8],[2,2]],'6'],
 ['三色同順',2,'3色に同じ数字の順子をそろえる。鳴くと1翻。',[[1,2,3],[10,11,12],[19,20,21],[27,27]],'2'],
 ['三色同刻',2,'3色に同じ数字の刻子をそろえる。鳴いても成立。',[[1,1,1],[10,10,10],[19,19,19],[27,27]],'2'],
 ['タンヤオ(中の数字)',1,'11枚すべて2〜8の数字牌。鳴いても成立（食いタンあり）。',[[1,2,3],[10,11,12],[21,22,23],[4,4]],'1'],
 ['ヤクハイ',1,'白・發・中、場風・自風の刻子1組ごとに1翻。場風と自風が同じなら2翻。',[[31,31,31],[0,1,2],[9,10,11],[18,18]],'1'],
 ['ホンイツ',3,'数字牌1色と字牌の両方を含む。鳴くと2翻。',[[0,1,2],[3,4,5],[27,27,27],[6,6]],'3'],
 ['イーペーコー',1,'門前で同じ色・同じ数字の順子2組。',[[1,2,3],[1,2,3],[18,19,20],[27,27]],'1'],
 ['ダイサンゲン',13,'白・發・中をすべて刻子にする。役満。',[[31,31,31],[32,32,32],[33,33,33],[0,0]],'yakuman'],
 ['チャンタ',2,'3組と雀頭のすべてに1・9・字牌を含む。順子と字牌あり。鳴くと1翻。',[[0,1,2],[15,16,17],[27,27,27],[31,31]],'2'],
 ['ジュンチャン',3,'すべての組と雀頭に1・9を含み、字牌なしで順子あり。鳴くと2翻。',[[0,1,2],[15,16,17],[18,18,18],[8,8]],'3'],
 ['ホンロウトウ',2,'11枚すべて1・9または字牌で、端数字と字牌の両方を含む。',[[0,0,0],[8,8,8],[27,27,27],[31,31]],'2'],
 ['イッツー',2,'同じ色の123・456・789をそろえる。鳴くと1翻。',[[0,1,2],[3,4,5],[6,7,8],[27,27]],'2'],
 ['ピンフ',1,'門前の順子3組＋役牌でない雀頭＋両面待ち。',[[1,2,3],[10,11,12],[21,22,23],[4,4]],'1'],
 ['サンアンコー',2,'3組とも暗刻。3組が暗刻の状態でツモ、または雀頭のロンで成立。',[[2,2,2],[10,10,10],[19,19,19],[4,4]],'2'],
 ['ショウサンゲン',2,'白・發・中のうち2種が刻子、残りが雀頭。役牌も加算。',[[31,31,31],[32,32,32],[0,1,2],[33,33]],'2'],
 ['チンロウトウ',13,'11枚すべて1・9のみ。役満。',[[0,0,0],[8,8,8],[9,9,9],[17,17]],'yakuman'],
 ['リーチ',1,'門前でテンパイを宣言。1,000点を供託。',demo,'1'],
 ['門前ツモ',1,'鳴かずに自分で引いた牌で和了。',demo,'1'],
 ['一発',1,'リーチから次の自分の打牌までに、鳴きが入らず和了。',demo,'1'],
 ['海底',1,'最後のツモで和了。',demo,'1'],
 ['河底',1,'最後の捨て牌でロン和了。',demo,'1'],
 ['ドラ',1,'表示牌の次の種類がドラ。和了時に1枚1翻。役にはなりません。',demo,'dora'],
 ['裏ドラ',1,'リーチ和了で公開される裏ドラ表示牌の次の牌。1枚1翻。通常ドラと重複します。役ではありません。',demo,'dora'],
 ['赤ドラ',1,'各色の5が通常3枚＋赤1枚。赤ドラは各1翻、通常ドラ・裏ドラと重複。役にはなりません。',[[2,3,34],[11,12,35],[18,19,20],[27,27]],'dora']
];
// Readings and labels are display-only; score identifiers stay unchanged.
const readings={'基本の和了':'キホンノホーラ','対々和':'トイトイホー','一色揃え':'イッショクゾロエ','二色同順':'ニショクドウジュン','二色同刻':'ニショクドウコウ','中の数字':'ナカノスウジ','キャラ刻子':'キャラコーツ','門前ツモ':'メンゼンツモ','混一色':'ホンイーソー','一盃口':'イーペーコー','一発':'イッパツ','海底':'ハイテイ','河底':'ホウテイ','裏ドラ':'ウラドラ'};
function roleReading(name){return readings[String(name).replace(/×\d+$/,'')]||''}
// The scoring keys remain stable across CPU/online and older saved rounds.
// Long learning labels, short in-game labels and formal names share one source.
const roleAliases={'サンショクドウジュン':'三色同順','サンショクドウコウ':'三色同刻','役牌':'ヤクハイ','メンゼンツモ':'門前ツモ','イッパツ':'一発','中の数字':'タンヤオ(中の数字)','対々和':'トイトイ','混一色':'ホンイツ','一盃口':'イーペーコー'};
const rolePresentation={
 '三色同順':['サンショクドウジュン','サンショクドウジュン','三色同順'],
 '三色同刻':['サンショクドウコウ','サンショクドウコウ','三色同刻'],
 'ヤクハイ':['ヤクハイ','ヤクハイ','役牌'],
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
 "イッツー":["イッツー","イッツー","一気通貫"],
 "ピンフ":["ピンフ","ピンフ","平和"],
 "サンアンコー":["サンアンコー","サンアンコー","三暗刻"],
 "ショウサンゲン":["ショウサンゲン","ショウサンゲン","小三元"],"ダイサンゲン":["ダイサンゲン","ダイサンゲン","大三元"],
 "チンロウトウ":["チンロウトウ","チンロウトウ","清老頭"],
 'チンイツ':['チンイツ(一色揃え)','チンイツ','清一色'],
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
const resultShapePriority=['ダイサンゲン','チンロウトウ','ショウサンゲン','ホンロウトウ','イッツー','ジュンチャン','サンアンコー','チャンタ','ピンフ','イーペーコー','三色同刻','チンイツ','三色同順','トイトイ','ホンイツ','ヤクハイ','タンヤオ(中の数字)'];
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
function scoringRoles(){return roles.map(r=>r.slice())}
const themeOptions={tileColor:[['ivory','アイボリー'],['silver','シルバー'],['gold','ゴールド'],['dark','ダーク']],tilePattern:[['plain','無地'],['line','斜線'],['dots','ドット']],boardColor:[['green','緑'],['blue','青'],['red','赤'],['black','黒']],boardPattern:[['plain','無地'],['line','斜線'],['grid','格子'],['dots','ドット']]};
const themeLabels={tileColor:'牌の裏面色',tilePattern:'牌の裏面柄',boardColor:'卓の色',boardPattern:'卓の柄'};
const tileColors={ivory:'#e4d7b6',silver:'#b9c7d0',gold:'#d6ae61',dark:'#46565e'},boardColors={green:'#397264',blue:'#416f96',red:'#925759',black:'#505961'};
const fmt=n=>Number(n).toLocaleString('ja-JP');
const refBaseTile=t=>Number.isInteger(t)&&t>=34&&t<=36?4+(t-34)*9:t;
function tile(t,picks,highlight=false){
 const red=t>=34&&t<=36,base=refBaseTile(t),honor=base>=27,i=honor?base-24:Math.floor(base/9),n=picks[i],number=honor?honors[base-27]:numbers[i][base%9],name=NAMES[n]+' '+number+(honor?'':suits[i])+(red?'（赤ドラ）':'');
 return '<span class="pr-tile'+(honor?' pr-dx-honor':'')+(isPlusHead(n)?' pr-head-art':'')+(highlight||red?' pr-dora':'')+'" data-tile="'+t+'" data-suit="'+i+'" aria-label="'+name+'" title="'+name+'" style="--pr-color:'+COLORS[C[n]]+';--pr-art:url(&quot;'+ART[n]+'&quot;)"><span class="pr-face" data-mahjong-face="'+(window.MahjongDisplay?.face(i,honor?0:base%9+1,honor,red)||'')+'"><i class="pr-art"></i><b class="pr-number'+(red?' pr-aka':'')+'">'+number+(honor?'':'<small class="pr-suit">'+suits[i]+'</small>')+'</b></span></span>';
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
 ['first','まず覚える役',['基本の和了','リーチ','門前ツモ','一発','タンヤオ(中の数字)','ヤクハイ','トイトイ','ドラ','裏ドラ','赤ドラ']],
 ['next','慣れたら狙う役',['ホンイツ','チンイツ','三色同順','ピンフ','チャンタ','イーペーコー']],
 ['rare','レア役',['三色同刻','ジュンチャン','ホンロウトウ','イッツー','サンアンコー','ショウサンゲン','チンロウトウ','ダイサンゲン','海底','河底']]
];
function roleLevel(name){return learningGroups.find(g=>g[2].includes(name))}
function roleLevelPicker(level,table){
 const groups=[['all','すべての役'],...learningGroups.map(([id,label])=>[id,label])];
 return '<label class="pr-level-picker"><span>覚える目安</span><select aria-label="役の学習分類" data-pr-level-select onchange="openPlusReference(\'roles\',this.value===\'all\'?\'all\':this.value+\'|all\')">'+groups.map(([id,label])=>'<option value="'+id+'"'+(level===id?' selected':'')+'>'+label+'（'+(id==='all'?table.length:table.filter(r=>roleLevel(r[0])?.[0]===id).length)+'）</option>').join('')+'</select></label>';
}
function roleList(picks,tab='all'){
 let level='all';if(typeof tab==='string'&&tab.includes('|')){const [id,score]=tab.split('|');if(learningGroups.some(g=>g[0]===id))level=id;tab=score||'all'}
 const section=r=>r[4]==='base'?0:r[4]==='dora'?2:1;
 const allTable=scoringRoles().sort((a,b)=>section(a)-section(b)||b[1]-a[1]),table=level==='all'?allTable:allTable.filter(r=>roleLevel(r[0])?.[0]===level);
 const values=[...new Set(table.filter(r=>r[4]!=='base'&&r[4]!=='dora'&&r[4]!=='yakuman').map(r=>r[1]))].sort((a,b)=>b-a);
 const roleTabs=[['all','すべて'],...(table.some(r=>r[4]==='base')?[['base','練習']]:[]),...(table.some(r=>r[4]==='yakuman')?[['yakuman','役満']]:[]),...values.map(n=>[String(n),n+'翻']),...(table.some(r=>r[4]==='dora')?[['dora','ドラ3種']]:[])];
 if(!roleTabs.some(([id])=>id===tab))tab='all';
 const items=table.filter(r=>tab==='all'||r[4]===tab).map(([name,n,desc,gs,k])=>card('<span>'+roleNameMarkup(name)+(roleLevel(name)?'<span class="pr-role-level" data-pr-level="'+roleLevel(name)[0]+'">'+(k==='dora'?'ボーナス牌':roleLevel(name)[1])+'</span>':'')+'</span><strong>'+(k==='yakuman'?'役満':(k==='dora'?'1枚 ＋':'')+n+'翻')+'</strong>','<p>'+desc+'</p>'+grouped(gs,picks,k==='dora'&&name!=='赤ドラ'?27:-1)+(name==='赤ドラ'?'<p class="pr-note">この例は赤5が2枚。＋2翻。</p>':k==='dora'?'<p class="pr-note">この例は東が2枚。東がドラなら＋2翻。</p>':''))).join('');
 return '<div class="pr-screen">'+head('役一覧')+'<p class="pr-lead">3面子＋雀頭。役の翻数を合計し、30符固定で和了点を計算。ドラ3種は役ではありません。</p><div class="pr-role-filters">'+roleLevelPicker(level,allTable)+tabs('roles',roleTabs,tab,level)+'</div><div class="pr-scroll" role="region" aria-label="説明・一覧" tabindex="0">'+items+'</div></div>';
}
function rules(picks,tab='play',settings={dealerBonus:true,honbaBonus:true}){
 if(!ruleTabs.some(([id])=>id===tab))tab='play';
 let content='';
 if(tab==='play')content=[
 card('11枚で和了しよう！','<p>面子（メンツ）3組と雀頭（ジャントウ）1組をそろえます。</p>'+grouped(demo,picks,-1,true)+'<p>同じ色の数字が3枚連続した組を順子（シュンツ）、同じ牌3枚を刻子（コーツ）、同じ牌2枚を対子（トイツ）と呼びます。字牌は刻子・対子に使えます。</p>'),
 card('1　牌を引く（ツモ）','<p>配牌は10枚。自分の番で1枚引いて11枚になります。</p><div class="pr-equation">10枚 ＋ 1枚 ＝ 11枚</div>'+flat(demo.flat(),picks)),
 card('2　いらない牌を捨てる','<p>牌を2回タップ、または上へスワイプして1枚捨てます。鳴いた組を含めて10枚に戻り、次の人の番です。</p>'),
 card('3　ポンする','<p>他家の捨て牌と同じ牌を2枚持っているとポンできます。ポンすると刻子を作り、1枚捨てます。リーチや門前限定の役は成立しなくなります。役を残せるか考えてポンしましょう。</p>'+grouped([[31,31,31]],picks,-1,true)+'<p>チー・カンは今後の拡張予定です。</p>'),
 card('4　和了する','<div class="pr-pair"><div><b>ツモ</b><p>自分で引いて完成</p></div><div><b>ロン</b><p>他の人の捨て牌で完成</p></div></div><p>標準は役が1つ以上必要です。ドラ・裏ドラ・赤ドラは役に含めません。練習設定では役がない形でも基本1翻として和了できます。</p>')
 ].join('');
 if(tab==='roles')content=[
 card('牌の種類','<p>数字牌3色・各1〜9（各36枚）、字牌は東南西北・白發中（各4枚）。34種類136枚です。王牌14枚を取り分けます。</p>'+flat([0,9,18,27,28,29,30,31,32,33],picks)+action('inventory','牌一覧・枚数を確認')),
 card('役・場風・自風','<p>成立した役の翻数を合計します。白發中の刻子・場風と同じ風牌の刻子・自風と同じ風牌の刻子は役牌です。場風と自風が重なれば2翻。複数の役が重なることもあります。</p>'+grouped([[31,31,31],[0,1,2],[9,10,11],[18,18]],picks)+action('roles','役一覧を見る','all')),
 card('ドラ・裏ドラ','<p>ドラ表示牌の次の牌がドラ。数字9→1、北→東、中→白になります。1枚につき1翻、リーチ和了時に裏ドラも加算されます。ドラは役ではありません。</p>'+flat([3,4],picks,4)),
 card('赤ドラ','<p>各色の5のうち1枚が赤5。3枚の赤5は通常5と同じ種類として組・待ち・フリテンを判定し、和了時に1枚につき1翻を追加。通常ドラ・裏ドラと重なる場合はそれぞれ加算します。</p>'+flat([34,35,36],picks)),
 card('最後の牌','<p>山の最後のツモはハイテイ、最後の捨て牌のロンはホウテイ。いずれも1翻です。</p>')
 ].join('');
 if(tab==='reach')content=[
 card('リーチ','<p>門前テンパイ・持ち点1,000点以上・山4枚以上で宣言できます。1,000点を供託し、以降は引いた牌を捨てます。リーチ1翻、鳴きが入らず次の打牌までに和了すると一発1翻。リーチ和了で裏ドラを公開します。</p>'+flat([0,1,2,9,10,11,18,19,20,27],picks)+'<div class="pr-equation">あと1枚：東</div>'+flat([27],picks)),
 card('待ち牌・自動和了','<p>テンパイ表示、テンパイを維持できる打牌、待ち牌と残り枚数、役候補を表示します。手牌を1回タップすると河や鳴きの同種牌も強調します。自動和了ONではロン・ツモを自動で行います。</p>'),
 card('フリテン','<p>あり設定では自分の河に待ち牌があるとロンできません。ロンを見送ると次のツモまで（リーチ中は局終了まで）ロン不可。ツモは可能です。複数ロンは対局設定で選べます。</p>')
 ].join('');
 if(tab==='points')content=[
 card('翻と得点（30符固定）','<p>25,000点からスタート。符計算は30符で固定し、翻数から和了点を計算します。</p><div class="pr-equation">子のロン：1翻 1,000 ／ 2翻 2,000 ／ 3翻 3,900 ／ 4翻 7,700</div><p>満貫8,000点、跳満12,000点、倍満16,000点、三倍満24,000点、役満32,000点。親は約1.5倍。本場と供託は別加算。</p>'),
 card('親・本場・連荘','<p>親が和了するか、流局時に親がテンパイしていると連荘します。子の和了で本場をリセット。親倍率と本場ボーナスは設定から変更できます。</p>'),
 card('対局の終了','<p>1局勝負、東風戦、半荘戦。誰かの得点がマイナスになったときも終了します。0点は続行。オーラス親トップの連荘条件成立時は終了します。</p>'),
 card('CPU難易度・持ち時間','<p>やさしい・ふつう・むずかしいから選べます。初期の待ち時間は30秒＋予備20秒です。時間切れにより自動打牌・見送りとなります。</p>')
 ].join('');
 return '<div class="pr-screen">'+head('ルール')+tabs('rules',ruleTabs,tab)+'<div class="pr-scroll" role="region" aria-label="説明・一覧" tabindex="0">'+content+'</div></div>';
}
function inventory(picks,mode='types'){
 mode=mode==='all'?'all':'types';const types=34,total=136;
 const count=t=>'<div class="inventory-type-card">'+tile(t,picks)+'<b class="inventory-count">'+(t>=27?honors[t-27]+'　':'')+(t<27&&t%9===4?'通常3・赤1':'4枚')+'</b></div>';
 const family=(title,qty,body)=>'<section class="inventory-family"><h3 class="inventory-family-title"><span>'+title+'</span><small>'+qty+'枚</small></h3>'+body+'</section>';
 const controls='<div class="inventory-mode-controls" aria-label="表示方法">'+[['types','種類別'],['all','全'+total+'枚']].map(([id,label])=>'<button type="button" aria-pressed="'+(mode===id)+'" data-inventory-mode="'+id+'" onclick="openPlusReference(\'inventory\',\''+id+'\')">'+label+'</button>').join('')+'</div>';
 const numbersGrid=Array.from({length:3},(_,i)=>{
  const ts=Array.from({length:9},(_,j)=>i*9+j);
  return family(window.MahjongDisplay?.labels(NAMES[picks[i]]+'・'+suits[i]+'子',suits[i]+'子')||NAMES[picks[i]]+'・'+suits[i]+'子',36,mode==='types'?'<div class="inventory-type-grid inventory-number-types">'+ts.map(count).join('')+'</div>':'<div class="inventory-physical-grid inventory-physical-numbers">'+Array.from({length:4},(_,j)=>ts.map(t=>j===0&&t%9===4?34+i:t)).flat().map(t=>tile(t,picks)).join('')+'</div>');
 }).join('');
 const hs=Array.from({length:7},(_,i)=>27+i);
 const honorGrid=family('字牌（風牌・三元牌）',28,mode==='types'?'<div class="inventory-type-grid inventory-honor-types">'+hs.map(count).join('')+'</div>':'<div class="inventory-honor-physical">'+hs.map(t=>'<div class="inventory-honor-row"><strong>'+(window.MahjongDisplay?.labels(honors[t-27]+'・'+NAMES[picks[t-24]],honors[t-27])||honors[t-27]+'・'+NAMES[picks[t-24]])+'</strong><div class="inventory-physical-grid inventory-physical-honors">'+Array.from({length:4},()=>tile(t,picks)).join('')+'</div></div>').join('')+'</div>');
 return '<div class="pr-screen inventory-plus">'+head('牌一覧')+controls+'<p class="pr-lead">全34種類・136枚（各4枚・各色5の1枚は赤ドラ）</p><div class="pr-scroll inventory-scroll" role="region" aria-label="牌一覧" tabindex="0"><div class="inventory-families">'+numbersGrid+honorGrid+'</div></div></div>';
}
function themes(picks,theme){
 const sw=(k,v)=>k==='tileColor'?tileColors[v]:k==='boardColor'?boardColors[v]:'#598080';
 const controls=Object.entries(themeOptions).map(([k,opts])=>'<fieldset class="pr-theme-group"><legend>'+themeLabels[k]+'</legend><div style="--pr-options:'+opts.length+'">'+opts.map(([v,n])=>'<button type="button" aria-pressed="'+(theme[k]===v)+'" onclick="choosePlusTheme(\''+k+'\',\''+v+'\')"><i class="pr-swatch" data-pattern="'+v+'" style="--pr-swatch:'+sw(k,v)+'"></i>'+n+'</button>').join('')+'</div></fieldset>').join('');
 return '<div class="pr-screen">'+head('牌・卓デザイン')+'<div class="pr-scroll pr-theme-layout" role="region" aria-label="牌・卓の設定" tabindex="0"><div class="pr-theme-preview" data-pattern="'+theme.boardPattern+'" style="--pr-board:'+boardColors[theme.boardColor]+';--pr-back:'+tileColors[theme.tileColor]+'"><h3>プレビュー</h3>'+flat([0,9,18,27,28,29,30,31,32,33],picks)+'<div class="pr-backs">'+Array.from({length:3},()=>'<i data-pattern="'+theme.tilePattern+'"></i>').join('')+'</div><p>表面はキャラクター牌と麻雀牌で切り替えられます。色・柄の変更は牌の裏面と卓に反映されます。</p></div>'+(window.MahjongDisplay?.setting()||'')+controls+'</div></div>'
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
