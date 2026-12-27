import * as E from './engine.mjs?v=002';
const $=id=>document.getElementById(id);
const ASSETS=ART.map(path=>'../plus/'+path.replace(/^\.\//,''));
const avatars=PLUS_AVATARS,colors=COLORS,groups=C;
const names=NAMES,defaultPicks=[0,1,3,4,5,6,9,12,15,18];
let saved={};try{saved=JSON.parse(localStorage.getItem('bodojan.dx.settings')||'{}')}catch{}
let own=avatars.includes(saved.own)?saved.own:0;
const validPicks=p=>Array.isArray(p)&&p.length===10&&p.every(a=>avatars.includes(a))&&new Set(p.map(a=>groups[a])).size===10;
let picks=validPicks(saved.picks)?saved.picks.slice():defaultPicks.slice();
let roster=[],S=null,timer=null,serial=0,selected=null,selectedIndex=-1,inspect=null,reachMode=false,autoPicks=!validPicks(saved.picks),resultShown=false;
let audio=null;
function setupAudio(){
 if(audio)return;
 // Original generated SE only; no DX music or title recording yet.
 import('../sfx-v2.mjs?v=5').then(({SEPlayer})=>{audio=new SEPlayer()}).catch(()=>{})
}
setupAudio();function audioGesture(){audio?.unlock(true).catch(()=>{})}
for(const event of ['pointerup','touchend','keydown','click'])document.addEventListener(event,e=>{if(e.isTrusted)audioGesture()},{capture:true});
document.addEventListener('visibilitychange',()=>{if(document.hidden)audio?.stop();else if(audio?.context)audio.unlock().catch(()=>{})});
function se(id){try{if(audio?.context?.state==='running')audio.play(id)}catch{}}
function save(){try{localStorage.setItem('bodojan.dx.settings',JSON.stringify({own,picks,preset:$('preset').value,difficulty:$('difficulty').value,length:$('length').value}))}catch{}}
for(const k of ['preset','difficulty','length']){if([...$(k).options].some(o=>o.value===saved[k]))$(k).value=saved[k];$(k).onchange=save}
const shuffle=a=>{for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
function chooseRoster(){roster=[own,...shuffle(avatars.filter(a=>a!==own)).slice(0,3)]}
function randomPicks(){const map=new Map;for(const a of avatars){const g=groups[a];if(!map.has(g))map.set(g,[]);map.get(g).push(a)}
 const pool=shuffle([...map.values()]).map(g=>{const a=g.filter(x=>!roster.includes(x));return shuffle(a.length?a:g.slice())[0]});
 const sorted=[...pool.filter(a=>!roster.includes(a)),...pool.filter(a=>roster.includes(a))];picks=sorted.slice(0,10);autoPicks=true;save();renderHome()}
chooseRoster();if(autoPicks)randomPicks();
function replace(slot,a){const d=picks.findIndex((id,i)=>i!==slot&&groups[id]===groups[a]);picks[slot]=a;if(d>=0){const used=new Set(picks.filter((_,i)=>i!==d).map(a=>groups[a]));const available=avatars.filter(a=>!used.has(groups[a])),free=available.filter(a=>!roster.includes(a));picks[d]=shuffle(free.length?free:available)[0]}autoPicks=false;save();renderHome();pickDialog()}
function tile(t,{button=false,highlight=false,selected=false,drawn=false,riichi=false,disabled=false,same=false}={}){
 const a=picks[E.group(t)],n=E.type(t),red=E.isRed(t),hon=n>=27,mark=hon?E.HONORS[n-27]:(n%9+1)+'<small>'+E.SUITS[Math.floor(n/9)]+'</small>';
 const bonus=red||!!S?.indicators.some(x=>E.nextDora(x)===n)||(S?.phase==='result'&&S.result?.ura>0&&S.ura.some(x=>E.nextDora(x)===n));
 const c=['tile',hon?'honor':'',red?'red-five':'',bonus?'bonus':'',highlight?'highlight':'',selected?'selected':'',drawn?'drawn':'',riichi?'riichi':'',disabled?'unavailable':'',same?'same':''].filter(Boolean).join(' ');
 const tag=button?'button':'span';return '<'+tag+' class="'+c+'" style="--tc:'+colors[groups[a]]+';--hc:'+(t===32?'#168044':t===33?'#be3333':'#183c49')+'" '+(button?'type="button" data-hand="'+t+'" aria-label="'+E.label(t)+'"':'title="'+E.label(t)+'"')+'><span class="tile-face"><img src="'+ASSETS[a]+'" alt="" draggable="false"></span><span class="tile-mark">'+mark+'</span></'+tag+'>'
}
function avatar(a){return '<img src="'+ASSETS[a]+'" alt="" class="avatar">'}
function renderHome(){
 $('hero-tiles').innerHTML=[0,1,2,9,10,11,27,33].map(t=>tile(t)).join('');
 $('avatar-open').innerHTML=avatar(own)+'<span>プレイヤー <strong>'+names[own]+'</strong>　変更 ›</span>';
 $('preview-picks').innerHTML=[0,9,18,27,28,29,30,31,32,33].map(t=>tile(t)).join('')
}
function open(title,html,{locked=false}={}){$('dialog-title').textContent=title;$('dialog-content').innerHTML=html;$('close').hidden=locked;if(!$('dialog').open)$('dialog').showModal();$('dialog').dataset.lock=locked?'1':'0'}
function close(){if($('dialog').dataset.lock==='1')return;$('dialog').close()}
$('close').onclick=close;$('dialog').addEventListener('cancel',e=>{if($('dialog').dataset.lock==='1')e.preventDefault()});
function charGrid(current,attr){return '<div class="char-grid">'+avatars.map(a=>'<button class="'+(current===a?'sel':'')+'" data-'+attr+'="'+a+'">'+avatar(a)+names[a]+'</button>').join('')+'</div>'}
$('avatar-open').onclick=()=>{open('自分のキャラクター',charGrid(own,'avatar'));$('dialog-content').querySelectorAll('[data-avatar]').forEach(b=>b.onclick=()=>{own=+b.dataset.avatar;chooseRoster();if(autoPicks)randomPicks();save();renderHome();close()})};
let pickSlot=0;function pickDialog(){const slots=[...E.SUITS,...E.HONORS],ts=[0,9,18,27,28,29,30,31,32,33];open('牌キャラを選ぶ','<p class="section-note">文字は固定。色とキャラだけ変更できます。重複色は別の空いているキャラへ自動変更。</p><div class="button-row">'+slots.map((x,i)=>'<button data-slot="'+i+'" style="'+(i===pickSlot?'border-color:#ffcf7c':'')+'">'+x+'　'+names[picks[i]]+'</button>').join('')+'</div><h3>'+slots[pickSlot]+' のキャラクター</h3>'+charGrid(picks[pickSlot],'pick'));
 $('dialog-content').querySelectorAll('[data-slot]').forEach(b=>b.onclick=()=>{pickSlot=+b.dataset.slot;pickDialog()});$('dialog-content').querySelectorAll('[data-pick]').forEach(b=>b.onclick=()=>replace(pickSlot,+b.dataset.pick))}
$('pick-open').onclick=()=>{pickSlot=0;pickDialog()};$('random-picks').onclick=randomPicks;
$('inventory').onclick=()=>open('牌一覧・136枚','<p class="section-note">各種類4枚。数字牌27種、字牌7種の合計34種です。各色の5は通常3枚＋赤5が1枚。赤5は全3枚、総数136枚のままです。</p>'+[0,1,2].map(i=>'<h3>'+E.SUITS[i]+'子 × 36枚</h3><div class="inventory-grid">'+Array.from({length:9},(_,n)=>tile(i*9+n)).join('')+'</div>').join('')+'<h3>赤5（各1枚・赤ドラ）</h3><div class="inventory-grid">'+[34,35,36].map(t=>tile(t)).join('')+'</div><h3>字牌 × 28枚</h3><div class="inventory-grid">'+Array.from({length:7},(_,i)=>tile(27+i)).join('')+'</div>');
const roleInfo=[
 ['1翻','リーチ','門前テンパイを宣言。1000点供託。'],['1翻','イッパツ','リーチ後、鳴きが入らず次のツモまでに和了。'],['1翻','メンゼンツモ','鳴かずにツモ。'],['1翻','タンヤオ','2〜8の数字牌のみ。鳴き可。'],['1翻','ピンフ','門前の3順子＋役牌でない雀頭＋両面待ち。'],['1翻','イーペーコー','門前で同じ順子2組。'],['各1翻','役牌','場風・自風・白發中の刻子または槓子。'],['1翻','ハイテイ・ホウテイ','最後のツモ／捨て牌で和了。'],['1翻','リンシャンカイホウ','カンの補充牌でツモ。'],['1翻','チャンカン','他家の加カン牌でロン。'],['2翻','ダブルリーチ','鳴きのない最初の打牌でリーチ。'],['2翻','トイトイ','3組とも刻子または槓子。'],['2翻','サンアンコー','暗刻・暗槓を3組。'],['2翻','サンショクドウジュン','萬・筒・索に同じ数字の順子。鳴き1翻。'],['2翻','サンショクドウコー','3色に同じ数字の刻子・槓子。'],['2翻','イッツー','同色の123・456・789。鳴き1翻。'],['2翻','チャンタ','すべての組と雀頭に1・9・字牌を含み、順子と字牌あり。鳴き1翻。'],['2翻','ホンロウトウ','1・9・字牌のみ。'],['2翻','ショウサンゲン','三元牌の刻子2組＋残りの三元牌を雀頭。役牌も加算。'],['2翻','サンカンツ','カン3組。'],['3翻','ホンイツ','数字牌1色＋字牌。鳴き2翻。'],['3翻','ジュンチャン','すべての組と雀頭に1・9を含み、順子あり・字牌なし。鳴き2翻。'],['6翻','チンイツ','数字牌1色のみ。鳴き5翻。'],['役満','ダイサンゲン','白發中を3刻子・槓子。'],['役満','ショウスーシー','風牌3刻子・槓子＋残り1風の雀頭。'],['役満','チンロウトウ','1・9だけ。'],['役満','ツーイーソー','字牌だけ。']
];
$('roles').onclick=()=>open('役一覧（試作）',roleInfo.map(([han,name,desc])=>'<h3>'+name+'　'+han+'</h3><div class="section-note">'+desc+'</div>').join('')+'<h3>ボーナス牌</h3><div class="section-note">ドラ・赤ドラ・裏ドラは各1枚1翻。同じ牌のドラと赤ドラは重複加算。単独では役になりません。</div>');
$('rules').onclick=()=>open('遊び方','<h3>3面子＋雀頭</h3><p>通常10枚、ツモして11枚。同じ牌3枚（刻子）または連続する数字3枚（順子）を3組と、同じ牌2枚（雀頭）をそろえよう。</p><h3>鳴き</h3><p>ポンは同じ牌2枚を持っている時。チーは左家（上家）からのみ。カンは4枚で成立し、補充牌＋槓ドラ。鳴くとリーチできず、役が減ることがあります。</p><h3>役・フリテン</h3><p>標準・本格ではドラだけでは和了不可。自分の河に待ち牌がある場合・見逃し直後はロン不可（ツモ可）。練習では役なし和了とフリテンなし。</p><h3>得点</h3><p>25,000点開始。30符固定・翻方式、親の得点は約1.5倍。リーチ供託1,000点、本場は300点、流局時3,000点をテンパイ者へ精算。</p><h3>ドラ</h3><p>表示牌の次の数字・字牌がドラ。9→1、北→東、中→白。リーチ和了で裏ドラ。1枚につき1翻。各色の5のうち1枚が赤5（赤ドラ）で、和了時に1枚1翻を追加。通常ドラとも重複します。赤ドラだけでは役になりません。</p><h3>初回試作のルール</h3><p>4人CPUのみ。ロンは頭ハネ（放銃者に近い一人）、リーチ後のカンはなし、途中流局・食い替え制限は未実装。東風戦・半荘は親和了・親テンパイ流局で連荘（1局モードは1局で終了）。0点は継続、マイナスで終了。オーラス親トップ和了は終局。</p>');
function seatId(i){return ['bottom','right','top','left'][i]}
function meldHTML(m){const ts=E.meldTiles(m);return '<span class="meld '+(m.open?'open':'')+'" title="'+(m.kind==='seq'?'チー':m.kind==='kan'?'カン':'ポン')+'">'+ts.map(t=>tile(t)).join('')+'</span>'}
function renderSeat(i){
 const p=S.players[i],id=seatId(i),n=E.HONORS[E.wind(S,i)-27],active=S.phase==='turn'&&S.turn===i;
 const el=$('seat-'+id);el.classList.toggle('active',active);el.innerHTML=avatar(roster[i])+'<span class="seat-info"><span><b class="wind">'+n+'</b> '+(i===0?'自分':names[roster[i]])+'</span><strong>'+p.score.toLocaleString()+'</strong>'+(p.riichi?'<span class="reach-mark">リーチ</span>':'')+'</span><span class="seat-melds">'+(i?p.melds.map(m=>meldHTML(m)).join(''):'')+'</span>';
 const r=$('river-'+id);r.innerHTML=p.river.filter(x=>!x.called).map(x=>tile(x.t,{riichi:x.reach,same:inspect!==null&&E.type(inspect)===E.type(x.t)})).join('');r.dataset.count=r.children.length;
}
const rounds=()=>E.HONORS[E.roundWind(S)-27]+(S.round%4+1)+'局';
const player=()=>S.players[0];const localTurn=()=>S.phase==='turn'&&S.turn===0;
function button(text,category,fn){const b=document.createElement('button');b.className=category||'';b.textContent=text;b.onclick=fn;$('actions').append(b);return b}
function render(){
 if(!S)return;
 const p=player();$('round').textContent=rounds()+' '+S.honba+'本場';$('wall').textContent='残り '+S.wall.length+'枚';$('sticks').textContent='供託 '+S.sticks+'本';$('dora').innerHTML=S.indicators.map(t=>tile(t)).join('');$('center-round').textContent=rounds()+'　残り'+S.wall.length;
 for(let i=0;i<4;i++)renderSeat(i);
 $('turn').textContent=S.phase==='claim'?'鳴き・和了確認':S.phase==='turn'?(S.turn===0?'あなたの番':names[roster[S.turn]]+'の番'):S.phase==='result'?S.result.kind:'対局終了';
 $('center-log').textContent=S.log[0]||'';
 const active=localTurn(),candidates=active&&S.rules.assist==='full'&&!p.riichi?E.advice(p.hand,p.melds,E.visibleCounts(S,0)):[],best=candidates[0]?.s,bestTotal=candidates[0]?.total,legalReach=active?E.reachChoices(S):[];
 const hand=p.hand.slice();if(active&&!S.afterCall&&S.drawn!==null){const ix=hand.lastIndexOf(S.drawn);if(ix>=0)hand.splice(ix,1)}
 E.sort(hand);if(active&&!S.afterCall&&S.drawn!==null)hand.push(S.drawn);
 $('hand').innerHTML=hand.map((t,i)=>tile(t,{button:true,drawn:active&&!S.afterCall&&S.drawn!==null&&i===hand.length-1,selected:inspect===t&&selected===t&&selectedIndex===i,highlight:reachMode?legalReach.includes(t):candidates.some(r=>r.t===t&&r.s===best&&r.total===bestTotal)&&(!E.isRed(t)||!candidates.some(r=>!E.isRed(r.t)&&r.s===best&&r.total===bestTotal)),disabled:active&&p.riichi&&i!==hand.length-1})).join('');
 $('melds').innerHTML=p.melds.map(m=>meldHTML(m)).join('');
 $('actions').replaceChildren();$('assist-open').hidden=S.rules.assist==='none';
 const sh=E.shanten(p.hand,p.melds);$('shanten').textContent=p.riichi?'リーチ中':S.rules.assist==='none'?'':'テンパイ'+(sh===0?'！':'');
 if(!p.riichi&&S.rules.assist==='full'&&sh>0)$('shanten').textContent=sh+'シャンテン';if(sh<0&&S.rules.assist==='full')$('shanten').textContent='和了形';
 $('assist-tip').textContent=S.rules.assist==='none'?'':candidates[0]?'おすすめ '+E.label(candidates[0].t)+'　受け入れ'+bestTotal+'枚':E.yakuCandidates(p.hand,p.melds,E.wind(S,0),E.roundWind(S)).slice(0,2).join(' ／ ');
 $('hand-help').textContent=reachMode?'リーチする打牌を選んで、もう一度タップ':active?'牌をタップで選択、もう一度タップで捨てる':'手牌タップで河の同じ牌を確認';
 if(active){
  if(E.legalTsumo(S))button('ツモ','win',()=>{se('tsumo');E.tsumo(S);advance()});
  if(legalReach.length&&!reachMode)button('リーチ','reach',()=>{reachMode=true;selected=null;render()});
  if(reachMode)button('リーチ取消','skip',()=>{reachMode=false;selected=null;render()});
  for(const o of E.kanChoices(S))button((o.kind==='ankan'?'暗カン ':'加カン ')+E.label(o.t),'call',()=>{E.declareKan(S,o);selected=null;reachMode=false;se('reveal');advance()});
  if(selected!==null&&(!reachMode||legalReach.includes(selected)))button('捨てる','',()=>doDiscard(selected))
 }
 else if(S.phase==='claim'&&S.pending.from!==0&&!S.pending.choices[0]){
  const opts=E.claimOptions(S,0);if(opts.length>1){
   for(const o of opts){const text=o.kind==='skip'?'スキップ':o.kind==='ron'?'ロン':o.kind==='chi'?'チー '+E.sort(o.use.concat([S.pending.t])).map(E.label).join('・'):o.kind==='pon'?'ポン':'カン';
    button(text,o.kind==='skip'?'skip':o.kind==='ron'?'win':'call',()=>{if(o.kind==='ron')se('ron');else if(o.kind!=='skip')se('reveal');E.chooseClaim(S,0,o);inspect=selected=null;selectedIndex=-1;advance()})
   }
  }
 }
 $('hand').querySelectorAll('button').forEach((b,i)=>b.onclick=()=>{
  const t=+b.dataset.hand;
  if(!localTurn()){inspect=inspect===t?null:t;selected=null;render();return}
  if(p.riichi&&i!==hand.length-1)return;
  if(reachMode&&!legalReach.includes(t))return;
  if(selected===t&&selectedIndex===i){doDiscard(t);return}
  selected=inspect=t;selectedIndex=i;se('select');render();
  if(candidates.length){const row=candidates.find(r=>r.t===t);if(row)$('hand-help').textContent=E.label(t)+'切り → '+(row.s===0?'テンパイ':row.s+'シャンテン')+(row.types.length?'　'+row.types.map(x=>E.label(x.t)+'('+x.n+')').join('・'):'')}
 });
 requestAnimationFrame(fitRivers)
}
$('board').addEventListener('click',e=>{if(!e.target.closest('button')&&(inspect!==null||selected!==null)){inspect=selected=null;selectedIndex=-1;render()}});
function fitRivers(){
 if($('match').hidden)return;
 for(const id of ['top','left','right','bottom']){
  const el=$('river-'+id),seat=$('seat-'+id),hasMelds=!!seat.querySelector('.seat-melds .tile');
  el.style.paddingTop=id==='left'&&hasMelds?'22px':'2px';el.style.paddingBottom=id==='right'&&hasMelds?'22px':'2px';
  const rect=el.getBoundingClientRect(),extra=(id==='left'||id==='right')&&hasMelds?20:0;if(!rect.width||!rect.height)continue;
  let best=0,bestCols=6;const n=Math.max(1,el.children.length);
  for(const cols of id==='left'||id==='right'?[3,4,5]:[6,7,8,9]){
   const rows=Math.ceil(n/cols),w=Math.max(1,(rect.width-6-2*(cols-1))/cols),h=Math.max(1,(rect.height-6-extra-2*(rows-1))/rows*.73),size=Math.min(w,h);
   if(size>best){best=size;bestCols=cols}
  }
  el.style.gridTemplateColumns='repeat('+bestCols+', minmax(0,1fr))';el.style.setProperty('--river-tile',Math.min(best,44)+'px')
 }
}
window.addEventListener('resize',()=>requestAnimationFrame(fitRivers));
function doDiscard(t){
 if(!localTurn())return;
 const isReach=reachMode;E.discard(S,t,{reach:isReach});se(isReach?'reach':'discard');selected=inspect=null;selectedIndex=-1;reachMode=false;advance()
}
function setStep(fn,delay){clearTimeout(timer);const token=serial;timer=setTimeout(()=>{if(token===serial&&S)fn()},delay)}
function advance(){
 if(!S)return;render();
 if(S.phase==='result'){if(!resultShown){resultShown=true;setStep(showResult,500)}return}
 if(S.phase==='end'){showEnd();return}
 if(S.phase==='turn'){
  if(S.turn===0)return;
  const delay=S.difficulty==='easy'?850:650;setStep(()=>{E.cpuStep(S);se(S.phase==='result'&&S.result.kind==='ツモ'?'tsumo':'discard');advance()},delay+Math.floor(Math.random()*350));return
 }
 if(S.phase==='claim'){
  // Each CPU sends its decision; if the human has an actual choice stop.
  for(let i=1;i<4&&S.phase==='claim';i++)if(i!==S.pending.from&&!S.pending.choices[i])E.chooseClaim(S,i,E.cpuClaim(S,i));
  if(S.phase!=='claim'){setStep(advance,220);return}
  if(S.pending.from===0||S.pending.choices[0]){setStep(advance,120);return}
  const opts=E.claimOptions(S,0);
  if(opts.length===1){E.chooseClaim(S,0,{kind:'skip'});setStep(advance,220)}
  else render()
 }
}
function showResult(){
 if(!S||S.phase!=='result')return;const r=S.result;let html='';
 if(r.winner!==undefined){html='<div class="result-points">'+(r.winner===0?'あなた':names[roster[r.winner]])+' '+r.kind+'</div><div class="result-hand">'+E.sort(r.hand.slice()).map(t=>tile(t)).join('')+r.melds.map(m=>meldHTML(m)).join('')+'</div><div class="result-list">'+r.roles.map(x=>{const bonus=['ドラ','赤ドラ','裏ドラ'].includes(x.name);return '<div'+(bonus?' class="bonus-score'+(x.name==='赤ドラ'?' red-score':'')+'"':'')+'><span>'+x.name+(bonus?' × '+x.han+'枚':'')+'</span><b>'+x.han+'翻</b></div>'}).join('')+'</div><div class="result-points">'+r.points.toLocaleString()+'点</div><p class="section-note">'+r.han+'翻　30符固定'+(r.yakuman?'　役満':'')+'　'+(S.honba?'本場加点込':'')+'</p>'}
 else html='<div class="result-points">流局</div><p>'+r.ready.map((v,i)=>(i===0?'あなた':names[roster[i]])+'：'+(v?'テンパイ':'ノーテン')).join('<br>')+'</p>';
 html+='<div class="result-list">'+S.players.map((p,i)=>'<div><span>'+(i===0?'あなた':names[roster[i]])+'</span><b class="'+(r.delta[i]>0?'plus':r.delta[i]<0?'minus':'')+'">'+(r.delta[i]>0?'+':'')+r.delta[i].toLocaleString()+' → '+p.score.toLocaleString()+'</b></div>').join('')+'</div><button id="next-round" class="primary" style="width:100%">次へ</button>';
 open(r.kind+'・得点結果',html,{locked:true});se('score');$('next-round').onclick=()=>{$('dialog').close();E.nextRound(S);resultShown=false;selected=inspect=null;selectedIndex=-1;reachMode=false;advance()}
}
function showEnd(){const rank=S.players.slice().sort((a,b)=>b.score-a.score);open('対局終了','<div class="result-points">'+(rank[0].id===0?'あなたの勝利！':names[roster[rank[0].id]]+'の勝利！')+'</div><div class="result-list">'+rank.map((p,i)=>'<div><span>'+(i+1)+'位　'+(p.id===0?'あなた':names[roster[p.id]])+'</span><b>'+p.score.toLocaleString()+'</b></div>').join('')+'</div><button id="return-home" class="primary" style="width:100%">タイトルへ</button>',{locked:true});se('victory');$('return-home').onclick=()=>{$('dialog').close();endMatch()}}
function endMatch(){serial++;clearTimeout(timer);S=null;audio?.stop();$('match').hidden=true;$('home').hidden=false;renderHome()}
$('exit').onclick=()=>{if(!S)return;open('対局を終了しますか？','<button id="confirm-exit" class="primary" style="width:100%">終了してタイトルへ</button>');$('confirm-exit').onclick=()=>{$('dialog').close();endMatch()}};
$('assist-open').onclick=()=>{
 if(!S)return;const p=player(),c=E.visibleCounts(S,0);let html='<h3>狙える役の候補</h3><p>'+ (E.yakuCandidates(p.hand,p.melds,E.wind(S,0),E.roundWind(S)).join('・')||'まず和了形を作ろう')+'</p>';
 if(localTurn()){const rows=E.advice(p.hand,p.melds,c);html+='<h3>打牌候補</h3>'+rows.map(r=>'<div class="assist-line">'+tile(r.t)+'<span>切る：'+(r.s===0?'テンパイ':r.s+'シャンテン')+(r.types.length?' ／ 受け入れ '+r.total+'枚<br>'+r.types.map(x=>E.label(x.t)+':'+x.n).join('　'):'')+'</span></div>').join('')}
 else{const w=E.waits(p.hand,p.melds);if(w.length)html+='<h3>待ち牌</h3><div class="tiles-line">'+w.map(t=>tile(t)+' 残'+Math.max(0,4-c[t])).join('　')+'</div>';
 if(E.furiten(S,0))html+='<p style="color:#ffb09d">フリテン：ロンできません（ツモ和了できます）。</p>'}
 const reached=S.players.filter((q,i)=>i!==0&&q.riichi);
 if(reached.length)html+='<h3>現物（リーチした相手ごと）</h3>'+reached.map(q=>'<div class="tiles-line">'+names[roster[q.id]]+'：'+[...new Set(q.river.map(r=>r.t))].map(t=>tile(t)).join('')+'</div>').join('');
 if(S.phase==='claim'&&S.pending.from!==0&&E.claimOptions(S,0).some(o=>['chi','pon','kan'].includes(o.kind))&&!p.melds.some(m=>m.open))html+='<p style="color:#ffca7e">鳴くとリーチ・門前ツモ・ピンフが不可。役牌やタンヤオなど別の役を作れるか確認してね。</p>';
 open('アシスト詳細',html)
};
$('start').onclick=()=>{
 audioGesture();serial++;clearTimeout(timer);chooseRoster();if(autoPicks)randomPicks();save();S=E.createGame({preset:$('preset').value,difficulty:$('difficulty').value,length:+$('length').value});resultShown=false;selected=inspect=null;selectedIndex=-1;reachMode=false;$('home').hidden=true;$('match').hidden=false;se('start');advance()
};
renderHome();
