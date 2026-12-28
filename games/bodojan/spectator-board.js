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
  const hint=document.getElementById('hint');if(hint){hint.textContent=p.name+' の視点';hint.title='観戦中：キャラクターや卓上の手牌をタップして卓を回転'}
  const center=document.getElementById('status');if(center&&['turn','draw'].includes(v.phase)&&v.players[v.turn])center.textContent=(v.phase==='draw'?'ツモ待ち：':'手番：')+v.players[v.turn].name;
  const controls=document.querySelector('#actions .game-controls');
  if(controls){
   let select=controls.querySelector('.spectator-perspective');
   if(!select){select=document.createElement('select');select.className='spectator-perspective';select.setAttribute('aria-label','神視点・見るプレイヤー');select.title='選んだプレイヤーの位置へ卓を回転';controls.prepend(select)}
   const roster=v.players.map(q=>q.id+':'+q.name).join('|');if(select.dataset.roster!==roster){select.replaceChildren(...v.players.map(q=>{const o=document.createElement('option');o.value=q.id;o.textContent=q.name;return o}));select.dataset.roster=roster}
   select.value=p.id;select.disabled=locked;select.onchange=()=>change(select.value);
  }
  const rel=n===4?[2,1,3]:n===3?[1,null,2]:[1,null,null];
  // The icon and the standing hand are two targets for the same physical
  // seat. Use the same relative mapping as the normal board, and never
  // leave a stale click handler on a seat that is absent or locked.
  function bindSeat(el,offset,cls){
   if(!el)return;
   const q=offset===null?null:v.players[(i+offset)%n],canSwitch=!!q&&!locked&&offset!==0;
   el.classList.toggle(cls,canSwitch);
   if(q)el.dataset.spectatorSeat=q.id;else delete el.dataset.spectatorSeat;
   if(canSwitch){
    const label=q.name+' の視点に切り替える';
    el.setAttribute('role','button');el.tabIndex=0;el.setAttribute('aria-label',label);el.title=label;
    el.onclick=e=>{e.stopPropagation();change(q.id)};
    el.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();e.stopPropagation();change(q.id)}};
   }else{
    el.onclick=null;el.onkeydown=null;
    el.removeAttribute('role');el.removeAttribute('tabindex');el.removeAttribute('aria-label');el.removeAttribute('title');
   }
  }
  for(const [j,id] of ['top','left','right','self-seat'].entries()){
   const offset=j===3?0:rel[j];
   bindSeat(document.getElementById(id),offset,'spectator-seat-select');
   if(j<3)bindSeat(document.getElementById('backs-'+id),offset,'spectator-hand-select');
  }
  const hand=document.getElementById('handrow');if(hand){hand.classList.remove('locked');hand.querySelectorAll('.handtile').forEach(el=>{el.classList.remove('dim','can');el.dataset.discardable='false'})}
  document.getElementById('table')?.classList.remove('decision-visible');
 }
 // Role changes are host-only and are revalidated by the server.
 function swapChoices(room){
  if(!room?.roleSwap)return [];
  const g=room.bodojan,w=room.spectators?.[0],members=room.members||[];
  if(g&&(!['setup','result'].includes(g.phase)||g.finished||g.plan?.finished))return [];
  const seats=g?g.players:members,online=id=>members.some(m=>m.id===id&&m.connected);
  const options=[];
  if(w?.connected){
   for(const p of seats)if(p.cpu||online(p.id))options.push({seatId:p.id,observerId:w.id,label:w.name+' → '+p.name+(p.cpu?'の席（CPU交代）':'と交代')});
   if(!g&&members.length<4)options.push({seatId:null,observerId:w.id,label:w.name+' → 空いている対局席'});
  }else if(!w&&(!g||members.length>1)){
   for(const p of seats)if(!p.cpu&&online(p.id))options.push({seatId:p.id,observerId:null,label:p.name+' → 神視点'+(g?'（CPUが引き継ぐ）':'')});
  }
  return options
 }
 function mountSwap(room,id,send,anchor,kind='label'){
  if(!anchor||room?.hostId!==id||!swapChoices(room).length)return;
  let b=anchor.parentElement?.querySelector(':scope > .role-swap-trigger');
  if(kind==='lobby')b=anchor.querySelector(':scope > .role-swap-trigger');
  if(!b){
   b=document.createElement('button');b.type='button';b.className='role-swap-trigger';b.textContent='神視点交代';
   if(kind==='score'){
    const row=document.createElement('div');row.className='role-swap-score-actions';anchor.before(row);row.append(b,anchor);
   }else if(kind==='lobby')anchor.append(b);
   else anchor.replaceWith(b);
  }
  b.onclick=()=>{
   const choices=swapChoices(room);if(!choices.length)return;
   document.querySelector('.role-swap-dialog')?.remove();
   const d=document.createElement('dialog');d.className='role-swap-dialog';
   const title=document.createElement('h2');title.textContent='プレイヤーと神視点の交代';
   const note=document.createElement('p');note.textContent=room.bodojan?'現在の席順・得点は引き継ぎます。次の局から交代後の役割になります。':'対局者と神視点の役割を変更します。';
   const select=document.createElement('select');select.setAttribute('aria-label','交代する人・席');
   choices.forEach((c,i)=>{const o=document.createElement('option');o.value=i;o.textContent=c.label;select.append(o)});
   const row=document.createElement('div');row.className='role-swap-dialog-actions';
   const cancel=document.createElement('button');cancel.type='button';cancel.textContent='戻る';
   const ok=document.createElement('button');ok.type='button';ok.textContent='交代する';
   row.append(cancel,ok);d.append(title,note,select,row);document.body.append(d);
   cancel.onclick=()=>d.close();d.addEventListener('close',()=>d.remove(),{once:true});
   ok.onclick=()=>{const c=choices[+select.value];if(!c)return;send({type:'bodojan-role-swap',seatId:c.seatId,observerId:c.observerId,stamp:room.bodojan?.stamp});d.close()};
   d.showModal();
  };
 }
 return {allowed,index,paint,swapChoices,mountSwap};
})();
