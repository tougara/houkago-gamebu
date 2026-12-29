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
function renderRonBeam(el,{x,y,w,h,level='standard'}){
 const n=Math.max(0,WIN_TIERS.indexOf(level)),colors=[
 ['#ff802a','#fff4c5','#ffe1a1','#ff9c49'],
 ['#f8b62e','#fff8cf','#ffe287','#eab240'],
 ['#9b4df2','#fdf0ff','#cba5ff','#8b6aff'],
 ['#5fcfff','#fffdf2','#ffe488','#b48aff']
 ][n],scale=n===0?1:Math.min(1,Math.max(.65,Math.min(w,h)/300));
 const [a,c,rim,edge]=colors,core=[6,9,12,15][n]*scale,aura=[25,36,49,65][n]*scale,rad=[24,31,39,51][n]*scale;
 const line='M'+x+' -40 L'+x+' '+y;
 const path=(cls,d,style='')=>'<path class="'+cls+'" pathLength="1" d="'+d+'" style="'+style+'"/>';
 const extra=n>=2?[-1,1].map(side=>{
  const dx=side*(n===3?49:30)*scale,sy=Math.max(-40,y-95*scale);
  return path('beam-core','M'+(x+dx)+' -40 L'+(x+dx*.74)+' '+sy+' L'+x+' '+y,'stroke:'+(n===3?(side<0?'#ffcf64':'#b187ff'):'#c195ff')+';stroke-width:'+Math.max(2,core*.35)+';opacity:.82')
 }).join(''):'';
 // The splash is drawn in tile-local coordinates. Its base stays on the
 // discarded tile while the back and front walls rise into a hollow crown.
 const back='M-1.08 .02 C-1.25 -.18 -1.35 -.48 -1.42 -.83 Q-1.06 -.48 -.82 -.51 Q-.73 -.63 -.72 -1.16 Q-.49 -.85 -.29 -.51 Q-.13 -.65 0 -1.03 Q.13 -.65 .29 -.51 Q.49 -.85 .72 -1.16 Q.73 -.63 .82 -.51 Q1.06 -.48 1.42 -.83 C1.35 -.48 1.25 -.18 1.08 .02 Q0 -.21 -1.08 .02Z';
 const front='M-1.13 -.07 Q-1.34 -.31 -1.49 -.73 Q-1.09 -.5 -.94 -.31 Q-.79 -.29 -.72 -.42 L-.53 -.82 Q-.43 -.41 -.27 -.28 Q-.12 -.28 0 -.58 Q.12 -.28 .27 -.28 Q.43 -.41 .53 -.82 L.72 -.42 Q.79 -.29 .94 -.31 Q1.09 -.5 1.49 -.73 Q1.34 -.31 1.13 -.07 Q.76 .28 0 .32 Q-.76 .28 -1.13 -.07Z';
 const lip='M-1.13 -.07 Q-.76 .28 0 .32 Q.76 .28 1.13 -.07';
 const drops=[[-1.48,-1.08,-28],[1.48,-1.08,28],[-.97,-1.42,-17],[.97,-1.42,17],[-.38,-1.48,-10],[.38,-1.48,10],[-1.76,-.57,-40],[1.76,-.57,40],[-.12,-1.82,-6],[.12,-1.82,6]].slice(0,[4,6,8,10][n]).map(([dx,dy,angle],i)=>
  '<g class="ron-crown-drop" style="--dx:'+dx+'px;--dy:'+dy+'px;--fall:'+(dy*.48)+'px;--delay-drop:'+(180+(i%3)*14)+'ms"><path d="M0 -.19 Q.105 -.025 .078 .035 Q0 .15 -.078 .035 Q-.105 -.025 0 -.19Z" transform="rotate('+angle+')" fill="'+(i%2?rim:c)+'" stroke="'+edge+'" stroke-width=".022"/></g>'
 ).join('');
 const crownStyle='<style>'+
 '.ron-crown-rise,.ron-crown-drop{transform-box:view-box;transform-origin:0 0;opacity:0}'+
 '.ron-crown-rise{animation:ronCrownRise .60s calc(var(--delay) + 180ms) ease-out both}'+
 '.ron-crown-drop{animation:ronCrownDrop .57s calc(var(--delay) + var(--delay-drop)) ease-out both}'+
 '@keyframes ronCrownRise{0%{opacity:0;transform:scale(.22,.06)}14%{opacity:1;transform:scale(.77,.78)}32%{opacity:1;transform:scale(1,1)}60%{opacity:.92;transform:scale(1.08,.83)}100%{opacity:0;transform:scale(1.18,.15)}}'+
 '@keyframes ronCrownDrop{0%{opacity:0;transform:translate(calc(var(--dx)*.35),calc(var(--dy)*.2)) scale(.5)}34%{opacity:1;transform:translate(var(--dx),var(--dy)) scale(1)}65%{opacity:.78}100%{opacity:0;transform:translate(calc(var(--dx)*1.32),var(--fall)) scale(.5)}}'+
 '@media(prefers-reduced-motion:reduce){.ron-crown-rise,.ron-crown-drop{animation:none;opacity:1}.ron-crown-drop{transform:translate(var(--dx),var(--dy))}}'+
 '</style>';
 const crown='<g class="ron-impact-anchor" transform="translate('+x+' '+y+')"><g transform="scale('+rad+')">'+
 '<g class="ron-crown-rise" stroke-linejoin="round" stroke-linecap="round">'+
 '<path class="ron-crown-back" d="'+back+'" fill="url(#ronCrownBack)" stroke="'+rim+'" stroke-width=".045"/>'+
 '<path class="ron-crown-front" d="'+front+'" fill="url(#ronCrownFront)" stroke="'+c+'" stroke-width=".052"/>'+
 '<path class="ron-crown-lip" d="'+lip+'" fill="none" stroke="'+rim+'" stroke-width=".065" opacity=".95"/>'+
 '</g>'+drops+'</g></g>';
 el.dataset.winTier=WIN_TIERS[n];
 el.innerHTML='<svg viewBox="0 0 '+w+' '+h+'" width="100%" height="100%" aria-hidden="true"><defs><filter id="beamglow" x="-100%" y="-100%" width="300%" height="300%"><feGaussianBlur stdDeviation="'+[5,7,9,11][n]+'"/></filter><linearGradient id="ronCrownBack" x2="0" y2="1"><stop offset="0" stop-color="'+c+'" stop-opacity=".95"/><stop offset=".5" stop-color="'+edge+'" stop-opacity=".75"/><stop offset="1" stop-color="'+a+'" stop-opacity=".36"/></linearGradient><linearGradient id="ronCrownFront" x2="0" y2="1"><stop offset="0" stop-color="'+c+'" stop-opacity=".96"/><stop offset=".46" stop-color="'+rim+'" stop-opacity=".86"/><stop offset="1" stop-color="'+a+'" stop-opacity=".5"/></linearGradient></defs>'+crownStyle+'<g class="beam-strike" style="--delay:0ms">'+path('beam-aura',line,'stroke:'+a+';stroke-width:'+aura)+extra+path('beam-core',line,'stroke:'+c+';stroke-width:'+core)+crown+'</g></svg>';
 el.className='strike';
}

function roleMarkup({role,name,player,word,cast,accent,accent2,motif,tier:level,index,count,elapsed=0,escape}){
 return '<section class="role-cutin" data-role="'+role+'" data-tier="'+level+'" data-motif="'+motif+'" style="--accent:'+accent+';--accent2:'+accent2+';--shade:'+accent+';--elapsed:'+Math.max(0,elapsed)+'ms;--title-chars:'+Math.max(2,name.length)+'"><div class="cutin-winner">'+escape(player)+'　'+escape(word)+(count>1?'<small>'+(index+1)+' / '+count+'</small>':'')+'</div><div class="cutin-cast" data-count="'+cast.length+'" data-many="'+(cast.length>3)+'" style="--count:'+cast.length+'">'+cast.map((c,j)=>'<div class="cutin-character" style="--char-color:'+c.color+';--arrival:'+Math.min(260,j*90)+'ms;--from-x:'+(j<(cast.length-1)/2?-90:j>(cast.length-1)/2?90:0)+'px"><img src="'+c.src+'" data-character-alt="'+c.id+'" alt="'+escape(c.name)+'"><span class="cutin-char-name">'+(c.label??escape(c.name))+'</span></div>').join('')+'</div><div class="cutin-title"><strong data-role-name="'+role+'">'+escape(name)+'</strong></div></section>'
}
global.BodojanResults=Object.freeze({rank,tier,placements,scoreStage,finalMarkup,finalAudio,roleMarkup,winTier,maxWinTier,winCue,setWinTier,ronBeamCue,renderRonBeam,roleCutinMs:2400});
})(globalThis);
