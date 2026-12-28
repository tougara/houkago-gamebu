/* The authenticated observer sees the existing table from one actual seat.
 * Rendering order changes only in the client; no perspective action is sent. */
window.BodojanSpectatorBoard=(()=>{
 'use strict';
 function allowed(room,id){
  const v=room?.bodojan;
  return v?.spectator===true&&room.spectators?.some(p=>p.id===id&&p.spectator===true)&&Array.isArray(v.players)&&v.players.length>=2&&v.players.length<=4&&v.players.every(p=>Array.isArray(p.hand));
 }
 function index(v,selected){const i=v.players.findIndex(p=>p.id===selected);return i<0?0:i}
 function paint(v,selected,change){
  const n=v.players.length,i=index(v,selected),p=v.players[i],setup=v.phase==='setup',locked=['opening','result','end'].includes(v.phase);
  document.body.classList.add('spectator-board');
  const status=document.querySelector('#online-status,.plus-online-status');if(status){status.textContent='神視点';status.title='観戦専用（対局操作不可）';status.setAttribute('aria-label',status.title)}
  if(setup)return;
  const hint=document.getElementById('hint');if(hint){hint.textContent=p.name+' の視点';hint.title='観戦中：キャラクターをタップして卓を回転'}
  const center=document.getElementById('status');if(center&&['turn','draw'].includes(v.phase)&&v.players[v.turn])center.textContent=(v.phase==='draw'?'ツモ待ち：':'手番：')+v.players[v.turn].name;
  const controls=document.querySelector('#actions .game-controls');
  if(controls){
   let select=controls.querySelector('.spectator-perspective');
   if(!select){select=document.createElement('select');select.className='spectator-perspective';select.setAttribute('aria-label','神視点・見るプレイヤー');select.title='選んだプレイヤーの位置へ卓を回転';controls.prepend(select)}
   const roster=v.players.map(q=>q.id+':'+q.name).join('|');if(select.dataset.roster!==roster){select.replaceChildren(...v.players.map(q=>{const o=document.createElement('option');o.value=q.id;o.textContent=q.name;return o}));select.dataset.roster=roster}
   select.value=p.id;select.disabled=locked;select.onchange=()=>change(select.value);
  }
  const rel=n===4?[2,1,3]:n===3?[1,null,2]:[1,null,null];
  for(const [j,id] of ['top','left','right','self-seat'].entries()){
   const el=document.getElementById(id),offset=j===3?0:rel[j];if(!el||offset===null)continue;
   const q=v.players[(i+offset)%n];el.dataset.spectatorSeat=q.id;el.classList.toggle('spectator-seat-select',!locked&&offset!==0);
   el.onclick=()=>{if(!locked&&offset!==0)change(q.id)};
   if(offset!==0){el.setAttribute('role','button');el.tabIndex=locked?-1:0;el.setAttribute('aria-label',q.name+' の視点に切り替える');el.onkeydown=e=>{if(!locked&&(e.key==='Enter'||e.key===' ')){e.preventDefault();change(q.id)}}}
  }
  const hand=document.getElementById('handrow');if(hand){hand.classList.remove('locked');hand.querySelectorAll('.handtile').forEach(el=>{el.classList.remove('dim','can');el.dataset.discardable='false'})}
  document.getElementById('table')?.classList.remove('decision-visible');
 }
 return {allowed,index,paint};
})();
