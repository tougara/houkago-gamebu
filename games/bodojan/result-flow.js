/* Shared result presentation for ボド雀, ブラックリスト雀 and ボド雀＋.
 * This module never changes scores: each game's authoritative settlement
 * supplies opening and final scores, avatars, winning roles and callbacks. */
(function(global){
'use strict';
const rank=(scores,i)=>1+scores.filter(v=>v>scores[i]).length;
const tier=(scores,i)=>scores.every(v=>v===scores[0])?'neutral':String(rank(scores,i));
const placements=players=>players.map((p,i)=>({p,i,rank:rank(players.map(q=>q.score),i)})).sort((a,b)=>b.p.score-a.p.score||a.i-b.i);
const signed=(v,format)=>(v>0?'+':'')+format(v);
function scoreStage({players,before,settlementBefore=before,after,flow,avatar,format,escape,open,later,valid,onScore,onRank,onNext,onReady,nextLabel}){
 const order=before.map((_,i)=>i).sort((a,b)=>before[b]-before[a]||a-b),final=order.slice().sort((a,b)=>after[b]-after[a]);
 open('<h2>得点移動</h2><div class="transfer">'+escape(flow)+'</div><div id="scorestage" aria-live="polite">局開始時の順位</div><div class="scoregrid staged" id="scoregrid">'+order.map(i=>'<div class="scorecard" data-tier="'+tier(before,i)+'" data-player="'+i+'">'+avatar(players[i],i)+'<span class="rank">'+rank(before,i)+'位</span><div class="scoretext"><span class="scoreplayer">'+escape(players[i].name)+'</span><small>局開始時</small><strong>'+format(before[i])+'</strong></div><span class="delta"></span></div>').join('')+'</div><button id="scorenext" class="gold" disabled>'+escape(nextLabel)+'</button>','score');
 const $=id=>document.getElementById(id),grid=$('scoregrid'),button=$('scorenext'),cards=new Map(Array.from(grid.children).map(e=>[+e.dataset.player,e]));
 button.onclick=onNext;
 const current=()=>valid()&&grid.isConnected, reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
 later(()=>{
  if(!current())return;
  if(before.some((v,i)=>v!==after[i]))onScore?.();
  $('scorestage').textContent=before.some((v,i)=>v!==settlementBefore[i])?'得点・リーチ供託を精算中':'得点を精算中';
  for(const [i,e] of cards){const d=after[i]-before[i],delta=e.querySelector('.delta');delta.textContent=signed(d,format);delta.classList.add(d>0?'gain':d<0?'loss':'neutral');e.querySelector('small').textContent=format(before[i])+' →'}
  const start=performance.now();
  function frame(now){
   if(!current())return;
   const f=reduced?1:Math.min(1,Math.max(0,(now-start)/900));
   for(const [i,e] of cards)e.querySelector('.scoretext strong').textContent=format(before[i]+(after[i]-before[i])*(1-Math.pow(1-f,2)));
   if(f<1)requestAnimationFrame(frame);else later(moveRanks,300)
  }
  requestAnimationFrame(frame)
 },950);
 function moveRanks(){
  if(!current())return;
  const rects=new Map(Array.from(cards,([i,e])=>[i,e.getBoundingClientRect()])),changed=order.some((i,k)=>i!==final[k])||order.some(i=>rank(before,i)!==rank(after,i));
  $('scorestage').textContent=changed?'順位が変動！':'順位確定';if(changed)onRank?.();
  for(const i of final){const e=cards.get(i);grid.append(e);e.querySelector('.rank').textContent=rank(after,i)+'位';e.dataset.tier=tier(after,i);e.querySelector('small').textContent='精算後'}
  for(const [i,e] of cards){const a=rects.get(i),b=e.getBoundingClientRect(),dx=a.left-b.left,dy=a.top-b.top;if((dx||dy)&&!reduced&&e.animate){e.classList.add('moving');const anim=e.animate([{transform:'translate('+dx+'px,'+dy+'px)'},{transform:'translate(0,0)'}],{duration:700,easing:'cubic-bezier(.2,.8,.2,1)'});anim.onfinish=()=>e.classList.remove('moving')}}
  later(()=>{if(current()){$('scorestage').textContent='順位確定';button.dataset.ready='1';button.disabled=false;onReady?.(button)}},changed&&!reduced?780:180)
 }
}
function finalMarkup({players,avatar,format,escape,initial,reason,actions}){
 const list=placements(players),winner=list[0],ties=list.filter(x=>x.rank===1),scores=list.map(x=>x.p.score);
 return '<h2>終局・最終順位</h2><div class="transfer">'+escape(reason||'')+'</div><div class="rankwrap final-placements"><div class="rankhero">'+avatar(winner.p,winner.i)+'<b>'+(ties.length>1?'同率1位':escape(winner.p.name)+' 優勝')+'</b></div><div class="ranklist">'+list.map(({p,i,rank},index)=>'<div class="rankbar" data-rank="'+rank+'" data-tier="'+tier(scores,index)+'" style="--rank-delay:'+(150+index*620)+'ms"><span class="rank">'+rank+'位</span>'+avatar(p,i)+'<span class="rank-name">'+escape(p.name)+'</span><strong>'+format(p.score)+'</strong><span class="delta '+(p.score>=initial?'gain':'loss')+'">'+signed(p.score-initial,format)+'</span></div>').join('')+'</div></div>'+actions(150+list.length*620)
}
function finalAudio({count,later,valid,rankCue,victory}){
 if(matchMedia('(prefers-reduced-motion: reduce)').matches){if(valid())victory();return}
 for(let i=0;i<count;i++)later(()=>{if(valid())rankCue()},150+i*620);
 later(()=>{if(valid())victory()},150+count*620)
}
// Intensity reflects the actual win payout (not the riichi deposit). The
// eight-tile beginner game intentionally reaches its top celebration earlier.
const WIN_TIERS=['standard','high','grand','legend'];
function winTier(points,profile='normal'){
 const value=Number.isFinite(points)?points:0;
 return value>=(profile==='plus'?12000:16000)?'legend':value>=8000?'grand':value>=4000?'high':'standard';
}
function maxWinTier(wins,tierOf){
 let level='standard';for(const win of wins){const next=tierOf(win);if(WIN_TIERS.indexOf(next)>WIN_TIERS.indexOf(level))level=next}return level
}
function winCue(cue,level){
 return ['ron','tsumo'].includes(cue)&&WIN_TIERS.includes(level)&&level!=='standard'?cue+'-'+level:cue
}
function setWinTier(el,cue,level='standard'){
 if(['ron','tsumo'].includes(cue))el.dataset.winTier=WIN_TIERS.includes(level)?level:'standard';else delete el.dataset.winTier;
}

// Shared falling strike: the discarded tile stays the actual impact point.
// Intensity changes paint only and never modifies the result timeline.
function ronBeamCue(level){return level==='standard'||!WIN_TIERS.includes(level)?'ron-beam':'ron-beam-'+level}
function renderRonBeam(el,{x,y,w,h,tileWidth,tileHeight,level='standard'}){
 const n=Math.max(0,WIN_TIERS.indexOf(level)),colors=[
 ['#ff802a','#fff4c5','#ffe1a1','#ff9c49'],
 ['#f8b62e','#fff8cf','#ffe287','#eab240'],
 ['#9b4df2','#fdf0ff','#cba5ff','#8b6aff'],
 ['#5fcfff','#fffdf2','#ffe488','#b48aff']
 ][n],scale=n===0?1:Math.min(1,Math.max(.65,Math.min(w,h)/300));
 const [a,c,rim,edge]=colors,core=[6,9,12,15][n]*scale,aura=[25,36,49,65][n]*scale;
 // Cover the full discarded tile at the impact peak, with a small
 // outward spread at higher tiers; retain the original tall spikes.
 const tw=Number.isFinite(tileWidth)&&tileWidth>0?tileWidth:Math.max(14,Math.min(36,Math.min(w,h)*.058)),th=Number.isFinite(tileHeight)&&tileHeight>0?tileHeight:tw/.72;
 const crownX=tw*[1.04,1.12,1.20,1.27][n]/3.5,crownY=[24,31,39,51][n]*scale;
 // Focus the beam down to the tile width over the final section. Keep
 // the full beam and aura above it, without spilling sideways on landing.
 const tipHalf=tw*[.50,.52,.54,.56][n],upperHalf=Math.max(90,aura*1.55),tileTop=y-th*.5,taperTop=Math.max(-40,tileTop-Math.max(30,Math.min(76,th*1.7))),tipBottom=y+th*.49;
 const landingClip='M'+(x-upperHalf)+' -40 H'+(x+upperHalf)+' V'+taperTop+' L'+(x+tipHalf)+' '+tileTop+' V'+tipBottom+' H'+(x-tipHalf)+' V'+tileTop+' L'+(x-upperHalf)+' '+taperTop+' Z';
 const line='M'+x+' -40 L'+x+' '+y;
 const path=(cls,d,style='')=>'<path class="'+cls+'" pathLength="1" d="'+d+'" style="'+style+'"/>';
 const extra=n>=2?[-1,1].map(side=>{
  const dx=side*(n===3?49:30)*scale,sy=Math.max(-40,y-95*scale);
  return path('beam-core','M'+(x+dx)+' -40 L'+(x+dx*.74)+' '+sy+' L'+x+' '+y,'stroke:'+(n===3?(side<0?'#ffcf64':'#b187ff'):'#c195ff')+';stroke-width:'+Math.max(2,core*.35)+';opacity:.82')
 }).join(''):'';
 // Angular energy impact, anchored on the discarded tile. Every spike
 // connects to the base; no detached droplets, circles or splash particles.
 // Widen only the rising tips; the contact base coordinates stay fixed.
 const back='M-1.15 .02 L-1.94 -1.12 L-1.01 -.54 L-1.22 -1.79 L-.54 -.69 L-.55 -1.37 L-.15 -.65 L.07 -1.48 L.34 -.63 L1.03 -1.68 L.90 -.49 L1.88 -1.11 L1.15 .02 L.61 .12 L0 -.02 L-.63 .12 Z';
 // The root of the strike, not merely the tips, fills the discard face.
 // Convert its actual tile dimensions into the crown's local coordinates.
 const baseX=tw*.52/crownX,baseTop=-th*.48/crownY,baseBottom=th*.51/crownY;
 const coreX=tw*.46/crownX,coreTop=-th*.37/crownY,coreBottom=th*.46/crownY;
 const xy=(a,b)=>a.toFixed(4)+' '+b.toFixed(4);
 const front='M'+xy(-baseX,baseTop)+' L-1.80 -.81 L-.99 -.35 L-.84 -1.23 L-.49 -.38 L-.16 -.84 L-.02 -.28 L.23 -.66 L.46 -.39 L.85 -1.2 L.99 -.36 L1.79 -.84 L'+xy(baseX,baseTop)+' L'+xy(baseX,baseBottom*.68)+' L'+xy(baseX*.78,baseBottom)+' L'+xy(-baseX*.78,baseBottom)+' L'+xy(-baseX,baseBottom*.68)+' Z';
 const flare='M'+xy(-coreX,coreTop)+' L-1.38 -.54 L-.69 -.15 L-.76 -.86 L-.34 -.14 L-.17 -.49 L.01 -.06 L.28 -.39 L.43 -.13 L.79 -.85 L.72 -.15 L1.34 -.55 L'+xy(coreX,coreTop)+' L'+xy(coreX,coreBottom*.68)+' L'+xy(coreX*.72,coreBottom)+' L'+xy(-coreX*.72,coreBottom)+' L'+xy(-coreX,coreBottom*.68)+' Z';
 const crownStyle='<style>'+
 '.ron-crown-rise{transform-box:view-box;transform-origin:0 0;opacity:0;animation:ronCrownRise .60s calc(var(--delay) + 180ms) ease-out both}'+
 '@keyframes ronCrownRise{0%{opacity:0;transform:scale(.23,.08)}10%{opacity:1;transform:scale(.80,.92)}24%{opacity:1;transform:scale(1,1)}52%{opacity:.94;transform:scale(1.06,.91)}100%{opacity:0;transform:scale(1.17,.18)}}'+
 '@media(prefers-reduced-motion:reduce){.ron-crown-rise{animation:none;opacity:1}}'+
 '</style>';
 const crown='<g class="ron-impact-anchor" transform="translate('+x+' '+y+')"><g class="ron-crown-size" transform="scale('+crownX+' '+crownY+')">'+
 '<g class="ron-crown-rise" stroke-linejoin="miter" stroke-miterlimit="5" stroke-linecap="butt">'+
 '<path class="ron-crown-back" d="'+back+'" fill="url(#ronCrownBack)" stroke="'+rim+'" stroke-width=".026"/>'+
 '<path class="ron-crown-front" d="'+front+'" fill="url(#ronCrownFront)" stroke="'+c+'" stroke-width=".031"/>'+
 '<path class="ron-crown-core" d="'+flare+'" fill="'+c+'" opacity=".96"/>'+
 '</g></g></g>';
 el.dataset.winTier=WIN_TIERS[n];
 el.innerHTML='<svg viewBox="0 0 '+w+' '+h+'" width="100%" height="100%" aria-hidden="true"><defs><filter id="beamglow" x="-100%" y="-100%" width="300%" height="300%"><feGaussianBlur stdDeviation="'+[5,7,9,11][n]+'"/></filter><clipPath id="ronBeamLandingClip"><path d="'+landingClip+'"/></clipPath><linearGradient id="ronCrownBack" x2="0" y2="1"><stop offset="0" stop-color="'+rim+'" stop-opacity=".97"/><stop offset=".58" stop-color="'+edge+'" stop-opacity=".95"/><stop offset="1" stop-color="'+a+'" stop-opacity=".88"/></linearGradient><linearGradient id="ronCrownFront" x2="0" y2="1"><stop offset="0" stop-color="'+c+'" stop-opacity="1"/><stop offset=".58" stop-color="'+rim+'" stop-opacity="1"/><stop offset="1" stop-color="'+a+'" stop-opacity=".95"/></linearGradient></defs>'+crownStyle+'<g class="beam-strike" style="--delay:0ms"><g class="ron-falling-light" clip-path="url(#ronBeamLandingClip)">'+path('beam-aura',line,'stroke:'+a+';stroke-width:'+aura)+extra+path('beam-core',line,'stroke:'+c+';stroke-width:'+core)+'</g>'+crown+'</g></svg>';
 el.className='strike';
}

function roleMarkup({role,name,player,word,cast,accent,accent2,motif,tier:level,index,count,elapsed=0,escape}){
 return '<section class="role-cutin" data-role="'+role+'" data-tier="'+level+'" data-motif="'+motif+'" style="--accent:'+accent+';--accent2:'+accent2+';--shade:'+accent+';--elapsed:'+Math.max(0,elapsed)+'ms;--title-chars:'+Math.max(2,name.length)+'"><div class="cutin-winner">'+escape(player)+'　'+escape(word)+(count>1?'<small>'+(index+1)+' / '+count+'</small>':'')+'</div><div class="cutin-cast" data-count="'+cast.length+'" data-many="'+(cast.length>3)+'" style="--count:'+cast.length+'">'+cast.map((c,j)=>'<div class="cutin-character" style="--char-color:'+c.color+';--arrival:'+Math.min(260,j*90)+'ms;--from-x:'+(j<(cast.length-1)/2?-90:j>(cast.length-1)/2?90:0)+'px"><img src="'+c.src+'" data-character-alt="'+c.id+'" alt="'+escape(c.name)+'"><span class="cutin-char-name">'+(c.label??escape(c.name))+'</span></div>').join('')+'</div><div class="cutin-title"><strong data-role-name="'+role+'">'+escape(name)+'</strong></div></section>'
}
global.BodojanResults=Object.freeze({rank,tier,placements,scoreStage,finalMarkup,finalAudio,roleMarkup,winTier,maxWinTier,winCue,setWinTier,ronBeamCue,renderRonBeam,roleCutinMs:2400});
})(globalThis);
