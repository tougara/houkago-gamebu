import {CARDS,TYPES,MATCH_PATTERNS,DRAFT_PATTERN,createGame,applyAction,viewFor,chooseCpu} from './engine.mjs';
import {connectOnline} from './online.mjs';
function bootstrap(){
'use strict';
const $=id=>document.getElementById(id), app=$('app'), dialog=$('rules-dialog'), catalogDialog=$('catalog-dialog'), detailDialog=$('card-detail-dialog');
const params=new URLSearchParams(location.search);
const esc=x=>String(x??'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
const byId=new Map(CARDS.map(c=>[c.id,c]));
const cc=id=>byId.get(id);
const typeInfo=c=>TYPES[c?.type]||TYPES.trick;
const condition=g=>MATCH_PATTERNS.find(p=>p.id===g.pattern)||MATCH_PATTERNS[0];
const hex=x=>/^#[0-9a-f]{3,8}$/i.test(x)?x:'#61729b';
const available=(g,i)=>g.hands[i].filter(id=>!g.used[i].includes(id));
const name=i=>names[i]||('プレイヤー'+(i+1));
let mode=null, difficulty='normal', local=null, game=null, seat=0, names=['プレイヤー1','プレイヤー2'];
let selected=null,handover=false,reveal=null,cpuTimer=null,notice='',client=null,networkBusy=false,sendToken=0,matchId=null,rematchReady=[false,false],networkReady=true;
let detailState=null,draftOpeningPlayed=false;
let roundIntro=-1,revealSeq=null,revealTimer=null,cutinTimer=null;
let homeDifficulty='normal';try{const v=localStorage.getItem('bodo-battle.difficulty');if(['easy','normal','hard'].includes(v))homeDifficulty=v}catch{}
function setScreen(html,phase=''){app.dataset.phase=phase;app.innerHTML=html}
function badge(text){$('mode-badge').textContent=text}
function resetCpu(){if(cpuTimer!==null)clearTimeout(cpuTimer);cpuTimer=null}
function home(){
 closeDetail();draftOpeningPlayed=false;resetPresentation();
 resetCpu();local=null;game=null;mode=null;selected=null;handover=false;reveal=null;notice='';networkBusy=false;badge('2人対戦');
 setScreen(`<section class="home">
 <div class="hero"><div class="eyebrow">BODO CARD DUEL</div><h1>ボド<span>バト</span></h1><p class="hero-tag">選ぶ。読む。切り札を出す。<br>仲間たちの5番勝負！</p><div class="hero-art" aria-hidden="true">${[2,0,16].map(id=>`<img src="${esc(cc(id)?.art)}" alt="">`).join('')}</div></div>
 <div class="feature-bar"><div><strong>2人</strong>読み合い</div><div><strong>5戦</strong>短期決戦</div><div><strong>6枚</strong>キャラ選択</div></div>
 <div class="mode-stack">
 <button class="mode-btn cpu" data-act="start-cpu"><span class="mode-icon" aria-hidden="true">🤖</span><span><b>CPU対戦</b><small>新ルール・切り札あり</small></span></button>
 <button class="mode-btn local" data-act="start-local"><span class="mode-icon" aria-hidden="true">🤝</span><span><b>スマホ1台で対戦</b><small>新ルール・切り札あり</small></span></button>
 <button class="mode-btn online" data-act="start-online"><span class="mode-icon" aria-hidden="true">🌐</span><span><b>オンライン対戦</b><small>新ルール・切り札あり</small></span></button>
 <button class="catalog-open" data-act="catalog"><span aria-hidden="true">🃏</span> 新ルールのキャラ一覧 <small>全${CARDS.length}キャラ</small><span aria-hidden="true">›</span></button>
 </div>
 <label class="difficulty">CPUの難易度<select id="difficulty"><option value="easy"${homeDifficulty==='easy'?' selected':''}>やさしい</option><option value="normal"${homeDifficulty==='normal'?' selected':''}>ふつう</option><option value="hard"${homeDifficulty==='hard'?' selected':''}>むずかしい</option></select></label>
 <p class="home-foot">目安：約5〜8分　・　<a href="../../games/">放課後ゲーム部へ戻る</a></p>
 </section>`);
}
function statusLine(){return `<div class="statusline" role="status">${esc(notice==='オンライン接続済み'?'':notice)}</div>`}
function scorebar(g){
 return `<div class="scorebar" aria-label="現在の得点">${[0,1].map(i=>`${i===1?'<span class="vs">VS</span>':''}<div class="score-side p${i}${g.phase==='draft'&&i===g.draftTurn?' draft-active':''}"><div><span class="player-name">${esc(name(i))}</span></div><strong class="score-number">${g.scores[i]}<small>点</small></strong></div>`).join('')}</div>`
}
function pointsbar(g){
 return `<div class="pointsbar" aria-label="各ラウンドの勝利点">${g.roundPoints.map((p,i)=>{const h=g.history[i],cls=h?('done '+(h.winner===null?'':'win'+h.winner)):g.phase==='battle'&&g.round===i?'active':'';return `<div class="point ${cls}" title="${h?(h.winner===null?'引き分け':esc(name(h.winner))+'勝利'):'第'+(i+1)+'戦'}"><span>${i+1}戦</span><strong>${p}</strong><span>点</span></div>`}).join('')}</div>`
}
function chip(id,used=false){const c=cc(id);if(!c)return '';return `<button type="button" class="chip${used?' used':''}" data-view-card="${id}" aria-label="${esc(c.name+'のカード詳細')}" style="--accent:${hex(c.color)}" title="${esc(c.name+'（'+typeInfo(c).name+'）：'+c.power+'・'+c.description)}"><img src="${esc(c.art)}" alt="" loading="lazy"><span title="${esc(typeInfo(c).name)}">${esc(typeInfo(c).icon)} ${esc(c.name)}</span><b>${c.power}</b></button>`}
function rosters(g,active){
 return `<div class="rosters">${[0,1].map(i=>`<section class="roster p${i}${g.phase==='draft'&&i===g.draftTurn?' draft-active':''}"><div class="roster-head"><b>${esc(name(i))}</b><span>${g.phase==='draft'?(g.hands[i].length+'/6枚'):(available(g,i).length+'枚残り'+(g.committed[i]?' ・確定済':''))}</span></div><div class="chiplane">${g.hands[i].length?g.hands[i].map(id=>chip(id,g.used[i].includes(id))).join(''):'<span class="roster-note">まだカードはありません</span>'}</div></section>`).join('')}</div>`
}
function opponentRoster(g){const i=1-seat;return `<section class="opponent-roster"><div class="roster-head"><b>${esc(name(i))}の残りカード</b><span>${available(g,i).length}枚${g.committed[i]?' ・確定済':''}</span></div><div class="chiplane">${available(g,i).map(id=>chip(id)).join('')}</div></section>`}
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
 return `<span class="portrait" data-portrait-id="${c.id}" data-face-box="${[x1/w,y1/h,x2/w,y2/h].join(',')}"><span class="portrait-crop"><img class="${reveal?'duel-art':'card-art'}" src="${esc(c.art)}" style="--art-w:${pct(w)};--art-h:${pct(h)};--art-x:${pct(-x)};--art-y:${pct(-y)}" alt="" draggable="false"></span></span>`
}
function shortAbility(c){const labels={big:'3点戦',even:'同点時',linkAttack:'前回：攻め',first:'第1戦',behind:'負けている時',midPoint:'2点戦',late:'第4・5戦',small:'1点戦',linkGuard:'前回：守り',linkTrick:'前回：技巧',opStrong:'相手が基本4以上',last:'第5戦'};return `${labels[c.effect]||c.description} ＋${c.amount}`}
function cardContent(c,compact=false){return `<span class="card-meta"><span class="card-power">${c.power}</span>${typeBadge(c)}</span>${portrait(c)}<b class="card-name">${esc(c.name)}</b><span class="card-skill">${esc(c.skill)}</span><span class="card-desc">${esc(compact?shortAbility(c):c.description)}</span>`}
function cardMarkup(id,enabled=true){
 const c=cc(id);if(!c)return '';
 const active=enabled&&selected===id;
 return `<button type="button" class="card tcard ${esc(c.type)}${active?' selected':''}${enabled?'':' preview-only'}" style="--accent:${hex(c.color)}" ${enabled?'data-card':'data-view-card'}="${id}" aria-label="${esc(c.name+'、'+typeInfo(c).name+'タイプ、強さ'+c.power+'、'+c.skill+'：'+c.description+(enabled?'':'（詳細のみ）'))}" ${enabled?'aria-pressed="'+active+'"':''}>${cardContent(c,true)}</button>`
}
function showCatalog(){
 $('catalog-list').innerHTML=Object.entries(TYPES).map(([type,info])=>`<section class="catalog-group"><h3>${esc(info.icon)} ${esc(info.name)} <small>${CARDS.filter(c=>c.type===type).length}キャラ</small></h3><div class="cardgrid catalog-grid">${CARDS.filter(c=>c.type===type).map(c=>`<button type="button" class="card tcard catalog-card ${esc(c.type)}" style="--accent:${hex(c.color)}" data-catalog-card="${c.id}" aria-label="${esc(c.name+'のカード詳細')}">${cardContent(c)}</button>`).join('')}</div></section>`).join('');
 catalogDialog.showModal();
 catalogDialog.querySelector('.catalog-body').scrollTop=0;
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
 const serial=String(CARDS.indexOf(c)+1).padStart(2,'0');
 $('card-detail-body').innerHTML=`<article class="detail-card tcard ${esc(c.type)}" style="--accent:${hex(c.color)}" data-detail-card="${c.id}">
 <div class="detail-card-header"><span class="detail-power"><small>基本</small><b>${c.power}</b></span><div class="detail-title"><div class="detail-series">BODO CARD DUEL</div><h3>${esc(c.name)}</h3></div>${typeBadge(c)}</div>
 <div class="detail-art"><div class="art-rays" aria-hidden="true"></div><img src="${esc(c.art)}" alt="${esc(c.name)}" draggable="false"><span class="art-serial">No.${serial} / ${CARDS.length}</span></div>
 <div class="detail-info"><div class="detail-ability-label">固有能力 <span>ABILITY</span></div><h4>${esc(c.skill)}</h4><p>${esc(c.description)}</p>
 <div class="detail-stats"><div><small>基本の強さ</small><b>${c.power}</b></div><div><small>能力ボーナス</small><b>＋${c.amount}</b></div><div><small>発動時の強さ</small><b>${c.power+c.amount}</b></div></div></div></article>`;
 const confirm=$('detail-confirm');
 confirm.hidden=!pick;confirm.disabled=pick&&!canChooseDetail();
 confirm.textContent=game?.phase==='draft'?'このカードを取る':'このカードを出す';
 if(!detailDialog.open)detailDialog.showModal();
}
function isActionable(g){
 if(!g||g.phase==='end'||reveal||handover||networkBusy||mode==='online'&&!networkReady)return false;
 if(g.phase==='draft')return mode==='local'||g.draftTurn===seat;
 return !g.committed[seat]
}
function renderDraft(g){
 const allowed=isActionable(g),actor=g.draftTurn,cpuThinking=mode==='cpu'&&actor===1;
 const heading=cpuThinking?'CPUが考え中…':mode==='local'?name(actor)+'の番':actor===seat?'あなたの番':name(actor)+'の番';
 const start=g.draftIndex===0,animate=start&&!draftOpeningPlayed;
 if(animate)draftOpeningPlayed=true;
 let consecutive=1;while(g.draftIndex+consecutive<DRAFT_PATTERN.length&&(DRAFT_PATTERN[g.draftIndex+consecutive]^g.draftFirst)===actor)consecutive++;
 setScreen(`<section class="phase-head draft-phase p${actor}${animate?' draft-opening':''}" data-draft-seat="${actor}" data-draft-index="${g.draftIndex}" aria-label="${start?'ドラフト開始':'ドラフト中'}・${esc(heading)}">
 <div class="draft-phase-main"><div class="draft-kicker"><span class="draft-state">${start?'ドラフト開始':'ドラフト中'}</span><span class="draft-order">${actor===g.draftFirst?'先攻':'後攻'}</span></div>
 <h2>${esc(heading)}${cpuThinking?'<span class="thinking-dots" aria-hidden="true"><i></i><i></i><i></i></span>':''}</h2></div>
 <div class="draft-progress"><span class="phase-tag">${g.draftIndex}/12 枚</span><strong>あと${consecutive}枚選択</strong><div class="draft-meter" aria-hidden="true"><i style="width:${g.draftIndex/12*100}%"></i></div></div></section>
 <div class="draft-plan"><span>${esc(condition(g).name)}</span>${pointsbar(g)}</div>${rosters(g,actor)}<div class="cardgrid">${g.pool.map(id=>cardMarkup(id,allowed)).join('')}</div>${statusLine()}`,'draft');
 if(animate)showCutin('draft','12枚から6枚ずつ','ドラフト開始',esc(condition(g).name),1350);
}
// Presentation only: both cards are already locked before any face is shown.
// The engine and online protocol remain simultaneous.
function clearCutin(){
 if(cutinTimer!==null)clearTimeout(cutinTimer);cutinTimer=null;
 $('battle-cutin').hidden=true;app.inert=false;
}
function showCutin(kind,kicker,title,sub,ms,side=''){
 clearCutin();
 const node=$('battle-cutin');node.className='battle-cutin '+kind+(side?' '+side:'');node.dataset.kind=kind;
 node.querySelector('.cutin-kicker').textContent=kicker;
 node.querySelector('.cutin-title').textContent=title;
 node.querySelector('.cutin-sub').textContent=sub;
 node.hidden=false;node.style.setProperty('--cutin-duration',ms+'ms');
 app.inert=kind==='round'||kind==='draft';
 cutinTimer=setTimeout(()=>{cutinTimer=null;node.hidden=true;app.inert=false},ms);
}
function clearRevealSequence(){
 if(revealTimer!==null)clearTimeout(revealTimer);revealTimer=null;revealSeq=null;
}
function resetPresentation(){clearRevealSequence();clearCutin();roundIntro=-1}
function maybeRoundIntro(g){
 if(g.phase!=='battle'||roundIntro===g.round)return;
 roundIntro=g.round;
 const final=g.round===4,big=g.roundPoints[g.round]===3;
 showCutin('round',`第${g.round+1}戦 / 全5戦`,final?'最終決戦':big?'大勝負':'勝負開始',`勝利で ${g.roundPoints[g.round]} 点`,final||big?1750:1450,final||big?'high-stakes':'');
}
const REVEAL_DELAYS=[650,1600,1350,1550,1750];
function advanceReveal(seq){
 if(revealSeq!==seq||!reveal||seq.result!==reveal)return;
 seq.stage++;
 if(seq.stage===4){
  const h=seq.result,tie=h.winner===null;
  showCutin('verdict',`第${h.round+1}戦 勝利判定`,tie?'引き分け！':name(h.winner)+'の勝利！',tie?'両者 0 点':`＋${h.point}点`,REVEAL_DELAYS[4],(tie?'tie':'p'+h.winner)+(h.point===3||h.round===4?' high-stakes':''));
 }
 render();
 if(seq.stage<5)revealTimer=setTimeout(()=>advanceReveal(seq),REVEAL_DELAYS[seq.stage]);
 else revealTimer=null;
}
function revealPresentation(g,h){
 if(revealSeq?.result===h)return revealSeq;
 clearRevealSequence();clearCutin();closeDetail();
 const seq={result:h,stage:0,first:(g.draftFirst+h.round)%2,lastRendered:-1};
 revealSeq=seq;revealTimer=setTimeout(()=>advanceReveal(seq),REVEAL_DELAYS[0]);return seq;
}
function concealedScoreView(g,h){
 const history=g.history.filter(r=>r.round<h.round),scores=[0,0],used=[[],[]];
 for(const r of history){if(r.winner!==null)scores[r.winner]+=r.point;for(let i=0;i<2;i++)used[i].push(r.cards[i])}
 return {...g,phase:'battle',round:h.round,scores,used,history};
}
function renderHandover(g){
 setScreen(`${scorebar(g)}${pointsbar(g)}<section class="handover"><span class="handover-round">第${g.round+1}戦 / 全5戦 · 勝利で ${g.roundPoints[g.round]}点</span><span class="lock" aria-hidden="true">🔒</span><b>${esc(name(seat))}に交代</b><p>スマホを渡してください。<br>相手が何を選んだかは見えません。</p><button class="primary" data-act="handover">準備OK・選択する</button></section>`)
}
function renderBattle(g){
 const allowed=isActionable(g),current=g.roundPoints[g.round];
 if(handover){renderHandover(g);return}
 const waiting=g.committed[seat],prior=g.history.at(-1)?.cards?.[seat],last=prior!=null?cc(prior):null;
 const heading=waiting?'相手の選択待ち':!allowed?'接続・送信待ち':mode==='local'?name(seat)+'の番':'カードを選ぼう';
 setScreen(`<div class="phase-head battle-phase ${current===3?'high-stakes':''}"><div><div class="battle-kicker">${g.round===4?'最終決戦':'第'+(g.round+1)+'戦'} / 全5戦</div><h2>${esc(heading)}</h2>${!waiting&&last?`<p>前回：${esc(last.name)}（${esc(typeInfo(last).name)}）</p>`:''}</div><span class="stake"><small>勝利で</small><b>${current}</b>点</span></div>${scorebar(g)}${pointsbar(g)}${opponentRoster(g)}
 ${waiting?`<section class="waiting"><b>カード確定</b><p>相手が選ぶまで非公開</p><div class="dots" aria-hidden="true"><i></i><i></i><i></i></div></section>`:`<div class="cardgrid hand">${available(g,seat).map(id=>cardMarkup(id,allowed)).join('')}</div>`}${statusLine()}`,'battle');
}
function renderReveal(g,h){
 const seq=revealPresentation(g,h),stage=seq.stage,calculated=stage>=3,verdict=stage>=4,tie=h.winner===null;
 const first=seq.first,second=1-first,fresh=seq.lastRendered!==stage;
 seq.lastRendered=stage;
 const visible=i=>stage>=2||(stage===1&&i===first);
 const title=verdict?(tie?'引き分け！':name(h.winner)+'の勝利！'):(stage===0?'両者のカード確定！':stage===1?name(first)+' カードオープン！':stage===2?name(second)+' カードオープン！':'能力判定！');
 const bonusTie=h.power[0]===h.power[1]&&h.bonus[0]!==h.bonus[1];
 const note=verdict?(tie?'最終強さ・能力ボーナスともに同じ。両者0点。':bonusTie?'最終強さが同じなので、能力ボーナスの高い方に勝利点。':'最終強さの高い方に勝利点。'):(stage<2?'相手のカードはまだ伏せたままです。':stage===2?'両者のカードが公開された！':'能力を加算。勝利するのは…？');
 const shown=verdict?{...g,round:h.round,phase:'battle'}:concealedScoreView(g,h);
 const openCount=stage===0?0:stage===1?1:2;
 setScreen(`<div class="duel-hud">${scorebar(shown)}${pointsbar(shown)}</div><section class="reveal staged-reveal" data-reveal-stage="${stage}" data-reveal-round="${h.round+1}" data-open-count="${openCount}" data-first-seat="${first}">
 <div class="reveal-round">第${h.round+1}戦 <span>勝利で ${h.point}点</span></div><h2 class="reveal-heading">${esc(title)}${verdict&&!tie?'　+'+h.point+'点':''}</h2>
 <div class="duel">${[0,1].map(i=>{
  const c=cc(h.cards[i]),open=visible(i),flip=fresh&&((stage===1&&i===first)||(stage===2&&i===second));
  const className='duel-side p'+i+(verdict&&h.winner===i?' win':'')+(open?' open-card':' closed-card')+(flip?' flip-in':'');
  const face=open?`${typeBadge(c)}${portrait(c,true)}<div class="character">${esc(c.name)}</div>`:`<div class="card-cover" aria-label="伏せたカード"><span class="cover-icon">⚔</span><b>ボドバト</b><small>カード待機中</small></div>`;
  const stats=calculated?`<div class="duel-number${fresh&&stage===3?' power-rise':''}">${h.power[i]}</div><div class="calc">基本 ${c.power} ＋ 能力 ${h.bonus[i]}</div><div class="bonus${h.bonus[i]>0?' activated':''}">${h.bonus[i]>0?esc(c.skill)+' 発動！':'能力未発動'}</div>`:(open?`<div class="pending-power">基本 ${c.power}</div><div class="pending-skill">${esc(c.skill)}</div>`:`<div class="pending-power">？</div><div class="pending-skill">未公開</div>`);
  return `${i===1?'<span class="vs">VS</span>':''}<div class="${className}" data-reveal-seat="${i}"><div class="name">${esc(name(i))}</div><div class="reveal-face">${face}</div><div class="reveal-calculation">${stats}</div></div>`;
 }).join('')}</div><p class="reveal-note">${esc(note)}</p><button class="primary" data-act="reveal-next" ${stage<5?'disabled':''}>${stage<5?'勝負演出中…':g.phase==='end'?'最終結果へ':'次の勝負へ'}</button></section>${statusLine()}`,'reveal');
}
function renderEnd(g){
 const winner=g.winner===null?'引き分け！':name(g.winner)+' WIN！';
 const rows=g.history.map((h,i)=>`<div class="result-row"><span>${i+1}戦</span><span class="result-card ${h.winner===0?'result-win':''}">${esc(cc(h.cards[0])?.name)} ${h.power[0]}${h.winner===0?' ✓':''}</span><span class="result-point">${h.winner===null?'0点':h.point+'点'}</span><span class="result-card ${h.winner===1?'result-win':''}">${esc(cc(h.cards[1])?.name)} ${h.power[1]}${h.winner===1?' ✓':''}</span></div>`).join('');
 const ready=Array.isArray(rematchReady)?rematchReady[seat]:false;
 const replayLabel=mode==='online'?(ready?'相手の再戦待ち':'もう一度遊ぶ'):'もう一度遊ぶ';
 setScreen(`<section class="end"><div class="end-banner"><div class="eyebrow">FINAL RESULT</div><h2>${esc(winner)}</h2><div class="totals">${g.scores[0]} : ${g.scores[1]}</div><p>${esc(name(0))}　 VS　 ${esc(name(1))}</p></div><div class="results"><h3>5戦の結果</h3>${rows}</div><div class="end-actions"><button class="primary" data-act="replay" ${ready||mode==='online'&&!networkReady?'disabled':''}>${esc(replayLabel)}</button><button class="secondary" data-act="go-home">${mode==='online'?'ロビーへ':'タイトルへ'}</button></div>${statusLine()}</section>`)
}
function render(){
 if(detailDialog.open&&((detailState?.pick&&!canChooseDetail())||handover))closeDetail();
 if(!game){if(mode==='online'){badge('オンライン');setScreen(`<section class="waiting"><b>接続中</b><p>${esc(notice||'オンライン対戦に接続しています。')}</p><div class="dots"><i></i><i></i><i></i></div><button data-act="go-home">ロビーへ戻る</button></section>`)}else home();return}
 badge(mode==='cpu'?'CPU対戦':mode==='local'?'スマホ1台':'オンライン');
 if(reveal)renderReveal(game,reveal);else if(game.phase==='draft')renderDraft(game);else if(game.phase==='battle'){maybeRoundIntro(game);renderBattle(game)}else renderEnd(game)
}
function scheduleCPU(){
 if(mode!=='cpu'||!local||reveal||cpuTimer!==null||local.phase==='end')return;
 const can=local.phase==='draft'?local.draftTurn===1:!local.committed[1];
 if(!can)return;
 // Compute before the human has a chance to make the next secret selection.
 const act=chooseCpu(local,1,difficulty);
 if(!act)return;
 const target=local,phase=local.phase,round=local.round,draftIndex=local.draftIndex;
 // Give each draft pick a visible thinking interval; battle pace is unchanged.
 const delay=phase==='draft'?(draftIndex===0?1500:1150)+Math.floor(Math.random()*651):1100+Math.floor(Math.random()*401);
 cpuTimer=setTimeout(()=>{cpuTimer=null;if(local!==target||local.phase!==phase||local.round!==round||local.draftIndex!==draftIndex||reveal)return;localAction(1,act)},delay);
}
function syncLocal(previousPhase=null,previousRound=null,previousHistory=0,actor=null){
 const previousSelection=selected;
 if(mode==='local'){
  if(local.phase==='draft'){seat=local.draftTurn;handover=false}
  else if(local.phase==='battle'){
   if(previousPhase==='draft'||local.history.length>previousHistory||previousRound===null){
    seat=local.round%2;handover=true;
   }else if(actor!==null&&local.committed[actor]&&!local.committed[1-actor]){
    seat=1-actor;handover=true;
   }
  }else handover=false;
 }else seat=0;
 game=viewFor(local,seat);
 if(game.history.length>previousHistory)reveal=game.history.at(-1);
 selected=mode==='cpu'&&actor===1&&previousPhase==='battle'&&local.phase==='battle'&&local.round===previousRound&&!local.committed[0]&&available(local,0).includes(previousSelection)?previousSelection:null;render();scheduleCPU();
}
function localAction(actor,action){
 const prev=local.phase,round=local.round,len=local.history.length;
 if(applyAction(local,actor,action)){notice='';syncLocal(prev,round,len,actor)}
}
function startLocal(kind){
 resetCpu();resetPresentation();draftOpeningPlayed=false;mode=kind;difficulty=homeDifficulty;names=kind==='cpu'?['あなた','CPU']:['プレイヤー1','プレイヤー2'];seat=0;selected=null;notice='';reveal=null;handover=false;local=createGame();syncLocal();
}
function handleOnlineState(state){
 if(!state?.game)return;
 const next=state.game,old=game,changedMatch=matchId!==null&&state.matchId!==undefined&&state.matchId!==matchId;
 if(changedMatch){resetPresentation();reveal=null;selected=null;draftOpeningPlayed=false}
 if(!changedMatch&&old&&next.history.length>old.history.length)reveal=next.history.at(-1);
 seat=state.seat;names=Array.isArray(state.names)?state.names:['プレイヤー1','プレイヤー2'];matchId=state.matchId??matchId;rematchReady=state.rematchReady??[false,false];if(Array.isArray(state.connected))networkReady=state.connected[state.seat]!==false;game=next;handover=false;networkBusy=false;sendToken++;
 if(!old||changedMatch||next.phase!==old.phase||next.draftIndex!==old.draftIndex||next.round!==old.round||next.committed[seat])selected=null;
 if(selected!==null&&!((next.phase==='draft'?next.pool:available(next,seat)).includes(selected)))selected=null;
 render()
}
function handleOnlineStatus(status){
 if(typeof status==='object'&&status!==null){notice=String(status.message??status.text??'');if('connected' in status)networkReady=!!status.connected;}
 else notice=String(status??'');
 render()
}
function startOnline(){
 mode='online';game=null;notice='接続しています…';networkBusy=false;render();
 try{client=connectOnline({onState:handleOnlineState,onStatus:handleOnlineStatus})}catch(e){notice='接続できませんでした。ロビーへ戻ってやり直してください。';networkReady=false;render()}
}
function choose(id){
 if(!isActionable(game)||!Number.isInteger(id))return false;
 const ids=game.phase==='draft'?game.pool:available(game,seat);
 if(!ids.includes(id))return false;
 selected=id;render();
 // Preserve keyboard navigation after selection without moving screen position.
 app.querySelector(`[data-card="${id}"]`)?.focus({preventScroll:true});return true
}
function confirmCard(){
 if(!isActionable(game)||selected===null)return;
 const act={type:game.phase==='draft'?'draft':'play',card:selected};
 const actionSeat=game.phase==='draft'?game.draftTurn:seat;
 if(mode!=='online'){localAction(actionSeat,act);return}
 if(!client)return;
 networkBusy=true;selected=null;render();const token=++sendToken;
 try{Promise.resolve(client.send(act)).then(ok=>{if(ok===false&&token===sendToken){networkBusy=false;notice='送信できませんでした。もう一度選んでください。';render()}}).catch(()=>{if(token===sendToken){networkBusy=false;notice='通信に失敗しました。';render()}})}
 catch(e){networkBusy=false;notice='送信できませんでした。';render()}
 setTimeout(()=>{if(token===sendToken&&networkBusy){networkBusy=false;notice='通信を待っています。状態を確認してやり直してください。';render()}},4500)
}
async function leaveHome(){
 if(mode==='online'){
  if(game&&game.phase!=='end'&&!confirm('オンライン対戦から退出しますか？'))return;
  if(!client){location.href='../../online/?game=bodo-battle&v=202';return}
  try{if(await client.leave()===false){notice='退出できませんでした。接続を確認してもう一度お試しください。';render()}}catch{notice='退出できませんでした。';render()}return
 }
 if(game&&game.phase!=='end'&&!confirm('現在の対戦を終了してタイトルに戻りますか？'))return;
 home();
}
function openNewOffline(kind){
 location.href='../bodo-battle-offline/?mode='+encodeURIComponent(kind)+'&difficulty='+encodeURIComponent(homeDifficulty)+'&v=13';
}
function act(action){
 switch(action){
 case 'catalog':if(mode==='online')showCatalog();else openNewOffline('catalog');break;
 case 'start-cpu':openNewOffline('cpu');break;
 case 'start-local':openNewOffline('local');break;
 case 'start-online':location.href='../../online/?game=bodo-battle-v2&v=207-bodo-v2';break;
 case 'go-home':leaveHome();break;
 case 'confirm':confirmCard();break;
 case 'handover':handover=false;selected=null;render();break;
 case 'reveal-next':if(revealSeq?.stage!==5)return;clearRevealSequence();clearCutin();reveal=null;selected=null;render();scheduleCPU();break;
 case 'replay':
  if(mode==='online'){if(client?.rematch){Promise.resolve(client.rematch()).then(ok=>{if(ok===false){notice='再戦リクエストを送信できませんでした。';render()}}).catch(()=>{notice='再戦リクエストを送信できませんでした。';render()})}else leaveHome()}
  else startLocal(mode);
  break
 }
}
app.addEventListener('click',e=>{
 const button=e.target.closest('button');if(!button||button.disabled)return;
 if(button.hasAttribute('data-card')){const id=Number(button.dataset.card);if(choose(id))openCardDetail(id,true)}else if(button.hasAttribute('data-view-card'))openCardDetail(Number(button.dataset.viewCard));else if(button.dataset.act)act(button.dataset.act)
});
app.addEventListener('change',e=>{if(e.target.id==='difficulty'){homeDifficulty=e.target.value;try{localStorage.setItem('bodo-battle.difficulty',homeDifficulty)}catch{}}});
$('home').addEventListener('click',leaveHome);
$('rules').addEventListener('click',()=>{document.getElementById('new-offline-rules').hidden=mode==='online';document.getElementById('legacy-rules').hidden=mode!=='online';dialog.showModal()});
dialog.addEventListener('click',e=>{if(e.target.closest('[data-close-rules]')||e.target===dialog)dialog.close()});
catalogDialog.addEventListener('click',e=>{const card=e.target.closest('[data-catalog-card]');if(card)openCardDetail(Number(card.dataset.catalogCard));else if(e.target.closest('[data-close-catalog]')||e.target===catalogDialog)catalogDialog.close()});
detailDialog.addEventListener('click',e=>{if(e.target.closest('[data-close-detail]')||e.target===detailDialog)closeDetail();});
detailDialog.addEventListener('cancel',()=>{detailState=null});
$('detail-confirm').addEventListener('click',()=>{if(!canChooseDetail()){closeDetail();return}closeDetail();confirmCard()});
if(params.get('online')==='1')startOnline();else home();
}
bootstrap();

