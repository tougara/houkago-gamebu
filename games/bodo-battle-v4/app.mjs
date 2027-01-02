import {CARDS,TYPES,SUPPORTS,FORMATS,MATCH_PATTERNS,DRAFT_PATTERN,createGame,applyAction,viewFor,chooseCpu} from './engine.mjs?v=moe7trump3';
import {classifyHighlight,abilityEffect,supportEffect,verdictEffect} from './presentation.mjs?v=27';
import {characterFx,supportFx,vectorMarkup} from './effects.mjs?v=27';
import {getGameSEContext,unlockGameSE,playGameSE as rawGameSE,playSignatureSE as rawSignatureSE,stopGameSE,getSeVolume,setSeVolume,isSeMuted,setSeMuted} from './sound.mjs?v=2';
import {createBgm,bgmTrack} from './bgm.mjs?v=2';
import {createTitleGate,isTitleEntry} from './title-gate.mjs?v=1';
function bootstrap(){
'use strict';
 const bgm=createBgm({contextFactory:getGameSEContext});
 const prominent=new Set(['start','reveal','hit','round-win','round-draw','power-swing','power-hit','guard','power-up','power-down','defeat-card','reversal','final-win','final-loss','final-draw']);
 function playGameSE(id,delay=0,options){if(app.dataset.phase==='result-pending')return Promise.resolve(false);if(prominent.has(id)&&!isSeMuted()&&getSeVolume()>0)bgm.duck();return rawGameSE(id,delay,options)}
 function playSignatureSE(id){if(!isSeMuted()&&getSeVolume()>0)bgm.duck();return rawSignatureSE(id)}
 function unlockAudio(){if(titleGate.isPending())return;void unlockGameSE();void bgm.unlock()}

const $=id=>document.getElementById(id), app=$('app'), dialog=$('rules-dialog'), catalogDialog=$('catalog-dialog'), detailDialog=$('card-detail-dialog'), supportDetailDialog=$('support-detail-dialog');
function finishLaunch(){document.querySelector('.shell')?.removeAttribute('inert');document.body.dataset.launch='ready'}
const titleGate=createTitleGate({dialog:$('title-start-dialog'),button:$('title-start'),unlock:()=>{unlockAudio();finishLaunch()}});
const homeConfirmDialog=$('home-confirm-dialog'),finalSupportDialog=$('final-support-confirm-dialog');
let finalSupportRequest=null;
let homeExitRequest=null,homeExitPending=false,homeExitFocus=null;
const esc=x=>String(x??'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
const byId=new Map(CARDS.map(c=>[c.id,c]));
const oldBalance=()=>!!game&&game.balanceVersion!==2;
const cc=id=>{const c=byId.get(id);return c?.id===2&&oldBalance()?{...c,amount:3,description:'直前に攻めタイプを出すと＋3'}:c;};
// CHAPI GUILD supplied the original brand bundle. Keep the responsive assets unchanged.
const BRAND_ASSETS=Object.freeze({titleLogo:'./brand/title-logo.png'});
const typeInfo=c=>TYPES[c?.type]||TYPES.trick;
const TYPE_RIMS={attack:'#ff807b',guard:'#72c5ff',trick:'#c69cff'};
const typeColor=c=>TYPE_RIMS[c?.type]||TYPE_RIMS.trick;
const condition=g=>MATCH_PATTERNS.find(p=>p.id===g.pattern)||MATCH_PATTERNS[0];
const hex=x=>/^#[0-9a-f]{3,8}$/i.test(x)?x:'#61729b';
const available=(g,i)=>g.hands[i].filter(id=>!g.used[i].includes(id));
const name=i=>names[i]||('プレイヤー'+(i+1));
let homeFormat='standard',homeFormation='draft',randomIntroPending=false;const activeFormat=()=>game?.format||homeFormat,formatName=f=>FORMATS[f]?.name||FORMATS.standard.name,formatSupportCount=()=>FORMATS[activeFormat()].supportCount,gameIdFor=f=>f==='advance'?'bodo-battle-v4-advance':'bodo-battle-v4-standard';
let mode=null, difficulty='normal', local=null, game=null, seat=0, names=['プレイヤー1','プレイヤー2'];
let selected=null,selectedSupport=[],useSupport=null,handover=false,reveal=null,cpuTimer=null,notice='';
let detailState=null,draftTurnShown=-1,supportRosterOpen=false;
let roundIntro=-1,revealSeq=null,revealTimer=null,cutinTimer=null,fxTimer=null,teamTimers=[];
let stageShown=0,stageSequence=null,endSoundPlayed=false;
let onlineClient=null,onlineReady=false,onlinePending=false,onlineOpponent=false,onlineMatchId=null,onlineRematchReady=[false,false],onlineLeaving=false,onlineGeneration=0;
let homeDifficulty='normal';try{const v=localStorage.getItem('bodo-battle.difficulty');if(['easy','normal','hard'].includes(v))homeDifficulty=v}catch{}
function onlineStatusStrip(){if(mode!=='online'||!game)return '';return `<div class="online-status-strip" data-opponent-connected="${onlineOpponent}" role="status"><span><b>オンライン · ${esc(formatName(activeFormat()))}</b> <small>自分：${esc(name(seat))}</small></span><span class="online-connection ${onlineReady&&onlineOpponent?' connected':''}">${!onlineReady?'再接続中…':!onlineOpponent?'相手の再接続待ち':onlinePending?'送信中…':'相手：接続中'}</span></div>`}
function setOnlineStatusAttribute(){if(mode==='online')app.dataset.onlineState=onlinePending?'sending':onlineReady?'connected':game?'reconnecting':'connecting';else delete app.dataset.onlineState}
function refreshOnlineStatus(){setOnlineStatusAttribute();const strip=app.querySelector('.online-status-strip');if(strip)strip.outerHTML=onlineStatusStrip();const line=app.querySelector('.statusline');if(line)line.textContent=mode==='online'&&['オンライン接続済み','送信中…','相手の再接続を待っています'].includes(notice)?'':notice}
function setScreen(html,phase=''){if(phase!=='battle')closeBattleInfo();app.dataset.phase=phase;document.body.dataset.nav=phase==='brand-home'?'title':phase==='loading'?'loading':'game';setOnlineStatusAttribute();app.innerHTML=onlineStatusStrip()+html;bgm.select(bgmTrack(phase,game,reveal,mode,seat),phase==='result-pending')}
function badge(text){$('mode-badge').textContent=text}
function resetCpu(){if(cpuTimer!==null)clearTimeout(cpuTimer);cpuTimer=null}
function home(){
 if(homeConfirmDialog.open)closeHomeConfirm(false);
 if(finalSupportDialog.open)closeFinalSupportConfirm(false);
 if($('result-detail-dialog').open)$('result-detail-dialog').close();closeDetail();if(supportDetailDialog.open)supportDetailDialog.close();supportRosterOpen=false;draftTurnShown=-1;resetPresentation();
 homeFormat='standard';resetCpu();randomIntroPending=false;local=null;game=null;mode=null;selected=null;handover=false;reveal=null;notice='';selectedSupport=[];useSupport=null;badge(formatName(homeFormat));
 const cast=`<div class="hero-cast-stage" role="img" aria-label="攻め、守り、技巧 各6人、全18キャラクター">${Object.keys(TYPES).flatMap((type,row)=>CARDS.filter(c=>c.type===type).map((c,col)=>`<div class="hero-cast-figure ${esc(c.type)}" data-brand-cast="${c.id}" data-cast-row="${row}" data-cast-col="${col}" style="--cast-rim:${typeColor(c)};--cast-depth:${row*6+col}" title="${esc(c.name+' · '+typeInfo(c).name)}">${portrait(c)}</div>`)).join('')}</div>`;
 setScreen(`<section class="home brand-home brand-integrated brand-v19 brand-v21" aria-label="ボドバトのトップ">
 <div class="brand-hero">
   <div class="brand-hero-label"><h1 class="brand-title-logo"><img src="${esc(BRAND_ASSETS.titleLogo)}" alt="ボドバト" draggable="false"></h1></div>
   ${cast}
 </div>
 <div class="brand-play">
   <div class="formation-picker"><div class="formation-label">チーム編成</div><div class="formation-options" role="group" aria-label="編成方式"><button type="button" class="format-option" data-formation="draft" aria-pressed="${homeFormation==='draft'}"><b>ドラフト</b><small>1枚ずつ交互に選ぶ</small></button><button type="button" class="format-option" data-formation="random" aria-pressed="${homeFormation==='random'}"><b>ランダム</b><small>低戦力3枚・高戦力3枚</small></button></div></div>
   <div class="brand-mode-grid">
   <button class="mode-btn cpu" data-act="start-cpu"><span class="brand-mode-emblem" aria-hidden="true">⚔</span><span><b>CPU対戦</b><small>1人で練習・腕試し</small></span><span class="brand-arrow" aria-hidden="true">›</span></button>
   <button class="mode-btn local" data-act="start-local"><span class="brand-mode-emblem" aria-hidden="true">VS</span><span><b>スマホ1台で対戦</b><small>交代で秘密にカードを選択</small></span><span class="brand-arrow" aria-hidden="true">›</span></button>
   <button class="mode-btn online brand-online" data-act="start-online"><span class="brand-mode-emblem" aria-hidden="true">🌐</span><span><b>オンライン対戦</b><small>友達と招待コードで対戦</small></span><span class="brand-arrow" aria-hidden="true">›</span></button>
   </div>
   <label class="difficulty brand-difficulty">CPUの難易度<select id="difficulty"><option value="easy"${homeDifficulty==='easy'?' selected':''}>やさしい</option><option value="normal"${homeDifficulty==='normal'?' selected':''}>ふつう</option><option value="hard"${homeDifficulty==='hard'?' selected':''}>むずかしい</option></select></label>
   <div class="brand-section-title brand-guide-title"><span>GUIDE</span><h2>ゲームを知る</h2></div>
   <div class="brand-guide-grid">
   <button class="brand-guide" data-act="home-rules"><span aria-hidden="true">📖</span><b>遊び方</b><small>ルール</small></button>
   <button class="brand-guide" data-act="catalog"><span aria-hidden="true">🃏</span><b>キャラ一覧</b><small>全${CARDS.length}キャラ</small></button>
   <button class="brand-guide" data-act="support-catalog"><span aria-hidden="true">✦</span><b>切り札一覧</b><small>全4種類</small></button>\n   <button class="brand-guide" data-act="effects"><span aria-hidden="true">✨</span><b>演出見本</b><small>全22種類</small></button>
   </div>
   <p class="brand-foot">2人対戦 · 目安 約5〜8分</p>
 </div>
 </section>`,'brand-home');
}
function fxMuted(){return isSeMuted()}
function showEffects(){
 clearCutin();badge('演出見本');
 setScreen(`<section class="effects-gallery"><div class="eyebrow">SKILL &amp; SUPPORT SHOWCASE</div><h2>演出見本</h2><p>タップして技の演出と音を試せます。実際の対戦には影響しません。</p><label class="fx-mute"><input type="checkbox" id="fx-muted" ${fxMuted()?'checked':''}> 効果音をミュート</label><div class="demo-cards"><div>基本戦力 <b>5</b></div><span>VS</span><div>基本戦力 <b>4</b></div></div><h3>固有技 · 全18キャラ</h3><div class="fx-grid">${CARDS.map(c=>`<button class="fx-choice ${esc(c.type)}" data-sample-card="${c.id}" style="--accent:${typeColor(c)}"><img src="${esc(c.art)}" alt=""><div><b>${esc(c.name)}</b><small>${esc(typeInfo(c).icon+' '+typeInfo(c).name)} · ${esc(c.skill)}</small></div></button>`).join('')}</div><h3>切り札 · 全4種類</h3><div class="fx-grid">${SUPPORTS.slice(0,4).map(s=>`<button class="fx-choice fx-support" data-sample-support="${s.id}"><span>${supportIcon[s.id]}</span><div><b>${esc(s.name)}</b><small>再生</small></div></button>`).join('')}</div><button class="secondary wide" data-act="go-home">タイトルへ戻る</button></section>`,'effects');
}
function sampleCard(id){
  const c=cc(id);if(!c)return;stopGameSE();showCutin('ability','演出見本 · 固有技',c.skill,'戦力 ＋'+c.amount,2600,'p0','normal',[{seat:0,c}],characterFx(id)[0],()=>{},characterFx(id));
}
function sampleSupport(id,state='active'){
 const s=supportInfo(id);if(!s)return;stopGameSE();
  const c=id==='swap'?cc(4):cc(0),fx=supportFx(id,state==='inactiveSkill'?'active':state);
 function scene(label,sub,visual,heroes=[{seat:0,c}],ms=2600,done=()=>{}){showCutin('support','演出見本 · 切り札',label,sub,ms,'','normal',heroes,visual[0],done,visual)}
 if(id==='counter'&&state==='active'){scene('全力投入','相手が切り札を使用 → 効果判定',supportFx('boost'),[{seat:1,c:cc(5)}],2200,()=>scene(s.name,'相手切り札無効・戦力＋1',fx));return}
 const labels={boost:'戦力 ＋2',rally:'戦力 ＋3',seal:'相手の固有能力 −3',wall:'戦力差3 → 引き分け',swap:'基本 2→6、能力 6→2',counter:'相手切り札無効・戦力＋1'};
 scene(s.name,state==='mutual'?'双方の切り返しが相殺・加点なし':state==='fail'?'相手切り札なし：不発（使用済み）':state==='inactiveSkill'?'基本 2→6、能力不発でも戦力6':labels[id],fx,state==='mutual'?[{seat:0,c},{seat:1,c:cc(5)}]:[{seat:0,c}]);
}
function statusLine(){return `<div class="statusline" role="status">${esc(mode==='online'&&['オンライン接続済み','送信中…','相手の再接続を待っています'].includes(notice)?'':notice)}</div>`}
function scorebar(g){
 return `<div class="scorebar" aria-label="現在の得点">${[0,1].map(i=>`${i===1?'<span class="vs">VS</span>':''}<div class="score-side p${i}${g.phase==='draft'&&i===g.draftTurn?' draft-active':''}"><div><span class="player-name">${esc(name(i))}</span></div><strong class="score-number">${g.scores[i]}<small>点</small></strong></div>`).join('')}</div>`
}
function pointsbar(g){
 return `<div class="pointsbar" aria-label="各ラウンドの勝利点">${g.roundPoints.map((p,i)=>{const h=g.history[i],cls=h?('done '+(h.winner===null?'':'win'+h.winner)):g.phase==='battle'&&g.round===i?'active':'';return `<div class="point ${cls}" title="${h?(h.winner===null?'引き分け':esc(name(h.winner))+'勝利'):'第'+(i+1)+'戦'}"><span>${i+1}戦</span><strong>${p}</strong><span>点</span></div>`}).join('')}</div>`
}
function roundUsed(g,i,id){const r=g.history.find(h=>h.cards[i]===id);return r?r.round+1:0}
function chip(id,usedRound=0){const c=cc(id);if(!c)return '';const t=typeInfo(c);return `<button type="button" class="chip ${esc(c.type)}${usedRound?' used':''}" data-view-card="${id}" data-used-round="${usedRound}" aria-label="${esc(c.name+'（'+t.name+'）'+(usedRound?' 第'+usedRound+'戦使用済':' 未使用')+'、詳細')}" title="${esc(t.name+' '+c.name+'：'+c.description)}"><img src="${esc(c.art)}" alt="" loading="lazy"><span title="${esc(t.name)}">${esc(t.icon)} ${esc(c.name)}</span>${usedRound?`<b class="used-round">${usedRound}戦</b>`:`<b>${c.power}</b>`}</button>`}
function rosters(g,active){
 return `<div class="rosters"${g.phase==='draft'?` style="--draft-roster-lines:${Math.max(1,g.hands[0].length,g.hands[1].length)}"`:''}>${[0,1].map(i=>`<section class="roster p${i}${g.phase==='draft'&&i===g.draftTurn?' draft-active':''}"><div class="roster-head"><b>${esc(name(i))}</b><span>${g.phase==='draft'?(g.hands[i].length+'/6枚'):(available(g,i).length+'枚残り'+(g.committed[i]?' ・確定済':''))}</span></div><div class="chiplane">${g.hands[i].length?g.hands[i].map(id=>chip(id,roundUsed(g,i,id))).join(''):'<span class="roster-note">まだカードはありません</span>'}</div></section>`).join('')}</div>`
}
function opponentRoster(g){
 const i=1-seat;
 const used=g.history.map(h=>h.cards[seat]);
 return `<section class="opponent-roster card-tracker" aria-label="相手の全カードと自分の使用済みカード"><div class="tracker-line"><div class="roster-head"><b>${esc(name(i))}のカード</b><span>残り${available(g,i).length}枚${g.committed[i]?' ・確定済':''}</span></div><div class="chiplane">${g.hands[i].map(id=>chip(id,roundUsed(g,i,id))).join('')}</div></div>${used.length?`<div class="tracker-line self-used"><div class="roster-head"><b>${esc(name(seat))}の使用済み</b><span>${used.length}枚</span></div><div class="chiplane">${used.map(id=>chip(id,roundUsed(g,seat,id))).join('')}</div></div>`:''}</section>`
}
function historyResult(h,i){return h.winner===null?'引分 0点':h.winner===i?`勝利 +${h.point}点`:'敗北 0点'}
// History uses the public, resolved round record, never a private pending choice.
function historySupportState(h,i){
 if(!h.supportIds?.[i])return null;
 if(h.mutualCounter&&h.supportIds[0]==='counter'&&h.supportIds[1]==='counter')return {key:'mutual',label:'相殺'};
 if(h.cancelled?.[i])return {key:'cancelled',label:'無効化'};
 if(h.supportActive?.[i])return {key:'active',label:'発動'};
 return {key:'inactive',label:'不発'};
}
function historySide(h,i,detailed=false){const c=cc(h.cards[i]);if(!c)return '';const t=typeInfo(c),out=h.winner===null?'draw':h.winner===i?'won':'lost',s=detailed?supportInfo(h.supportIds?.[i]):null,state=s?historySupportState(h,i):null;return `<button type="button" class="history-side ${esc(c.type)} ${out}" data-view-card="${c.id}" aria-label="${esc(c.name+" "+t.name+"、カード詳細")}" data-history-seat="${i}" data-history-card="${c.id}"><img src="${esc(c.art)}" alt="" loading="lazy"><span class="history-card-info"><b>${esc(c.name)}</b><small class="history-type">${esc(t.icon+' '+t.name)}${detailed?' · 戦力'+h.power[i]:''}</small>${s&&state?`<small class="history-support">切り札：${esc(s.name)} <span class="history-support-state ${state.key}" data-history-support-state="${state.key}">${state.label}</span></small>`:''}</span><span class="history-outcome">${historyResult(h,i)}</span></button>`}
function previousBattle(g){const h=g.history.at(-1);return `<section class="previous-battle" aria-label="前の試合と履歴"><div class="history-top"><b>${h?'前の試合 · 第'+(h.round+1)+'戦':'前の試合なし（初戦）'}</b><button type="button" class="history-open" data-act="history" ${h?'':'disabled'}>全履歴 ${g.history.length}/5 ›</button></div>${h?`<div class="history-pair">${[0,1].map(i=>`<div class="history-player"><span class="history-player-name">${esc(name(i))}</span>${historySide(h,i)}</div>`).join('')}</div>`:''}</section>`}

function typeBadge(c){return `<span class="card-type ${esc(c.type)}" title="${esc(typeInfo(c).name)}タイプ">${esc(typeInfo(c).icon)} ${esc(typeInfo(c).name)}</span>`}
// Each crop is a square in the original illustration's coordinate space.
 // Old uniform zoom cut off low-set faces and made side-facing characters too small.
 // [image width, image height, crop left, crop top, crop side, face x1,y1,x2,y2]
const PORTRAIT_CROPS={
 0:[125,220,-13,-6,151,0,0,125,129],
 1:[150,220,-8,-7,167,5,3,146,141],
 2:[202,220,-12,-6,151,0,0,120,125],
 3:[202,220,37,-7,169,52,0,190,133],
 4:[147,220,-8,-7,167,8,0,145,145],
 5:[181,220,9,-7,180,28,0,181,128],
 6:[200,220,35,-7,180,61,0,200,139],
 7:[181,220,-5,-7,182,7,0,165,141],
 8:[151,220,-12,-7,175,0,0,151,133],
 9:[149,220,-12,-7,174,0,0,149,140],
 10:[164,220,10,-6,154,24,0,146,122],
 11:[142,220,-12,-7,166,0,0,142,138],
 12:[218,220,-4,-7,178,10,0,152,143],
 13:[212,220,-5,-6,153,10,0,120,125],
 15:[440,440,-15,-16,470,42,10,397,430],
 16:[440,440,-20,-20,480,10,27,430,413],
 17:[440,440,-8,-8,456,82,18,357,422],
 18:[440,440,-15,-15,470,18,78,422,362]
};
function portrait(c,reveal=false){
 const [w,h,x,y,side,x1,y1,x2,y2]=PORTRAIT_CROPS[c.id];
 const pct=n=>n/side*100+'%';
 return `<span class="portrait" data-portrait-id="${c.id}" data-face-box="${[x1/w,y1/h,x2/w,y2/h].join(',')}"><span class="portrait-crop"><img class="${reveal?'duel-art':'card-art'}" src="${esc(c.art)}" style="--art-w:${pct(w)};--art-h:${pct(h)};--art-x:${pct(-x)};--art-y:${pct(-y)};--art-w-ratio:${w/side};--art-x-ratio:${-x/side};--art-y-ratio:${-y/side}" alt="" draggable="false"></span></span>`
}
function shortAbility(c){return c.description.replace(/直前に/g,'前回').replace(/タイプ/g,'').replace(/基本の強さ/g,'基本').replace(/ラウンド/g,'戦').replace(/なら/g,'で').replace(/のとき/g,'時').replace(/とき/g,'時')}
// Only conditions fixed by public round/score/history can be pre-highlighted.
// Do not touch committed cards, supportPending, choices, the opponent's remaining roster,
// or any unknown information about the card/support soon to be revealed.
function publicAbilityReady(c,g,i){
 if(!c||!g||!(i===0||i===1))return false;
 const h=g.history.at(-1),diff=g.scores[i]-g.scores[1-i],link={linkAttack:'attack',linkGuard:'guard',linkTrick:'trick'}[c.effect];
 if(link)return h?.cards?.[i]!=null&&cc(h.cards[i])?.type===link;
 switch(c.effect){
 case 'big':return g.roundPoints[g.round]>=3;
 case 'midPoint':return g.roundPoints[g.round]>=2;
 case 'behindTwo':return diff<=-2;
 case 'even':return Math.abs(diff)<=1;
 case 'late':return g.round>=3;
 case 'prevLoss':return h?.winner===1-i;
 default:return false; // Opponent-type/base conditions remain deliberately unknown.
 }
}
function cardContent(c,compact=false,ready=false){return `<span class="card-meta"><span class="card-power">${c.power}</span>${typeBadge(c)}</span>${portrait(c)}<b class="card-name">${esc(c.name)}</b><span class="card-skill">${esc(c.skill)}</span><span class="card-desc">${ready?`<span class="ability-ready" title="公開情報で条件成立。切り札で最終戦力は変化します。">発動条件OK</span>`:''}${esc(compact?shortAbility(c):c.description)}</span>`}
function cardMarkup(id,enabled=true,ready=false){
 const c=cc(id);if(!c)return '';
 const active=enabled&&selected===id;
 return `<button type="button" class="card tcard ${esc(c.type)}${active?' selected':''}${enabled?'':' preview-only'}${ready?' condition-ready':''}" style="--accent:${typeColor(c)}" ${enabled?'data-card':'data-view-card'}="${id}" aria-label="${esc(c.name+'、'+typeInfo(c).name+'タイプ、強さ'+c.power+'、'+c.skill+'：'+c.description+(enabled?'':'（詳細のみ）')+(active&&game?.phase==='battle'?'（選択中・もう一度タップで詳細）':'')+(ready?'（発動条件OK：公開情報のみ）':''))}" ${enabled?'aria-pressed="'+active+'"':''}>${cardContent(c,true,ready)}</button>`
}
let catalogType='attack';
function selectCatalog(type,focus=false){
 if(!Object.hasOwn(TYPES,type))return;
 catalogType=type;
 for(const tab of catalogDialog.querySelectorAll('[data-catalog-tab]')){const active=tab.dataset.catalogTab===type;tab.setAttribute('aria-selected',String(active));tab.tabIndex=active?0:-1;if(active&&focus)tab.focus()}
 for(const group of catalogDialog.querySelectorAll('[data-catalog-group]'))group.hidden=group.dataset.catalogGroup!==type;
 catalogDialog.querySelector('.catalog-body').scrollTop=0;
}
function showCatalog(){
 $('catalog-tabs').innerHTML=Object.entries(TYPES).map(([type,info])=>`<button type="button" class="catalog-tab ${esc(type)}" data-catalog-tab="${type}" role="tab" id="catalog-tab-${type}" aria-controls="catalog-panel-${type}" aria-selected="false" tabindex="-1"><span>${esc(info.icon)} ${esc(info.name)}</span><small>6枚</small></button>`).join('');
 $('catalog-list').innerHTML=Object.entries(TYPES).map(([type,info])=>`<section class="catalog-group" data-catalog-group="${type}" id="catalog-panel-${type}" role="tabpanel" aria-labelledby="catalog-tab-${type}" hidden><div class="cardgrid catalog-grid">${CARDS.filter(c=>c.type===type).map(c=>cc(c.id)).map(c=>`<button type="button" class="card tcard catalog-card ${esc(c.type)}" style="--accent:${typeColor(c)}" data-catalog-card="${c.id}" aria-label="${esc(c.name+'のカード詳細')}">${cardContent(c)}</button>`).join('')}</div></section>`).join('');
 catalogDialog.showModal();selectCatalog(catalogType);
}
function closeDetail(){
 detailState=null;if(detailDialog.open)detailDialog.close();
}
function canChooseDetail(){
 const d=detailState;
 return !!(d?.pick&&game&&isActionable(game)&&selected===d.id&&game.phase===d.phase&&game.round===d.round&&game.draftIndex===d.draftIndex&&seat===d.seat&&(game.phase==='draft'?game.pool:available(game,seat)).includes(d.id));
}
function openCardDetail(id,pick=false){
 const c=cc(id);if(!c)return;
 if(pick&&(!isActionable(game)||selected!==id))return;
 detailState={id,pick,phase:game?.phase,round:game?.round,draftIndex:game?.draftIndex,seat};
 const serial=String(CARDS.findIndex(x=>x.id===c.id)+1).padStart(2,'0');
 $('card-detail-body').innerHTML=`<article class="detail-card tcard ${esc(c.type)}" style="--accent:${typeColor(c)}" data-detail-card="${c.id}">
 <div class="detail-card-header"><span class="detail-power"><small>基本</small><b>${c.power}</b></span><div class="detail-title"><div class="detail-series">BODO CARD DUEL</div><h3>${esc(c.name)}</h3></div>${typeBadge(c)}</div>
 <div class="detail-art"><div class="art-rays" aria-hidden="true"></div><img src="${esc(c.art)}" alt="${esc(c.name)}" draggable="false"><span class="art-serial">No.${serial} / ${CARDS.length}</span></div>
 <div class="detail-info"><div class="detail-ability-label">固有能力 <span>ABILITY</span></div>${game?.phase==='battle'&&!reveal&&!handover&&!game.committed[seat]&&available(game,seat).includes(c.id)&&publicAbilityReady(c,game,seat)?`<p class="detail-ready"><span class="ability-ready">発動条件OK</span> 公開情報のみ。切り札で最終戦力は変化します。</p>`:''}<h4>${esc(c.skill)}</h4><p>${esc(c.description)}</p>
 <div class="detail-stats"><div><small>基本の強さ</small><b>${c.power}</b></div><div><small>能力ボーナス</small><b>＋${c.amount}</b></div><div><small>発動時の強さ</small><b>${c.power+c.amount}</b></div></div></div></article>`;
 const confirm=$('detail-confirm');
 confirm.hidden=!pick;confirm.disabled=pick&&!canChooseDetail();
 confirm.textContent=game?.phase==='draft'?'このカードを取る':'このカードを出す';
 if(!detailDialog.open)detailDialog.showModal();
}
const supportInfo=id=>{const s=SUPPORTS.find(s=>s.id===id);return s?.id==='wall'&&oldBalance()?{...s,description:'最終戦力が1低くて負けた場合、引き分けにする（同戦力の相性負けは対象外）'}:s;};
const supportIcon={boost:'⚡',rally:'🔥',seal:'🔒',wall:'🛡',swap:'🔄',counter:'↩'};
function isActionable(g){
 if(!g||g.phase==='end'||reveal||handover||mode==='online'&&(!onlineReady||onlinePending||onlineLeaving))return false;
 if(g.phase==='draft')return g.draftTurn===seat;
 if(g.phase==='support')return !g.supportCommitted[seat];
 return g.phase==='battle'&&!g.committed[seat];
}
const supportDesign={
 boost:['攻撃','01'],rally:['逆転','02'],seal:['妨害','03'],wall:['防御','04'],swap:['変化','05'],counter:['反撃','06']
};
function supportArt(s){const [kind,num]=supportDesign[s.id];return `<span class="trump-art trump-${esc(s.id)}" aria-hidden="true"><span class="trump-number">TRUMP ${num}</span><span class="trump-emblem">${supportIcon[s.id]}</span><span class="trump-kind">${kind}</span></span>`}
const trumpSummary={
 boost:'戦力＋2',rally:'得点で劣勢なら戦力＋3',seal:'相手の固有能力加点を最大3減らす',wall:'戦力差1〜3の負けを引き分けに',swap:'基本戦力と能力の加点数を交換',counter:'相手の切り札を無効化し戦力＋1'
};
function supportCardFace(s,full=false){return `${supportArt(s)}<b>${esc(s.name)}</b><small>${esc(full?s.description:(s.id==='wall'&&oldBalance()?'戦力差1の負けを引き分けに':trumpSummary[s.id]))}</small>`}
function supportCard(s,checked=false){return `<div class="trump-choice-wrap"><button type="button" class="support-card trump-card${checked?' selected':''}" data-support="${esc(s.id)}" aria-pressed="${checked}">${supportCardFace(s)}${checked?'<span class="support-selected">選択中</span>':''}</button><button type="button" class="trump-choice-detail" data-support-detail="${esc(s.id)}" aria-label="${esc(s.name+'の詳細')}">詳しく ›</button></div>`}
function showSupportCatalog(){const d=$('support-catalog-dialog');const sections=[{title:'全4種類',note:'各自1枚を選択',cards:SUPPORTS.slice(0,4)}];$('support-catalog-list').innerHTML=sections.map(group=>`<section class="trump-collection-group"><h3>${group.title}<small>${group.note}</small></h3><div class="trump-catalog-grid">${group.cards.map(s=>`<button type="button" class="support-card trump-card trump-preview" data-trump-preview="${esc(s.id)}" aria-label="${esc(s.name+'の詳細')}">${supportCardFace(s)}</button>`).join('')}</div></section>`).join('');d.showModal()}

function renderRandomIntro(g){
 const teams=[0,1].map(i=>`<section class="random-team"><header><b>${esc(name(i))}</b><small>低戦力3枚・高戦力3枚</small></header><div class="random-team-cards">${g.hands[i].map(id=>cardMarkup(id,false)).join('')}</div></section>`).join('');
 setScreen(`<header class="phase-head random-intro"><div class="battle-kicker">ランダム編成</div><h2>両チームの6枚が決定！</h2><p>低戦力（2・3）と高戦力（4・5）を3枚ずつ配布。</p></header><section class="random-teams">${teams}</section><button type="button" class="primary random-next" data-act="random-next">切り札選択へ</button>`,'random-intro')
}
function renderSupport(g){
 if(handover){renderHandover(g);return}
 const currentRoster=$('support-rosters');if(currentRoster)supportRosterOpen=currentRoster.open;
 const chosen=g.supportCommitted[seat],allowed=isActionable(g);
 setScreen(`<section class="support-phase phase-head"><div><div class="battle-kicker">切り札選択</div><h2>${chosen?'相手の選択待ち':mode==='local'?esc(name(seat))+'の番':'切り札を'+g.supportCount+'枚選ぼう'}</h2><p>${g.supportVisibility==='hidden'?'使用するまでは相手に非公開。':'両者が確定すると公開します。'}</p></div><span class="phase-tag">1人${g.supportCount}枚</span></section><details id="support-rosters" class="support-rosters" ${supportRosterOpen?'open':''}><summary>両者の手札を確認 <span>各6枚</span></summary>${rosters(g,seat)}</details>${chosen?`<section class="waiting"><b>切り札を確定しました</b><p>相手も確定すると対戦開始。${g.supportVisibility==='hidden'?'使用まで非公開。':''}</p><div class="dots"><i></i><i></i><i></i></div></section>`:`<div class="support-grid">${g.supportCandidates.map(id=>supportCard(supportInfo(id),selectedSupport.includes(id))).join('')}</div><div class="support-help">${g.supportCount===1?'1種類':'異なる2種類'}（${selectedSupport.length}/${g.supportCount}）を選択。各1回・1戦1枚まで。不発でも消費。</div><button type="button" class="primary support-confirm" data-act="confirm-support" ${selectedSupport.length===g.supportCount&&allowed?'':'disabled'}>切り札${g.supportCount}枚を確定する</button>`}${statusLine()}`,'support');
}
function supportBar(g){return `<section class="support-strip trial-support-strip" data-support-count="${g.supportCount}" aria-label="両者の切り札">${[0,1].flatMap(i=>g.supports[i].map(id=>{const x=supportInfo(id),used=g.supportUsed[i].includes(id),usedRound=g.history.find(h=>h.supportIds?.[i]===id)?.round;return `<button type="button" class="support-mini p${i}${used?' spent':''}" data-support-detail="${esc(id)}" data-support-owner="${i}" data-support-used="${used}" aria-label="${esc(name(i)+'の切り札 '+x.name+' '+(used?'使用済み':'未使用')+'、詳細を確認')}"><small>${esc(name(i))}</small><b>${supportIcon[id]} ${esc(x.name)}</b><span class="support-status">${used?(usedRound!==undefined?`${usedRound+1}戦使用`:'使用済'):'未使用'}</span><span class="support-chevron" aria-hidden="true">›</span></button>`})).join('')}</section>`}
function candidateBar(g){return `<details class="candidate-supports" open><summary>${g.format==='standard'?'固定の切り札・4種類':'今回の切り札候補・4種類'}</summary><div>${g.supportCandidates.map(id=>`<button type="button" class="support-mini" data-support-detail="${id}"><b>${supportIcon[id]} ${esc(supportInfo(id).name)}</b></button>`).join('')}</div></details>`}
function openSupportDetail(id){const s=supportInfo(id);if(!s)return;$('support-detail-title').textContent=`${supportIcon[s.id]||'✦'} ${s.name}`;$('support-detail-text').innerHTML=`<article class="support-card trump-card trump-preview trump-detail-card">${supportCardFace(s)}</article><p class="trump-full-description">${esc(s.description)}</p>`;if(!supportDetailDialog.open)supportDetailDialog.showModal()}
// Every authoritative draft index is announced exactly once per match.
// Session storage also avoids replaying the same turn after an online reload.
const DRAFT_NOTICE_KEY='bodo-battle-v4.draft-turn-v20';
function claimDraftNotice(g){
 const index=g.draftIndex;
 if(!Number.isInteger(index)||index<0||index>=12||index<=draftTurnShown)return false;
 draftTurnShown=index;
 if(mode==='online'&&onlineMatchId!==null){
  try{const saved=JSON.parse(sessionStorage.getItem(DRAFT_NOTICE_KEY)||'null');if(saved?.matchId===onlineMatchId&&saved?.seat===seat&&Number.isInteger(saved.index)&&saved.index>=index)return false;
   sessionStorage.setItem(DRAFT_NOTICE_KEY,JSON.stringify({matchId:onlineMatchId,seat,index}));}catch{}
 }
 return true;
}
function showDraftNotice(g){
 const actor=g.draftTurn,own=actor===seat,title=mode==='local'?name(actor)+'の番':own?'あなたの番':name(actor)+'の番';
 const player=mode==='local'?name(actor):actor===seat?name(seat):name(actor);
 const sub=mode==='local'?`${player}が1枚選択`:own?`${player} · カードを1枚選択`:`${player}のカード選択を待ちます`;
 showCutin('draft-turn',`ドラフト ${g.draftIndex+1} / 12`,title,sub,1500,'p'+actor);
 const node=$('battle-cutin');node.dataset.draftIndex=String(g.draftIndex);node.dataset.draftSeat=String(actor);node.dataset.longTitle=String(Array.from(title).length>10);
}
function renderDraft(g,suppressNotice=false){
 const allowed=isActionable(g),actor=g.draftTurn,cpuThinking=mode==='cpu'&&actor===1;
 const heading=cpuThinking?'CPUが考え中…':mode==='local'?name(actor)+'の番':actor===seat?'あなたの番':name(actor)+'の番';
 const start=g.draftIndex===0,animate=!suppressNotice&&claimDraftNotice(g),liveCutin=$('battle-cutin'),turnHidden=!!(suppressNotice||animate||!liveCutin.hidden&&liveCutin.dataset.kind==='draft-turn'&&liveCutin.dataset.draftIndex===String(g.draftIndex)),turnLabel=(start?'ドラフト開始':'ドラフト中')+'・'+heading;
 let consecutive=1;while(g.draftIndex+consecutive<DRAFT_PATTERN.length&&(DRAFT_PATTERN[g.draftIndex+consecutive]^g.draftFirst)===actor)consecutive++;
 setScreen(`<section class="phase-head draft-phase p${actor}" data-draft-seat="${actor}" data-draft-index="${g.draftIndex}" data-turn-hidden="${turnHidden}" data-turn-label="${esc(turnLabel)}" aria-label="${turnHidden?'ドラフト':esc(turnLabel)}">
 <div class="draft-phase-main" aria-hidden="${turnHidden}"><div class="draft-kicker"><span class="draft-state">${start?'ドラフト開始':'ドラフト中'}</span><span class="draft-order">${actor===g.draftFirst?'先攻':'後攻'}</span></div>
 <h2>${esc(heading)}${cpuThinking?'<span class="thinking-dots" aria-hidden="true"><i></i><i></i><i></i></span>':''}</h2></div>
 <div class="draft-progress"><span class="phase-tag">${g.draftIndex}/12 枚</span><strong>1枚選択</strong><div class="draft-meter" aria-hidden="true"><i style="width:${g.draftIndex/12*100}%"></i></div></div></section>
 <div class="draft-plan"><span>${esc(matchTitle(g))}</span>${pointsbar(g)}</div>${candidateBar(g)}${rosters(g,actor)}<div class="cardgrid draft-pool-grid" aria-label="攻め・守り・技巧の順のドラフト候補">${Object.keys(TYPES).flatMap(type=>g.pool.filter(id=>cc(id)?.type===type)).map(id=>cardMarkup(id,allowed)).join('')}</div>${statusLine()}`,'draft');
 if(animate)showDraftNotice(g);
}
// Presentation only: both cards are already locked before any face is shown.
// Both selections remain secret until both participants commit.
// The four chapter announcements are local presentation, never server actions.
const STAGE_NOTICE_KEY='bodo-battle-v4.chapter-v20';
function matchTitle(g){const title=condition(g).name;return title==='均衡型'?'均衡戦':title}
function storedStage(){
 if(mode!=='online'||onlineMatchId===null)return null;
 try{const saved=JSON.parse(sessionStorage.getItem(STAGE_NOTICE_KEY)||'null');
 return saved?.matchId===onlineMatchId&&saved.seat===seat&&saved.room===new URLSearchParams(location.search).get('room')?saved:null}catch{return null}
}
function rememberStage(){
 if(mode!=='online'||onlineMatchId===null)return;
 try{sessionStorage.setItem(STAGE_NOTICE_KEY,JSON.stringify({matchId:onlineMatchId,seat,room:new URLSearchParams(location.search).get('room'),stage:stageShown,round:roundIntro}))}catch{}
}
function claimStage(n){
 stageShown=Math.max(stageShown,storedStage()?.stage||0);
 if(stageShown>=n)return false;
 stageShown=n;rememberStage();return true;
}
function showStage(g,n,then=null){
 const definitions={
  1:['match-plan','対戦形式',matchTitle(g), '今回の勝利点',4500],
  2:['draft','チーム編成','ドラフト開始', '交互に1枚ずつ、6枚を選ぶ',1800],
  3:['battle-start','','勝負','',4300],
  4:['result-start','最終結果','結果発表', '5戦の決着、その勝者は…',2000]
 };
 const [kind,kicker,title,sub,ms]=definitions[n];
 const sequence={n,finish:()=>{
  if(stageSequence!==sequence)return;
  stageSequence=null;clearCutin();
  if(n===3&&game?.phase==='battle'&&game.history.length===0){renderBattle(game);showBattleStart();return}
  if(then)then();else{render();scheduleCPU()}
 }};
 stageSequence=sequence;
 showCutin(kind,kicker,title,sub,ms,'chapter', 'normal',[],'normal',sequence.finish);
 const node=$('battle-cutin');node.dataset.chapter=String(n);
 if(n===3){
  // The draft is now public; display draft order only, never play or support choices.
  roundIntro=Math.max(roundIntro,0);rememberStage();
  const roster=node.querySelector('.cutin-team-rosters');
  roster.hidden=false;
  roster.innerHTML=[0,1].map(i=>`<section class="intro-team p${i}"><h3>${esc(name(i))}</h3><div class="intro-roster">${g.hands[i].map((id,row)=>{const c=cc(id);return `<div class="team-intro-card tcard ${esc(c.type)}" data-intro-row="${row+1}" data-intro-seat="${i}" data-intro-card="${id}" style="--entry-delay:${650+row*290}ms;--accent:${typeColor(c)}">${portrait(c)}<div><b>${esc(c.name)}</b>${typeBadge(c)}</div></div>`}).join('')}</div></section>`).join('');
  for(let row=0;row<6;row++)teamTimers.push(setTimeout(()=>{if(stageSequence===sequence)playGameSE('team')},650+row*290));
 }
 if(n===1){
  const points=node.querySelector('.cutin-points');points.innerHTML=g.roundPoints.map((p,i)=>`<div class="cutin-point" style="--point-delay:${850+i*400}ms" data-round="${i+1}" data-point="${p}"><span>${i+1}戦目</span><strong>${p}<small>点</small></strong></div>`).join('');points.hidden=false;
 }
}
// The lineup is completely closed before the separate start band is shown.
// It never contains private current selections; both player lineups are public.
function showBattleStart(){
 const sequence={n:3,finish:()=>{if(stageSequence!==sequence)return;stageSequence=null;clearCutin();render();scheduleCPU()}};
 const banner=$('battle-start-cutin');
 stageSequence=sequence;app.inert=true;
 // Leave a short, visible beat on the actual board, then animate the start band.
 cutinTimer=setTimeout(()=>{if(stageSequence!==sequence)return;banner.hidden=false;banner.dataset.active='true';playGameSE('start');cutinTimer=setTimeout(sequence.finish,2100)},220);
}
function maybeChapter(g){
 if(stageSequence)return true;
 const saved=storedStage();stageShown=Math.max(stageShown,saved?.stage||0);roundIntro=Math.max(roundIntro,saved?.round??-1);
 if(g.phase==='draft'){
  // A fresh game starts with the actual point schedule; a resumed game must not
  // replay completed chapter banners or announce draft indices already passed.
  if(g.draftIndex===0&&claimStage(1)){
   renderDraft(g,true);showStage(g,1,()=>{if(game?.phase==='draft'&&game.draftIndex===0&&claimStage(2))showStage(game,2);else{render();scheduleCPU()}});return true;
  }
  if(g.draftIndex===0&&claimStage(2)){renderDraft(g,true);showStage(g,2);return true}
  if(g.draftIndex>0&&stageShown<2){stageShown=2;rememberStage()}
 }else if(g.phase==='support'){
  if(stageShown<2){stageShown=2;rememberStage()}
 }else if(g.phase==='battle'){
  if(g.history.length===0&&claimStage(3)){renderBattle(g);showStage(g,3);return true}
  if(g.history.length>0&&stageShown<3){stageShown=3;rememberStage()}
 }else if(g.phase==='end'&&claimStage(4)){
  stopGameSE(); // The result announcement is intentionally completely silent.
  setScreen('<section class="waiting result-pending"><b>5戦終了</b><p>結果を発表します。</p></section>','result-pending');
  showStage(g,4);return true;
 }
 return false;
}
function revealDraftHeading(index){const header=app.querySelector('.draft-phase');if(!header||header.dataset.draftIndex!==String(index))return;header.dataset.turnHidden='false';header.setAttribute('aria-label',header.dataset.turnLabel);header.querySelector('.draft-phase-main')?.setAttribute('aria-hidden','false')}
function clearCutin(){
 if(fxTimer!==null)clearTimeout(fxTimer);fxTimer=null;
 if(cutinTimer!==null)clearTimeout(cutinTimer);cutinTimer=null;teamTimers.forEach(clearTimeout);teamTimers=[];
 const cutin=$('battle-cutin');cutin.hidden=true;const roster=cutin.querySelector('.cutin-team-rosters');roster.hidden=true;roster.replaceChildren();delete cutin.dataset.teamReady;delete cutin.dataset.fxStage;const start=$('battle-start-cutin');start.hidden=true;delete start.dataset.active;app.inert=false;
}
function showCutin(kind,kicker,title,sub,ms,side='',highlight='normal',heroes=[],effect='normal',onClose=null,fx=null){
 clearCutin();
 const node=$('battle-cutin');node.className='battle-cutin '+kind+(side?' '+side:'')+(heroes.length?((kind==='ability'||kind==='support'&&fx)?' ability-band':' hero-scene'):'');node.dataset.kind=kind;delete node.dataset.draftIndex;delete node.dataset.draftSeat;delete node.dataset.chapter;const points=node.querySelector('.cutin-points');points.hidden=true;points.replaceChildren();node.dataset.highlight=fx?'normal':highlight;node.dataset.effect=fx?'normal':effect;const backdrop=node.querySelector('.cutin-hero-backdrop');backdrop.replaceChildren();if(fx){node.dataset.signature=fx[0];node.dataset.fxStage='stance';node.style.setProperty('--ability-rim',fx[1]);node.style.setProperty('--ability-deep',fx[2]);node.style.setProperty('--ability-glow',fx[1]+'66')}else{delete node.dataset.signature;['--ability-rim','--ability-deep','--ability-glow'].forEach(p=>node.style.removeProperty(p))}
 const portraits=node.querySelector('.cutin-hero-portraits');portraits.innerHTML=heroes.map(({seat,c,active,effect:heroEffect,label})=>`<div class="cutin-hero-portrait p${seat}" data-hero-seat="${seat}"${active===undefined?'':` data-support-active="${active}"`}${heroEffect?` data-effect="${esc(heroEffect)}"`:''}><img src="${esc(c.art)}" alt="${esc(c.name)}" draggable="false"><span class="cutin-hero-character">${esc(c.name)}${label?`<small class="cutin-hero-effect">${esc(label)}</small>`:''}</span></div>`).join('');
 portraits.hidden=!heroes.length;node.querySelector('.cutin-hero-backdrop').hidden=!heroes.length;node.querySelector('.cutin-skip').hidden=!heroes.length&&!onClose;
 node.querySelector('.cutin-kicker').textContent=fx?(kind==='ability'?'固有技 · 構え':'切り札 · 構え'):kicker;
 node.querySelector('.cutin-title').textContent=title;
 node.querySelector('.cutin-sub').textContent=fx?'':sub;
 node.hidden=false;node.style.setProperty('--cutin-duration',ms+'ms');
 const blocking=kind==='round'||kind==='draft'||kind==='draft-turn'||!!onClose;app.inert=blocking;
  if(kind==='draft-turn')playGameSE('turn',.32);else if(kind==='round'||kind==='draft')playGameSE('turn');
  if(fx){playSignatureSE(fx[0]);const hold=700;fxTimer=setTimeout(()=>{fxTimer=null;if(node.hidden||node.dataset.fxStage!=='stance')return;node.dataset.fxStage='impact';node.dataset.highlight=highlight;node.dataset.effect=effect;node.querySelector('.cutin-kicker').textContent=kicker;node.querySelector('.cutin-sub').textContent=sub;backdrop.innerHTML=vectorMarkup(fx);if(reveal&&revealSeq){revealSeq.lastRendered=null;render()}},hold)}
 cutinTimer=setTimeout(()=>{cutinTimer=null;node.hidden=true;delete node.dataset.fxStage;app.inert=false;if(kind==='draft-turn')revealDraftHeading(node.dataset.draftIndex);if(onClose)onClose();else if(blocking)scheduleCPU()},ms);
}
function clearRevealSequence(){
 if(revealTimer!==null)clearTimeout(revealTimer);revealTimer=null;revealSeq=null;
}
function resetPresentation(){stopGameSE();endSoundPlayed=false;clearRevealSequence();clearCutin();roundIntro=-1;draftTurnShown=-1;stageShown=0;stageSequence=null}
function maybeRoundIntro(g){
 roundIntro=Math.max(roundIntro,storedStage()?.round??-1);
 if(g.phase!=='battle'||roundIntro>=g.round)return;
 roundIntro=g.round;rememberStage();
 const final=g.round===4,big=g.roundPoints[g.round]===3;
 showCutin('round',`第${g.round+1}戦 / 全5戦`,final?'最終決戦':'第'+(g.round+1)+'戦',`勝利で ${g.roundPoints[g.round]} 点`,final||big?2000:1800,final||big?'high-stakes':'');
}
// The sequence is presentation-only; score and choices remain concealed until verdict.
// Keep motion and rest distinct: each strike animates for roughly one second,
// then holds the settled cards for half a second before the next phase.
const REVEAL_DELAYS={locked:400,first:1300,second:1200,'base-strike-first':1500,'base-strike-second':1500,ability:500,'skill-strike':1600,support:2800,final:1000,decision:900,verdict:2500};
function abilitySeats(h,first){return [first,1-first].filter(i=>h.bonus[i]>0)}
function supportSeats(h,first){
 if(h.mutualCounter)return ['mutual'];
 return [first,1-first].filter(i=>h.supportIds[i]!==null).sort((a,b)=>Number(h.supportIds[a]==='counter')-Number(h.supportIds[b]==='counter'));
}
function supportSeat(seq){return seq.supportSeats[seq.phases.slice(0,seq.index+1).filter(p=>p==='support').length-1]}
function sequencePhases(h,first){const actors=abilitySeats(h,first);return ['locked','first','second','base-strike-first','base-strike-second',...(actors.length?actors.flatMap(()=>['ability','skill-strike']):['ability']),...supportSeats(h,first).map(()=> 'support'),'final','decision','verdict','done']}
function abilitySeat(seq){if(!['ability','skill-strike'].includes(seq.phases[seq.index]))return null;return seq.abilitySeats[seq.phases.slice(0,seq.index+1).filter(p=>p==='ability').length-1]??null}
function strikeSeat(seq){const phase=seq.phases[seq.index];return phase==='base-strike-first'?seq.first:phase==='base-strike-second'?1-seq.first:phase==='skill-strike'?abilitySeat(seq):null}
function phaseHighlight(seq,phase){const m=seq.highlight,moreAbility=seq.phases.slice(seq.index+1).includes('ability'),moreSupport=seq.phases.slice(seq.index+1).includes('support');if(['ability','skill-strike'].includes(phase)&&!moreAbility&&m.abilityReverse&&abilitySeat(seq)===seq.result.preSupportWinner)return 'ability';if(phase==='support'&&!moreSupport&&m.supportReverse)return 'support';if(phase==='support'&&!moreSupport&&m.wallSave)return 'wall';if(phase==='final'&&m.wallSave)return 'wall';if(['decision','verdict','done'].includes(phase))return m.tier;return 'normal'}
function hHasSeal(h){return h.supportIds.some((id,i)=>id==='seal'&&h.supportActive[i])}
function phaseDuration(seq,phase){const m=seq.highlight;if(phase==='ability'&&abilitySeat(seq)!==null)return phaseHighlight(seq,phase)==='ability'?3000:2800;if(phase==='support'&&['support','wall'].includes(phaseHighlight(seq,phase)))return 3000;if(phase==='final'&&(m.wallSave||hHasSeal(seq.result)))return 1200;if(phase==='verdict'&&m.finalReverse)return 2800;if(phase==='verdict'&&(m.wallSave||m.supportReverse))return 2700;return REVEAL_DELAYS[phase]}
// Leave half a second to see the changed power after an ability/support band
// has faded, before the next strike or final power comparison begins.
function actionCutinDuration(seq,phase){return phaseDuration(seq,phase)-500}
function advanceReveal(seq,skip=false){
 if(revealSeq!==seq||!reveal||seq.result!==reveal||seq.phases[seq.index]==='done')return;
  if(skip)stopGameSE();
  if(homeConfirmDialog.open&&!skip){clearTimeout(revealTimer);revealTimer=setTimeout(()=>advanceReveal(seq),150);return}
 clearTimeout(revealTimer);revealTimer=null;clearCutin();
 seq.index=skip?seq.phases.length-1:Math.min(seq.index+1,seq.phases.length-1);
 const phase=seq.phases[seq.index],h=seq.result,m=seq.highlight,tie=h.winner===null,hero=i=>({seat:i,c:cc(h.cards[i])});
 if(phase==='ability'){
  const i=abilitySeat(seq);
  if(i!==null){const c=cc(h.cards[i]),em=phaseHighlight(seq,phase);
   showCutin('ability',em==='ability'?'能力で形勢逆転！':`第${h.round+1}戦　固有技発動！`,c.skill,`戦力 ＋${h.bonus[i]}`,actionCutinDuration(seq,phase),'p'+i+(em==='ability'?' high-stakes':''),em,[hero(i)],characterFx(c.id)[0],null,characterFx(c.id));
  }
 }
 if(phase==='support'){
  const i=supportSeat(seq),mutual=i==='mutual',id=mutual?'counter':h.supportIds[i],state=mutual?'mutual':h.cancelled[i]?'cancelled':h.supportActive[i]?'active':'fail';
   const visual=supportFx(id,state==='cancelled'?'active':state);
   const title=mutual?'最後の切り返し ×2':supportInfo(id)?.name;
   const sub=mutual?'双方の切り返しが相殺・加点なし':state==='cancelled'?'相手が切り札を使用 → 効果判定':supportResult(h,i);
   const heroes=mutual?[hero(0),hero(1)]:[hero(i)];
   showCutin('support',`第${h.round+1}戦　切り札${state==='fail'?' 不発':state==='mutual'?' 相殺':state==='cancelled'?' 判定待ち':' 発動！'}`,title,sub,actionCutinDuration(seq,phase),mutual?'':'p'+i,phaseHighlight(seq,phase),heroes,visual[0],null,visual);
 }
 if(phase==='verdict'){
  const title=tie?(m.wallSave?'鉄壁で拮抗！':'互角！'):cc(h.cards[h.winner]).name+'の勝利！';
  const relation=h.tieBreak!==null?`・相性 ${typeInfo(cc(h.cards[h.tieBreak])).name} ＞ ${typeInfo(cc(h.cards[1-h.tieBreak])).name}`:'';
  showCutin('verdict',`第${h.round+1}戦 勝利判定`,title,tie?'':m.finalReverse?'最終戦・逆転！':relation?relation.slice(1):'WINNER',phaseDuration(seq,phase),(tie?'tie':'p'+h.winner)+(h.point===3||m.finalReverse?' high-stakes':''),m.tier,tie?[hero(0),hero(1)]:[hero(h.winner)],verdictEffect(h,m));
 }
 render();
  // A single sound event per presentation phase (never on render/reconnect).
  if(phase==='first'||phase==='second')playGameSE('reveal');
  else if(phase==='base-strike-first'||phase==='base-strike-second'){playGameSE('swing');playGameSE('hit',.25)}
  else if(phase==='skill-strike'){playGameSE('power-swing');playGameSE('power-hit',.28)}
  else if(phase==='final'){if(m.wallSave)playGameSE('guard');else if(hHasSeal(h))playGameSE('power-down');else if(h.supportBoost.some(v=>v>0))playGameSE('power-up')}
  else if(phase==='decision'&&!tie)playGameSE('defeat-card');
  else if(phase==='verdict')playGameSE(tie?'round-draw':m.finalReverse||m.supportReverse||m.abilityReverse?'reversal':'round-win');
  else if(phase==='done'&&!tie)playGameSE('point');
  if(phase!=='done')revealTimer=setTimeout(()=>advanceReveal(seq),phaseDuration(seq,phase));
}
function revealPresentation(g,h){
 if(revealSeq?.result===h)return revealSeq;
 clearRevealSequence();clearCutin();closeDetail();if(supportDetailDialog.open)supportDetailDialog.close();
 const first=(g.draftFirst+h.round)%2;
 const seq={result:h,phases:sequencePhases(h,first),abilitySeats:abilitySeats(h,first),supportSeats:supportSeats(h,first),index:0,first,lastRendered:null,highlight:classifyHighlight(h,concealedScoreView(g,h).scores)};
 revealSeq=seq;revealTimer=setTimeout(()=>advanceReveal(seq),REVEAL_DELAYS.locked);return seq;
}
function concealedScoreView(g,h){
 const history=g.history.filter(r=>r.round<h.round),scores=[0,0],used=[[],[]];
 for(const r of history){if(r.winner!==null)scores[r.winner]+=r.point;for(let i=0;i<2;i++)used[i].push(r.cards[i])}
 return {...g,phase:'battle',round:h.round,scores,used,history};
}
function renderHandover(g){
 const isSupport=g.phase==='support';
 setScreen(`${scorebar(g)}${pointsbar(g)}<section class="handover"><span class="handover-round">${isSupport?'切り札選択':`第${g.round+1}戦 / 全5戦 · 勝利で ${g.roundPoints[g.round]}点`}</span><span class="lock" aria-hidden="true">🔒</span><b>${esc(name(seat))}に交代</b><p>端末を渡してください。<br>相手が何を選んだかは見えません。</p><button class="primary" data-act="handover">準備OK・選択する</button></section>`,'handover')
}
const battleInfoDialog=document.createElement('dialog');battleInfoDialog.id='battle-info-dialog';battleInfoDialog.className='battle-info-dialog';battleInfoDialog.setAttribute('aria-labelledby','battle-info-title');battleInfoDialog.innerHTML='<div class="dialog-head"><h2 id="battle-info-title"></h2><button type="button" class="mini" data-close-battle-info>閉じる</button></div><div id="battle-info-body"></div>';document.body.append(battleInfoDialog);
let battleInfoKind=null,battleInfoKey=null,battleInfoSignature='';
function closeBattleInfo(){const kind=battleInfoKind;if(battleInfoDialog.open)battleInfoDialog.close();battleInfoKind=null;battleInfoKey=null;battleInfoSignature='';if(kind&&app.dataset.phase==='battle')app.querySelector(`[data-battle-info="${kind}"]`)?.focus({preventScroll:true})}
function currentBattleInfoKey(){return game?.phase==='battle'&&!reveal&&!handover?`${mode}:${onlineMatchId??''}:${game.round}:${seat}`:null}
function battleInfoButtons(g){const h=g.history.at(-1);return `<nav class="battle-info-controls" aria-label="対戦情報"><button type="button" data-battle-info="history"><b>戦績確認</b><small>${h?'前戦 '+historyResult(h,seat):'前戦なし'} · ${g.history.length}/5</small></button><button type="button" data-battle-info="opponent"><b>相手のカード</b><small>残り${available(g,1-seat).length}枚</small></button></nav>`}
function battleSupportButton(g){const remaining=g.supports[seat].filter(id=>!g.supportUsed[seat].includes(id)).length;return `<button type="button" data-battle-info="support" data-support-remaining="${remaining}" class="${remaining?'has-support':''}${useSupport?' selected':''}"><b>切り札</b><small>${remaining?'未使用'+remaining+'枚':'使用済み'}${useSupport?' · 選択中':''}</small></button>`}
function hiddenSupportBack(){return `<div class="battle-support-entry hidden-support-entry"><div class="support-card trump-card battle-trump-card hidden-support-back" aria-label="相手の切り札 未使用・非公開"><div class="hidden-support-art" aria-hidden="true">◆</div><b>非公開</b><small>未使用 · 1枚</small></div><span class="hidden-support-caption">使用時に公開</span></div>`}
function battleSupportEntry(g,i,id){const s=supportInfo(id),used=g.supportUsed[i].includes(id),own=i===seat,canChoose=own&&!used&&isActionable(g),chosen=canChoose&&useSupport===id,round=g.history.find(h=>h.supportIds?.[i]===id)?.round;const status=used?(round!==undefined?`${round+1}戦使用済`:'使用済'):chosen?'選択中':'未使用';const face=`${supportCardFace(s)}<span class="trump-battle-status">${status}</span>`;return `<div class="battle-support-entry${used?' spent':''}${chosen?' selected':''}">${canChoose?`<button type="button" class="support-card trump-card battle-trump-card battle-support-toggle${chosen?' selected':''}" data-battle-support="${esc(id)}" aria-pressed="${chosen}">${face}</button>`:`<div class="support-card trump-card battle-trump-card battle-support-readonly${used?' spent':''}">${face}</div>`}<button type="button" class="battle-support-detail" data-support-detail="${esc(id)}" aria-label="${esc(s.name+'の詳細')}">詳しく ›</button></div>`}

function refreshBattleInfo(){if(!battleInfoDialog.open&&!battleInfoKind)return;const key=currentBattleInfoKey();if(!key||key!==battleInfoKey){closeBattleInfo();return}const g=game,body=$('battle-info-body');$('battle-info-title').textContent={history:'戦績確認',opponent:'相手のカード',support:'切り札'}[battleInfoKind];let html='';if(battleInfoKind==='history'){html=previousBattle(g)}else if(battleInfoKind==='opponent'){const i=1-seat;html=`<section class="opponent-roster card-tracker"><div class="roster-head"><b>${esc(name(i))}</b><span>残り${available(g,i).length}枚</span></div><div class="chiplane">${[...available(g,i),...g.hands[i].filter(id=>g.used[i].includes(id))].map(id=>chip(id,roundUsed(g,i,id))).join('')}</div></section>`}else{html=`<p class="battle-support-hint">自分の切り札をタップして選択・解除。${g.supportVisibility==='hidden'?'相手の切り札は使用時まで非公開。':'両者の切り札は公開されています。'}</p><div class="battle-support-columns">${[seat,1-seat].map(i=>`<section><h3>${i===seat?'自分':esc(name(i))}の切り札</h3>${g.supportHidden?.[i]?hiddenSupportBack():g.supports[i].map(id=>battleSupportEntry(g,i,id)).join('')}</section>`).join('')}</div>`}if(html!==battleInfoSignature){const oldFocus=document.activeElement,focusId=oldFocus?.dataset?.battleSupport,scroll=body.scrollTop;body.innerHTML=html;body.scrollTop=scroll;battleInfoSignature=html;if(focusId)body.querySelector(`[data-battle-support="${focusId}"]`)?.focus({preventScroll:true})}}
function openBattleInfo(kind){const key=currentBattleInfoKey();if(!key||!['history','opponent','support'].includes(kind))return;battleInfoKind=kind;battleInfoKey=key;battleInfoSignature='';refreshBattleInfo();if(!battleInfoDialog.open)battleInfoDialog.showModal()}
battleInfoDialog.addEventListener('click',e=>{const b=e.target.closest('button');if(e.target===battleInfoDialog||b?.hasAttribute('data-close-battle-info')){closeBattleInfo();return}if(!b||b.disabled)return;if(b.hasAttribute('data-battle-support')){const id=b.dataset.battleSupport;if(currentBattleInfoKey()!==battleInfoKey||!isActionable(game)||!game.supports[seat].includes(id)||game.supportUsed[seat].includes(id))return;useSupport=useSupport===id?null:id;const info=app.querySelector('[data-battle-info="support"]');if(info)info.outerHTML=battleSupportButton(game);refreshBattleInfo();return}if(b.hasAttribute('data-support-detail'))openSupportDetail(b.dataset.supportDetail);else if(b.hasAttribute('data-view-card'))openCardDetail(Number(b.dataset.viewCard));else if(b.dataset.act==='history')openResultDetail()});
battleInfoDialog.addEventListener('close',()=>{if(battleInfoDialog.open)return;const kind=battleInfoKind;battleInfoKind=null;battleInfoKey=null;battleInfoSignature='';if(kind&&app.dataset.phase==='battle')app.querySelector(`[data-battle-info="${kind}"]`)?.focus({preventScroll:true})});
function usedHandCard(g,id){const n=roundUsed(g,seat,id),markup=cardMarkup(id,false);return markup.replace(' preview-only',' preview-only used').replace('</button>',`<span class="used-hand-label">第${n}戦 使用済</span></button>`)}
function renderBattle(g){
 const allowed=isActionable(g),current=g.roundPoints[g.round];if(handover){renderHandover(g);return}
 const waiting=g.committed[seat],heading=waiting?'相手の選択待ち':mode==='online'&&onlinePending?'送信中…':mode==='online'&&!onlineReady?'再接続を待っています':mode==='local'?name(seat)+'の番':'カードを選ぼう';
 const priorBattle=app.dataset.phase==='battle',scrollY=window.scrollY,scrollX=window.scrollX,oldFocus=document.activeElement,focusCard=oldFocus?.dataset?.card,focusInfo=oldFocus?.dataset?.battleInfo;
 setScreen(`<div class="phase-head battle-phase ${current===3?'high-stakes':''}"><div><div class="battle-kicker">第${g.round+1}戦 / 全5戦${g.round===4?' · 最終決戦':''}</div><h2>${esc(heading)}</h2></div><span class="stake"><small>勝利で</small><b>${current}</b>点</span></div>${scorebar(g)}${pointsbar(g)}${battleInfoButtons(g)}${waiting?`<section class="waiting"><b>カード確定</b><p>相手も確定すると対戦開始。${g.supportVisibility==='hidden'?'使用まで非公開。':''}</p><div class="dots" aria-hidden="true"><i></i><i></i><i></i></div></section><div class="actionbar battle-actionbar">${battleSupportButton(g)}<button class="primary" disabled>相手の確定待ち</button></div>`:`<div class="cardgrid hand">${available(g,seat).map(id=>cardMarkup(id,allowed,publicAbilityReady(cc(id),g,seat))).join('')}${g.hands[seat].filter(id=>g.used[seat].includes(id)).map(id=>usedHandCard(g,id)).join('')}</div><div class="actionbar battle-actionbar">${battleSupportButton(g)}<button class="primary" data-act="confirm" ${selected===null||!allowed?'disabled':''}>${selected!==null?esc(cc(selected)?.name)+'で確定する':'カードを選んで確定'}</button></div>`}${statusLine()}`,'battle');
 if(battleInfoDialog.open)refreshBattleInfo();else if(priorBattle){const target=focusCard!==undefined?app.querySelector(`[data-card="${focusCard}"]`):focusInfo?app.querySelector(`[data-battle-info="${focusInfo}"]`):null;target?.focus({preventScroll:true});window.scrollTo(scrollX,scrollY)}
}
function supportResult(h,i){const id=h.supportIds[i];if(h.mutualCounter)return '相殺・加点なし（使用済み）';if(h.cancelled[i])return '無効化（使用済み）';if(!h.supportActive[i])return '不発（使用済み）';if(id==='swap')return `基本 ${h.base[i]}→${h.finalBase[i]}、能力 ${h.bonus[i]}→${h.finalBonus[i]}`;if(id==='counter')return '相手切り札無効・戦力＋1';if(id==='seal')return '相手の固有能力 −'+h.supportReduction[1-i];if(id==='wall')return '戦力差'+Math.abs(h.power[0]-h.power[1])+'を引き分けに';return '戦力 ＋'+h.supportBoost[i]}
function renderReveal(g,h){
 const seq=revealPresentation(g,h),phase=seq.phases[seq.index],m=seq.highlight,verdict=['decision','verdict','done'].includes(phase),final=verdict||phase==='final',ability=final||phase==='ability'||phase==='skill-strike'||phase==='support',stance=!$('battle-cutin').hidden&&$('battle-cutin').dataset.fxStage==='stance',shownSupport=final||phase==='support'&&!stance&&seq.phases.slice(seq.index+1).indexOf('support')===-1,tie=h.winner===null;
 const first=seq.first,second=1-first,fresh=seq.lastRendered!==seq.index;
 seq.lastRendered=seq.index;
 const abilityIndex=seq.phases.slice(0,seq.index+1).filter(p=>p==='ability').length-(stance&&phase==='ability'?1:0);
 const shownBonus=i=>final||shownSupport||phase==='support'||['ability','skill-strike'].includes(phase)&&seq.abilitySeats.slice(0,abilityIndex).includes(i)?h.bonus[i]:0;
 const striker=strikeSeat(seq),strike=phase==='skill-strike'?'skill':striker!==null?'base':'none';
 const visible=i=>!['locked','first'].includes(phase)||(phase==='first'&&i===first);
 const title=verdict?(phase==='done'?(tie?'引き分け！':name(h.winner)+'の勝利！'):'勝敗確定'):({locked:'両者のカード確定！',first:name(first)+' カードオープン！',second:name(second)+' カードオープン！','base-strike-first':cc(h.cards[first]).name+'の攻撃！','base-strike-second':cc(h.cards[second]).name+'の攻撃！','skill-strike':cc(h.cards[abilitySeat(seq)])?.skill+' 強攻撃！',ability:phaseHighlight(seq,phase)==='ability'?'能力で形勢逆転！':abilitySeat(seq)!==null?cc(h.cards[abilitySeat(seq)]).skill+' 発動！':'固有能力 判定',support:phaseHighlight(seq,phase)==='support'?'切り札で逆転！':phaseHighlight(seq,phase)==='wall'?'鉄壁発動！':m.allSupportFailed&&shownSupport?'切り札 不発':'切り札 判定',final:m.wallSave?'鉄壁で防御！':hHasSeal(h)?'能力封じ・最終戦力':'最終戦力 比較'})[phase];
 const relation=h.tieBreak!==null&&h.tieBreak!==undefined?`${typeInfo(cc(h.cards[h.tieBreak])).name} ＞ ${typeInfo(cc(h.cards[1-h.tieBreak])).name}`:'';
 const finalNote=h.ironWall!==null&&h.ironWall!==undefined?`鉄壁発動！ 戦力差${Math.abs(h.power[0]-h.power[1])}のため引き分け。`:relation?`同戦力：${relation} の相性で判定。`:tie?'同戦力・同タイプ。両者0点。':'最終戦力の高い方が勝利。';
 const note=final?(phase==='done'&&m.finalReverse?`最終戦で総合逆転！ ${finalNote}`:finalNote):({locked:'相手のカードはまだ伏せたままです。',first:'もう片方のカードは…？',second:'両者の基本戦力が公開された！','base-strike-first':'基本の力で先制攻撃！','base-strike-second':'基本の力で反撃！','skill-strike':'固有能力の力で強攻撃！',ability:abilitySeat(seq)!==null?'条件を満たす固有能力が発動！':'今回は固有能力の発動なし。',support:'切り札を加算・減算し、最終戦力を計算。'})[phase];
 const shown=phase==='done'?{...g,round:h.round,phase:'battle'}:concealedScoreView(g,h);
 const openCount=phase==='locked'?0:phase==='first'?1:2;
 const obscuredHeading=(phase==='verdict'||phase==='support'||phase==='ability'&&abilitySeat(seq)!==null);
 setScreen(`<div class="duel-hud">${scorebar(shown)}${pointsbar(shown)}</div><section class="reveal staged-reveal" data-reveal-stage="${seq.index}" data-reveal-phase="${phase}" data-ability-seat="${abilitySeat(seq)??'none'}" data-strike="${strike}" data-strike-seat="${striker??'none'}" data-highlight="${stance?'normal':phaseHighlight(seq,phase)}" data-reveal-round="${h.round+1}" data-open-count="${openCount}" data-first-seat="${first}">
 <div class="reveal-round">第${h.round+1}戦 <span>勝利で ${h.point}点</span></div><h2 class="reveal-heading${obscuredHeading?' cutin-underlay':''}">${esc(title)}${phase==='done'&&!tie?'　+'+h.point+'点':''}</h2>
 <div class="duel">${[0,1].map(i=>{
  const c=cc(h.cards[i]),open=visible(i),flip=fresh&&((phase==='first'&&i===first)||(phase==='second'&&i===second));
  const cls='duel-side p'+i+(verdict&&h.winner===i?' win':'')+(open?' open-card '+esc(c.type):' closed-card')+(flip?' flip-in':'');
  const impact=striker!==null?(striker===i?'attack':'hit'):phase==='final'&&m.wallSave&&h.ironWall===i?'guard':'none';
  const sealed=phase==='final'&&h.supportIds[1-i]==='seal'&&h.supportActive[1-i]&&h.supportReduction[i]>0;
  const defeated=verdict&&!tie&&h.winner!==i;
  const face=open?`${typeBadge(c)}${portrait(c,true)}<div class="character">${esc(c.name)}</div>`:`<div class="card-cover" aria-label="伏せたカード"><span class="cover-icon">⚔</span><b>ボドバト</b><small>カード待機中</small></div>`;
  const s=supportInfo(h.supportIds[i]);
  const effect=s?supportResult(h,i):'';
  const supportNote=shownSupport&&s?`<div class="bonus support-result${h.supportActive[i]?' activated':' inactive'}">${supportIcon[s.id]} ${esc(s.name)}：${esc(effect)}</div>`:'<div class="bonus support-result support-empty" aria-hidden="true"></div>';
  const reduction=shownSupport&&h.supportReduction[i]>0?` − 封じ ${h.supportReduction[i]}`:'';
  const boost=shownSupport&&h.supportBoost[i]>0?` ＋ 切り札 ${h.supportBoost[i]}`:'';
  const displayBase=shownSupport?h.finalBase[i]:c.power,displayBonus=shownSupport?h.finalBonus[i]:shownBonus(i);
  const stats=ability?`<div class="duel-number${fresh&&['ability','support','final'].includes(phase)?' power-rise':''}">${shownSupport?h.power[i]:c.power+shownBonus(i)}</div><div class="calc">基本 ${displayBase} ＋ 能力 ${displayBonus}${reduction}${boost}</div><div class="bonus${displayBonus>0?' activated':''}">${displayBonus>0?esc(c.skill)+' 発動！':['ability','skill-strike'].includes(phase)&&seq.abilitySeats.includes(i)&&!seq.abilitySeats.slice(0,abilityIndex).includes(i)?'能力判定待ち':'能力未発動'}</div>${supportNote}`:(open?`<div class="pending-power">基本 ${c.power}</div><div class="pending-skill">${esc(c.skill)}</div>`:`<div class="pending-power">？</div><div class="pending-skill">未公開</div>`)+`<div class="bonus" aria-hidden="true"></div><div class="bonus support-result support-empty" aria-hidden="true"></div>`;
  return `${i===1?'<span class="vs">VS</span>':''}<div class="${cls}" data-reveal-seat="${i}" data-impact="${impact}" data-sealed="${sealed}" data-defeated="${defeated}"><div class="name"><span class="duel-player-label">${esc(name(i))}</span>${defeated?'<span class="defeated-label">敗北</span>':''}</div><div class="reveal-face">${face}</div>${impact==='guard'?'<div class="impact-shield" aria-hidden="true">🛡</div>':''}${sealed?'<div class="impact-seal" aria-hidden="true">能力封じ</div>':''}<div class="reveal-calculation">${stats}</div></div>`;
 }).join('')}</div><p class="reveal-note">${esc(note)}</p><div class="reveal-actions"><button type="button" class="secondary" data-act="skip-reveal" ${phase==='done'?'hidden':''}>演出を早送り</button><button class="primary" data-act="reveal-next" ${phase!=='done'?'disabled':''}>${phase!=='done'?'勝負演出中…':g.phase==='end'?'最終結果へ':'次の勝負へ'}</button></div></section>${statusLine()}`,'reveal');
}
function victoryTeam(g,i){return `<section class="victory-team p${i}" data-result-seat="${i}"><div class="victory-team-heading"><h3>${esc(name(i))}のチーム</h3><span>${g.formation==='random'?'配布6枚':'ドラフト6枚'}</span></div><div class="victory-cards">${g.hands[i].map(id=>{const c=cc(id);return `<button type="button" class="victory-card tcard ${esc(c.type)}" data-result-character="${id}" data-view-card="${id}" style="--accent:${typeColor(c)};--win-delay:${120+g.hands[i].indexOf(id)*125}ms" aria-label="${esc(c.name)}のカード詳細">${portrait(c)}<b>${esc(c.name)}</b>${typeBadge(c)}</button>`}).join('')}</div></section>`}
function renderEnd(g){
 const tie=g.winner===null,winner=tie?'引き分け！':name(g.winner)+' WIN！',seats=tie?[0,1]:[g.winner];
 setScreen(`<section class="end victory-page ${tie?'victory-draw':'winner-p'+g.winner}" data-result-winner="${tie?'draw':g.winner}"><div class="victory-backdrop" aria-hidden="true"></div>${tie?'':`<div class="victory-confetti" aria-hidden="true">${Array.from({length:36},(_,n)=>`<i style="--x:${(n*37)%100}%;--d:${(n%11)*80}ms;--r:${n*53}deg;--confetti:${['#ffce63','#fff3b2','#e5a547','#aee5ff','#f7c4ff'][n%5]}"></i>`).join('')}</div>`}<div class="end-banner victory-banner">${tie?'':'<div class="victory-crown" aria-hidden="true">♛</div>'}<div class="eyebrow">FINAL RESULT · ${esc(formatName(activeFormat()))}</div><h2>${esc(winner)}</h2><div class="victory-score"><div><span>${esc(name(0))}</span><strong>${g.scores[0]}</strong></div><b>:</b><div><span>${esc(name(1))}</span><strong>${g.scores[1]}</strong></div></div></div><div class="victory-teams">${seats.map(i=>victoryTeam(g,i)).join('')}</div><button type="button" class="secondary victory-detail" data-act="end-detail">5戦の対戦詳細を見る ›</button><div class="end-actions"><button class="primary" data-act="replay" ${mode==='online'&&(!onlineReady||onlinePending||onlineRematchReady[seat])?'disabled':''}>${mode==='online'&&onlineRematchReady[seat]?'相手の再戦待ち':'もう一度遊ぶ'}</button><button class="secondary" data-act="go-home">${mode==='online'?'退出してロビーへ':'タイトルへ'}</button></div>${statusLine()}</section>`,'end');
 if(!endSoundPlayed){endSoundPlayed=true;playGameSE(tie?'final-draw':mode==='local'||g.winner===seat?'final-win':'final-loss')}
}
function openResultDetail(){if(!game||reveal||!['battle','end'].includes(game.phase)||!game.history.length)return;const d=$('result-detail-dialog');$('result-detail-title').textContent=game.phase==='end'?'対戦詳細':'これまでの対戦履歴';$('result-detail-rows').innerHTML=`<div class="history-dialog-labels"><b>${esc(name(0))}</b><b>${esc(name(1))}</b></div>${game.history.map(h=>`<section class="history-detail-round"><h3>第${h.round+1}戦 · ${h.point}点${h.winner===null?' · 引き分け':''}</h3><div class="history-pair">${[0,1].map(i=>historySide(h,i,true)).join('')}</div></section>`).join('')}`;if(!d.open)d.showModal()}
function render(){
 if(finalSupportDialog.open&&!validFinalSupportRequest())closeFinalSupportConfirm(false);
 if($('result-detail-dialog').open&&(!game||reveal||handover||!['battle','end'].includes(game.phase)))$('result-detail-dialog').close();
 if(detailDialog.open&&((detailState?.pick&&!canChooseDetail())||handover))closeDetail();
 if(supportDetailDialog.open&&(!game||!['draft','battle','support'].includes(game.phase)||handover||reveal))supportDetailDialog.close();
 if(!game){if(mode==='online'){badge('オンライン');setScreen(`<section class="waiting"><b>オンライン接続中</b><p>${esc(notice||'対戦情報を取得しています…')}</p><div class="dots"><i></i><i></i><i></i></div><button type="button" class="secondary" data-act="go-home">ロビーへ戻る</button></section>`,'connecting');return}home();return}
 badge((mode==='online'?'オンライン':mode==='cpu'?'CPU対戦':'1台2人')+' · '+formatName(activeFormat())+(game.formation==='random'?' · ランダム':''));
 if(randomIntroPending&&game.phase==='support'){renderRandomIntro(game);return}
 if(stageSequence){refreshOnlineStatus();return}
 if(!reveal&&maybeChapter(game))return;
 if(reveal)renderReveal(game,reveal);else if(game.phase==='draft')renderDraft(game);else if(game.phase==='support')renderSupport(game);else if(game.phase==='battle'){if(!handover)maybeRoundIntro(game);renderBattle(game)}else renderEnd(game)
}
function scheduleCPU(){
 if(homeConfirmDialog.open)return;
 if(mode!=='cpu'||!local||randomIntroPending||reveal||stageSequence||app.inert||cpuTimer!==null||local.phase==='end')return;
 const can=local.phase==='draft'?local.draftTurn===1:local.phase==='support'?!local.supportCommitted[1]:!local.committed[1];
 if(!can)return;
 const act=chooseCpu(local,1,difficulty);if(!act)return;
 const target=local,phase=local.phase,round=local.round,draftIndex=local.draftIndex;
 const delay=phase==='draft'?(draftIndex===0?1500:1150)+Math.floor(Math.random()*651):1100+Math.floor(Math.random()*401);
 cpuTimer=setTimeout(()=>{cpuTimer=null;if(local!==target||local.phase!==phase||local.round!==round||local.draftIndex!==draftIndex||reveal)return;localAction(1,act)},delay);
}
function syncLocal(previousPhase=null,previousRound=null,previousHistory=0,actor=null){
 const previousSelection=selected,previousUse=useSupport,previousSupport=selectedSupport;
 if(mode==='local'){
  if(local.phase==='draft'){seat=local.draftTurn;handover=false}
  else if(local.phase==='support'){
   if(previousPhase!=='support'){seat=local.draftFirst;handover=true}
   else if(actor!==null&&local.supportCommitted[actor]&&!local.supportCommitted[1-actor]){seat=1-actor;handover=true}
  }else if(local.phase==='battle'){
   if(previousPhase!=='battle'||local.history.length>previousHistory||previousRound===null){seat=local.round%2;handover=true}
   else if(actor!==null&&local.committed[actor]&&!local.committed[1-actor]){seat=1-actor;handover=true}
  }else handover=false;
 }else seat=0;
 game=viewFor(local,seat);
 if(game.history.length>previousHistory)reveal=game.history.at(-1);
 const keep=mode==='cpu'&&actor===1&&previousPhase==='battle'&&local.phase==='battle'&&local.round===previousRound&&!local.committed[0];
 selected=keep&&available(local,0).includes(previousSelection)?previousSelection:null;
 useSupport=keep&&local.supports[0].includes(previousUse)&&!local.supportUsed[0].includes(previousUse)?previousUse:null;
 selectedSupport=mode==='cpu'&&actor===1&&previousPhase==='support'&&local.phase==='support'&&!local.supportCommitted[0]?previousSupport:[];
 render();scheduleCPU();
}
function localAction(actor,action){
 const prev=local.phase,round=local.round,len=local.history.length;
 if(applyAction(local,actor,action)){if(action.type==='draft')playGameSE('draft');notice='';syncLocal(prev,round,len,actor)}
}
function startLocal(kind){
 resetCpu();resetPresentation();supportRosterOpen=false;draftTurnShown=-1;mode=kind;difficulty=homeDifficulty;names=kind==='cpu'?['あなた','CPU']:['プレイヤー1','プレイヤー2'];seat=0;selected=null;selectedSupport=[];useSupport=null;notice='';reveal=null;handover=false;local=createGame({format:'standard',formation:homeFormation,supportVisibility:'hidden'});randomIntroPending=local.formation==='random';supportRosterOpen=randomIntroPending&&!window.matchMedia('(orientation:landscape) and (max-height:500px)').matches;syncLocal();
}
function onlineAction(action){
 if(mode!=='online'||!isActionable(game)||!onlineClient)return false;
 return onlineClient.send(action);
}
function applyPlayerAction(actor,action){if(mode==='online')return onlineAction(action);localAction(actor,action)}
function onlineState(state){
 if(mode!=='online'||!state?.game||state.game.ruleVersion!==4||state.game.format!==homeFormat||(state.game.formation||'draft')!==homeFormation||onlineLeaving)return;
 const currentReveal=reveal,prior=game,next=state.game,changedMatch=onlineMatchId!==null&&onlineMatchId!==state.matchId;
 if(changedMatch){resetPresentation();reveal=null;draftTurnShown=-1;supportRosterOpen=false;selected=null;selectedSupport=[];useSupport=null;closeDetail();const d=$('result-detail-dialog');if(d.open)d.close()}
 seat=state.seat;names=Array.isArray(state.names)&&state.names.length===2?state.names:['プレイヤー1','プレイヤー2'];onlineMatchId=state.matchId;
 onlineReady=state.connected?.[seat]!==false;onlineOpponent=state.connected?.[1-seat]!==false;onlinePending=!!state.pending;onlineRematchReady=Array.isArray(state.rematchReady)?state.rematchReady:[false,false];
 const moved=!prior||changedMatch||prior.phase!==next.phase||prior.draftIndex!==next.draftIndex||prior.round!==next.round;
 if(prior&&!changedMatch&&prior.phase==='draft'&&next.draftIndex===prior.draftIndex+1)playGameSE('draft');
 if(!changedMatch&&prior&&next.history.length>prior.history.length){reveal=next.history.at(-1);selected=null;selectedSupport=[];useSupport=null}
 else if(moved||next.committed?.[seat]&&next.phase==='battle'||next.supportCommitted?.[seat]&&next.phase==='support'){selected=null;selectedSupport=[];useSupport=null}
 game=next;handover=false;
 if((!prior||changedMatch)&&next.formation==='random'&&next.phase==='support'&&!next.supportCommitted?.[seat])randomIntroPending=true;
 if(next.phase!=='support')randomIntroPending=false;
 // Someone on another device may finish the intro first. The newest public
 // draft state wins: finish the cosmetic intro immediately rather than hide
 // the updated pool or delay progress through the next actual turn.
 if(stageSequence&&stageSequence.n<=2&&(next.phase!=='draft'||next.draftIndex>0)){stageSequence=null;clearCutin();stageShown=Math.max(stageShown,2);rememberStage()}
 if(next.phase!=='draft'&&!$('battle-cutin').hidden&&$('battle-cutin').dataset.kind==='draft-turn')clearCutin();if(reveal&&reveal===currentReveal&&!changedMatch){refreshOnlineStatus();return}render();
}
async function startOnline(){
 resetCpu();resetPresentation();mode='online';game=null;local=null;handover=false;onlineReady=false;onlineOpponent=false;onlinePending=false;onlineLeaving=false;onlineMatchId=null;onlineRematchReady=[false,false];notice='オンライン接続中…';render();
 const gen=++onlineGeneration;
 try{const {connectOnline}=await import('./online.mjs?v=moe7trump3');if(mode!=='online'||gen!==onlineGeneration)return;
  onlineClient=connectOnline({format:homeFormat,formation:homeFormation,onState:state=>{if(gen===onlineGeneration)onlineState(state)},onStatus:status=>{if(mode!=='online'||gen!==onlineGeneration)return;notice=String(status?.message||'');onlineReady=!!status?.connected;onlinePending=!!status?.pending;if(reveal)refreshOnlineStatus();else render()}});
 }catch(e){notice='接続できませんでした。ロビーへ戻ってやり直してください。';onlineReady=false;render()}
}
function choose(id){
 if(!isActionable(game)||!['draft','battle'].includes(game.phase)||!Number.isInteger(id))return false;
 const ids=game.phase==='draft'?game.pool:available(game,seat);
 if(!ids.includes(id))return false;
 selected=id;render();
 // Preserve keyboard navigation after selection without moving screen position.
 app.querySelector(`[data-card="${id}"]`)?.focus({preventScroll:true});return true
}
function finalUnusedSupport(){
 if(!game||game.phase!=='battle'||game.format!=='standard'||game.supportCount!==1||game.round!==4||useSupport||mode==='cpu'&&seat!==0)return null;
 return game.supports[seat].find(id=>!game.supportUsed[seat].includes(id))??null;
}
function validFinalSupportRequest(){const r=finalSupportRequest;
 return !!(r&&r.mode===mode&&r.match===onlineMatchId&&r.local===local&&r.seat===seat&&r.card===selected&&r.support===finalUnusedSupport()&&!app.inert&&!stageSequence&&!reveal&&!handover&&isActionable(game)&&available(game,seat).includes(r.card));
}
function closeFinalSupportConfirm(restore=true){
 const wasOpen=finalSupportDialog.open;finalSupportRequest=null;
 if(wasOpen&&supportDetailDialog.open)supportDetailDialog.close();
 if(wasOpen)finalSupportDialog.close();
 if(wasOpen&&restore)app.querySelector('[data-act=confirm]')?.focus({preventScroll:true});
}
function showFinalSupportConfirm(id){
 if(finalSupportDialog.open)return;
 finalSupportRequest={mode,match:onlineMatchId,local,seat,card:selected,support:id};
 $('final-support-name').textContent=supportInfo(id).name;
 finalSupportDialog.showModal();
}
function finishFinalSupportConfirm(use){
 if(!validFinalSupportRequest()){closeFinalSupportConfirm();return}
 const r=finalSupportRequest;closeFinalSupportConfirm(false);
 applyPlayerAction(r.seat,{type:'play',card:r.card,support:use?r.support:null});
}
function confirmCard(){
 if(finalSupportDialog.open||app.inert||stageSequence||!isActionable(game)||!['draft','battle'].includes(game.phase)||selected===null)return;
 const act={type:game.phase==='draft'?'draft':'play',card:selected};
 if(game.phase==='battle'){if(!available(game,seat).includes(selected)||useSupport&&!game.supports[seat].includes(useSupport)||useSupport&&game.supportUsed[seat].includes(useSupport))return;
  const unused=finalUnusedSupport();if(unused){showFinalSupportConfirm(unused);return}
  act.support=useSupport;
 }
 applyPlayerAction(game.phase==='draft'?game.draftTurn:seat,act);
}
function closeHomeConfirm(resume=true){
 const focus=homeExitFocus;homeExitRequest=null;homeExitPending=false;homeExitFocus=null;homeConfirmDialog.removeAttribute('aria-busy');
 for(const b of homeConfirmDialog.querySelectorAll('button'))b.disabled=false;
 if(homeConfirmDialog.open)homeConfirmDialog.close();
 if(resume){if(focus?.isConnected)focus.focus({preventScroll:true});else $('home').focus({preventScroll:true});scheduleCPU()}
}
function leaveHome(){
 if(onlineLeaving||homeExitPending||homeConfirmDialog.open)return;
 if(!game&&mode!=='online'){resetCpu();resetPresentation();home();return}
 // The native dialog top layer blocks input without modifying the game, card
 // selection, history, information panels, or presentation's own inert state.
 homeExitRequest={mode,matchId:onlineMatchId,local};homeExitFocus=document.activeElement;
 $('home-confirm-heading').textContent='ホームへ戻りますか？';
 $('home-confirm-message').textContent=mode==='online'?(game?'オンライン対戦から退出してロビーへ戻ります。対戦相手も対戦終了となります。':'接続を中止してオンラインロビーへ戻ります。'):game?.phase==='end'?'対戦結果を閉じ、タイトルに戻ります。':'現在の対戦を終了してタイトルに戻ります。対戦の途中経過は保存されません。';
 resetCpu();homeConfirmDialog.showModal();homeConfirmDialog.querySelector('[data-home-cancel]').focus({preventScroll:true});
}
async function confirmHome(){
 const request=homeExitRequest;
 if(!request||homeExitPending||!homeConfirmDialog.open)return;
 if(request.mode!==mode||request.matchId!==onlineMatchId||request.local!==local){closeHomeConfirm(true);return}
 homeExitPending=true;homeConfirmDialog.setAttribute('aria-busy','true');for(const b of homeConfirmDialog.querySelectorAll('button'))b.disabled=true;
 if(mode==='online'){
  if(onlineLeaving)return;
  if(!onlineClient){++onlineGeneration;location.href='../../online/?game='+gameIdFor(homeFormat)+'&formation='+homeFormation+'&v=231-bodo-v4';return}
  onlineLeaving=true;render();
  try{if(await onlineClient.leave()===false){onlineLeaving=false;notice=notice||'退出できませんでした。もう一度お試しください。';render();closeHomeConfirm(true)}}catch(e){onlineLeaving=false;notice='退出できませんでした。もう一度お試しください。';render();closeHomeConfirm(true)}
  return;
 }
 closeHomeConfirm(false);resetCpu();resetPresentation();home();
}
homeConfirmDialog.addEventListener('click',e=>{if(homeExitPending)return;const b=e.target.closest('button');if(b?.hasAttribute('data-home-cancel'))closeHomeConfirm(true);else if(b?.hasAttribute('data-home-confirm'))confirmHome();else if(e.target===homeConfirmDialog){const r=homeConfirmDialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closeHomeConfirm(true)}});
homeConfirmDialog.addEventListener('cancel',e=>{e.preventDefault();if(!homeExitPending)closeHomeConfirm(true)});
homeConfirmDialog.addEventListener('close',()=>{if(!homeConfirmDialog.open&&homeExitRequest&&!homeExitPending)closeHomeConfirm(true)});

function act(action){
 switch(action){
 case 'home-rules':$('rules').click();break;
 case 'catalog':showCatalog();break;
  case 'random-next':if(randomIntroPending&&game?.phase==='support'){randomIntroPending=false;render();scheduleCPU()}break;
 case 'support-catalog':showSupportCatalog();break;
 case 'effects':showEffects();break;
 case 'start-online':location.href='../../online/?game='+gameIdFor('standard')+'&formation='+homeFormation+'&v=231-bodo-v4';break;
 case 'start-cpu':startLocal('cpu');break;
 case 'start-local':startLocal('local');break;
 case 'go-home':leaveHome();break;
 case 'confirm':confirmCard();break;
 case 'confirm-support':if(game?.phase==='support'&&isActionable(game)&&selectedSupport.length===game.supportCount)applyPlayerAction(seat,{type:'support',supports:selectedSupport.slice()});break;
 
 case 'handover':if(stageSequence)return;handover=false;selected=null;selectedSupport=[];useSupport=null;render();scheduleCPU();break;
 case 'skip-reveal':if(revealSeq)advanceReveal(revealSeq,true);break;
 case 'reveal-next':if(revealSeq?.phases[revealSeq.index]!=='done')return;stopGameSE();clearRevealSequence();clearCutin();reveal=null;selected=null;useSupport=null;render();scheduleCPU();break;
 case 'end-detail':case 'history':openResultDetail();break;
 case 'replay':if(mode==='online'){if(onlineReady&&!onlinePending&&!onlineRematchReady[seat])onlineClient?.rematch()}else startLocal(mode);break;
 }
}
app.addEventListener('click',e=>{
 const button=e.target.closest('button');if(app.inert||!button||button.disabled)return;
 if(button.hasAttribute('data-battle-info')){openBattleInfo(button.dataset.battleInfo);return}if(button.hasAttribute('data-formation')&&!game&&['draft','random'].includes(button.dataset.formation)){homeFormation=button.dataset.formation;home();return}if(button.hasAttribute('data-sample-card'))sampleCard(Number(button.dataset.sampleCard));else if(button.hasAttribute('data-sample-support'))sampleSupport(button.dataset.sampleSupport,button.dataset.sampleState);else if(button.hasAttribute('data-support-detail'))openSupportDetail(button.dataset.supportDetail);else if(button.hasAttribute('data-support')){if(game?.phase==='support'&&isActionable(game)&&game.supportCandidates.includes(button.dataset.support)){const id=button.dataset.support;if(selectedSupport.includes(id))selectedSupport=selectedSupport.filter(x=>x!==id);else if(game.supportCount===1)selectedSupport=[id];else if(selectedSupport.length<game.supportCount)selectedSupport=[...selectedSupport,id];render()}}else if(button.hasAttribute('data-card')){const id=Number(button.dataset.card);if(game?.phase==='battle'&&selected===id&&isActionable(game)){openCardDetail(id);return}if(choose(id)&&game.phase==='draft')openCardDetail(id,true)}else if(button.hasAttribute('data-view-card'))openCardDetail(Number(button.dataset.viewCard));else if(button.dataset.act)act(button.dataset.act)
});
document.addEventListener('pointerdown',unlockAudio,{passive:true});
 document.addEventListener('pointerup',unlockAudio,{passive:true});
 document.addEventListener('touchend',unlockAudio,{passive:true});
 document.addEventListener('keydown',unlockAudio);
 // click runs in the user activation itself, including native buttons, keyboard
 // activation and touch-generated clicks. Do not defer resume to a microtask.
 document.addEventListener('click',e=>{if(e.isTrusted)unlockAudio()},true);
document.addEventListener('visibilitychange',()=>bgm.visibility(document.hidden));
window.addEventListener('pagehide',()=>bgm.visibility(true));window.addEventListener('pageshow',()=>bgm.visibility(document.hidden));
 document.addEventListener('click',e=>{
  const b=e.target.closest?.('button');if(!e.isTrusted||!b||b.id==='title-start'||b.disabled||b.closest('[inert]')||b.hasAttribute('data-sample-card')||b.hasAttribute('data-sample-support')||b.hasAttribute('data-se-test')||b.hasAttribute('data-start-skip')||b.classList.contains('cutin-skip')||b.dataset.act==='skip-reveal')return;
  // Defer until the synchronous navigation/reset has completed. Programmatic
  // forwarding clicks and network re-renders never duplicate user input FX.
  const confirm=['confirm','confirm-support','start-cpu','start-local','start-online','replay','handover','random-next'].includes(b.dataset.act)||b.hasAttribute('data-final-support-use')||b.hasAttribute('data-final-support-skip')||b.id==='detail-confirm';
  const back=b.id==='home'||b.dataset.act==='go-home'||[...b.attributes].some(a=>a.name.startsWith('data-close-')||a.name.endsWith('-cancel'));
  queueMicrotask(()=>playGameSE(back?'back':confirm?'confirm':'select'));
 },true);
 const seDialog=$('se-settings-dialog'),seVolume=$('se-volume'),seOutput=$('se-value'),seMute=$('se-mute');
 const bgmVolume=$('bgm-volume'),bgmOutput=$('bgm-value');
 bgmVolume.addEventListener('input',()=>{bgm.setVolume(bgmVolume.value);bgmOutput.value=bgm.getVolume()+'%'});
 const refreshSeSettings=()=>{bgmVolume.value=String(bgm.getVolume());bgmOutput.value=bgm.getVolume()+'%';seVolume.value=String(getSeVolume());seOutput.value=getSeVolume()+'%';seMute.checked=isSeMuted()};
 $('se-settings').addEventListener('click',()=>{refreshSeSettings();if(!seDialog.open)seDialog.showModal()});
 seVolume.addEventListener('input',()=>{seOutput.value=setSeVolume(seVolume.value)+'%'});
 seMute.addEventListener('change',()=>{setSeMuted(seMute.checked);const m=$('fx-muted');if(m)m.checked=isSeMuted()});
 seDialog.addEventListener('click',async e=>{const b=e.target.closest?.('button');if(b?.hasAttribute('data-se-test')){
  if(isSeMuted()||getSeVolume()===0){$('se-test-status').textContent='SEミュート解除・音量を上げて試聴してください。';return}
  $('se-test-status').textContent='試聴中…';stopGameSE();void unlockGameSE();
  const played=await playGameSE('hit',0,{allowLate:true});
  $('se-test-status').textContent=played?'攻撃音を再生しました。':'再生を開始できませんでした。もう一度タップしてください。';
 }else if(b?.hasAttribute('data-close-se')||e.target===seDialog)seDialog.close()});
 seDialog.addEventListener('close',()=>{$('se-settings').focus({preventScroll:true})});
app.addEventListener('change',e=>{if(e.target.id==='fx-muted'){setSeMuted(e.target.checked);return}if(e.target.id==='difficulty'){homeDifficulty=e.target.value;try{localStorage.setItem('bodo-battle.difficulty',homeDifficulty)}catch{}}});
$('battle-start-cutin').querySelector('[data-start-skip]').addEventListener('click',()=>{if(stageSequence?.n===3){stopGameSE();stageSequence.finish()}});
$('battle-cutin').querySelector('.cutin-skip').addEventListener('click',()=>{stopGameSE();return app.dataset.phase==='effects'?clearCutin():stageSequence?stageSequence.finish():act('skip-reveal')});
$('home').addEventListener('click',leaveHome);
$('rules').addEventListener('click',()=>{if(!stageSequence){const count=formatSupportCount(),advanced=count===2;$('rule-mode-title').textContent='2. '+formatName(activeFormat())+'：切り札を'+count+'枚選ぶ';$('rule-mode-description').textContent=advanced?'全6種類から試合ごとに共通4種類をドラフト前に抽選。各自異なる2種類を秘密に選び、両者確定後に公開。相手と同じ種類でもOK。各1回・1戦1枚まで。不発・無効化でも消費。':'固定4種類から各自1種類を秘密に選び、'+(game?.supportVisibility==='public'?'両者確定後に公開。':'使用時まで非公開。')+'相手と同じ種類でもOK。5戦のうち1回、条件不発でも消費。';for(const x of dialog.querySelectorAll('[data-advanced-only]'))x.hidden=!advanced;$('wall-rule-text').textContent=`最終戦力が${oldBalance()?'1':'1〜3'}差で負けたら引き分け`;$('wall-rule-note').textContent=`同タイプなら引き分け。鉄壁は数値で${oldBalance()?'1':'1〜3'}差のときだけ（相性負けには不発）。`;dialog.showModal()}});
dialog.addEventListener('click',e=>{if(e.target.closest('[data-close-rules]')||e.target===dialog)dialog.close()});
catalogDialog.addEventListener('click',e=>{const tab=e.target.closest('[data-catalog-tab]');if(tab){selectCatalog(tab.dataset.catalogTab,true);return}const card=e.target.closest('[data-catalog-card]');if(card)openCardDetail(Number(card.dataset.catalogCard));else if(e.target.closest('[data-close-catalog]')||e.target===catalogDialog)catalogDialog.close()});
$('catalog-tabs').addEventListener('keydown',e=>{const tabs=Object.keys(TYPES),i=tabs.indexOf(catalogType);let next;if(e.key==='ArrowRight')next=(i+1)%tabs.length;else if(e.key==='ArrowLeft')next=(i+tabs.length-1)%tabs.length;else if(e.key==='Home')next=0;else if(e.key==='End')next=tabs.length-1;else return;e.preventDefault();selectCatalog(tabs[next],true)});
detailDialog.addEventListener('click',e=>{if(e.target.closest('[data-close-detail]')||e.target===detailDialog)closeDetail();});
detailDialog.addEventListener('cancel',()=>{detailState=null});
$('support-catalog-dialog').addEventListener('click',e=>{const d=$('support-catalog-dialog');const b=e.target.closest('[data-trump-preview]');if(b){openSupportDetail(b.dataset.trumpPreview);return}if(e.target.closest('[data-close-support-catalog]')||e.target===d)d.close()});
supportDetailDialog.addEventListener('click',e=>{if(e.target.closest('[data-close-support-detail]')||e.target===supportDetailDialog)supportDetailDialog.close()});
finalSupportDialog.addEventListener('click',e=>{const b=e.target.closest('button');if(e.target===finalSupportDialog||b?.hasAttribute('data-final-support-cancel')){closeFinalSupportConfirm();return}if(!b)return;if(b.hasAttribute('data-final-support-detail')){if(validFinalSupportRequest())openSupportDetail(finalSupportRequest.support);else closeFinalSupportConfirm();return}if(b.hasAttribute('data-final-support-use'))finishFinalSupportConfirm(true);else if(b.hasAttribute('data-final-support-skip'))finishFinalSupportConfirm(false)});
finalSupportDialog.addEventListener('cancel',e=>{e.preventDefault();closeFinalSupportConfirm()});
$('result-detail-dialog').addEventListener('click',e=>{const d=$('result-detail-dialog'),card=e.target.closest('[data-view-card]');if(card){openCardDetail(Number(card.dataset.viewCard));return}if(e.target.closest('[data-close-result-detail]')||e.target===d)d.close()});
$('detail-confirm').addEventListener('click',()=>{if(!canChooseDetail()){closeDetail();return}closeDetail();confirmCard()});
// Match v28 cropping math with physical pixels. This avoids unsupported or misresolved
// container-query units without changing the artwork, frame dimensions, or face crops.
const portraitFitSelector=':is(.card.tcard,.victory-card.tcard,.team-intro-card.tcard) .portrait-crop,.staged-reveal .reveal-face .portrait-crop,.brand-v21 .hero-cast-figure .portrait-crop';
const portraitFitNodes=new Set();
function fitPortraitPixels(crop){
 const img=crop.querySelector('img'),w=crop.clientWidth,h=crop.clientHeight;if(!img||w<1||h<1)return;
 const computed=img.style,ratio=n=>Number.parseFloat(computed.getPropertyValue('--art-'+n+'-ratio')),u=Math.min(w,h);
 const iw=Math.min(u*ratio('w'),Math.max(1,w-2)),ix=Math.min(Math.max(1,(w-u)/2+u*ratio('x')),Math.max(1,w-iw-1)),iy=u*ratio('y');
 if(![iw,ix,iy].every(Number.isFinite))return;
 for(const [key,value] of [['w',iw],['x',ix],['y',iy]]){const px=value+'px';if(computed.getPropertyValue('--portrait-fit-'+key)!==px)computed.setProperty('--portrait-fit-'+key,px)}
}
const portraitResize=typeof ResizeObserver==='function'?new ResizeObserver(entries=>{for(const e of entries)fitPortraitPixels(e.target)}):null;
function refreshPortraitFits(){for(const node of portraitFitNodes){if(!node.isConnected){portraitResize?.unobserve(node);portraitFitNodes.delete(node)}}for(const crop of document.querySelectorAll(portraitFitSelector)){if(!portraitFitNodes.has(crop)){portraitFitNodes.add(crop);portraitResize?.observe(crop)}fitPortraitPixels(crop)}}
let portraitFitFrame=0;function queuePortraitFits(){if(!portraitFitFrame)portraitFitFrame=requestAnimationFrame(()=>{portraitFitFrame=0;refreshPortraitFits()})}
if(typeof MutationObserver==='function')new MutationObserver(queuePortraitFits).observe(document.body,{childList:true,subtree:true});
window.addEventListener('resize',queuePortraitFits);
queuePortraitFits();
const entry=new URLSearchParams(location.search),entryDifficulty=entry.get('difficulty'),entryMode=entry.get('mode');
if(entryMode==='online'&&entry.get('format')==='advance')homeFormat='advance';
if(entry.get('formation')==='random'&&homeFormat==='standard')homeFormation='random';
if(['easy','normal','hard'].includes(entryDifficulty)){homeDifficulty=entryDifficulty;try{localStorage.setItem('bodo-battle.difficulty',homeDifficulty)}catch{}}
if(entryMode&&entryMode!=='online'){const clean=new URL(location.href);clean.searchParams.delete('mode');clean.searchParams.delete('difficulty');clean.searchParams.set('format',homeFormat);clean.searchParams.set('formation',homeFormation);history.replaceState(null,'',clean)}
if(entryMode==='online')startOnline();else home();
if(entryMode==='cpu'||entryMode==='local')startLocal(entryMode);
else if(entryMode==='catalog')showCatalog();else if(entryMode==='effects')showEffects();
if(isTitleEntry(entryMode)){document.body.dataset.launch='gate';titleGate.show();}else finishLaunch();
}
bootstrap();

