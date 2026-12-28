/* Shared result display only. All points come from the authoritative settlement. */
(function(root){
 const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 function panel({avatar,name,character,dealer,groups,winningTile,openGroups=0,meldKinds=[],dora,uraDora,doras,uraDoras,doraIndicator=null,uraIndicator=null,doraIndicators,uraIndicators,drawLabel,rows,secondaryRoles=[],amount,pot=0,format,tile,high=false}){
  let marked=false;
  const tiles=groups.filter(g=>g.length).map((g,i)=>{
   // A tile may occur in multiple groups. Mark one copy, never a previously called tile.
   const kind=meldKinds[i]||'pon',label=({pon:'ポン',chi:'チー',minkan:'明カン',ankan:'暗カン',kakan:'加カン'})[kind]||'鳴き';
   return '<div class="rd-group'+(i<openGroups?' rd-open':'')+'"'+(i<openGroups?' title="'+label+'済み" aria-label="'+label+'済み"':'')+'>'+g.map(t=>{
    const markedHere=!marked&&i>=openGroups&&winningTile!=null&&t===winningTile;
    if(markedHere)marked=true;
    return '<div class="rd-tile'+(markedHere?' rd-winning':'')+'">'+tile(t,'dora-result')+'</div>';
   }).join('')+'</div>';
  }).join('');
  const score=n=>esc(format(n))+'<small> 点</small>';
  // Display role names separately from score rows. No arithmetic is performed.
  const refs=[...new Set(secondaryRoles.filter(v=>typeof v==='string'&&v.trim()))];
  const refTitle='表示中とは別の組み方で成立する役も含みます。点数には加算されません。';
  const refsHtml=!refs.length?'':refs.length<=2?
   '<div class="rd-secondary" title="'+refTitle+'"><span class="rd-secondary-label">参考役（加点なし）</span><span class="rd-secondary-names">'+refs.map(esc).join('・')+'</span></div>':
   '<details class="rd-secondary rd-secondary-more" title="'+refTitle+'"><summary><span class="rd-secondary-label">参考役 '+refs.length+'件（加点なし）</span><span class="rd-secondary-preview">'+refs.slice(0,2).map(esc).join('・')+'・…</span></summary><ul>'+refs.map(v=>'<li>'+esc(v)+'</li>').join('')+'</ul></details>';
  function doraSection(){
   const ds=Array.isArray(doras)&&doras.length?doras:dora!=null?[dora]:[],us=Array.isArray(uraDoras)&&uraDoras.length?uraDoras:uraDora!=null?[uraDora]:[];
   // Legacy and ordinary hands retain the compact original single indicator arrangement.
   if(ds.length<=1&&us.length<=1)return uraDora!=null?'<section class="rd-dora rd-dora-pair" aria-label="ドラ牌・裏ドラ牌">'+(dora!=null?'<div class="rd-dora-item"><span>ドラ牌'+(doraIndicator?'（表示 '+esc(doraIndicator)+'）':'')+'</span>'+tile(dora,'dora-result')+'</div>':'')+'<div class="rd-dora-item rd-ura"><span>裏ドラ牌'+(uraIndicator?'（表示 '+esc(uraIndicator)+'）':'')+'</span>'+tile(uraDora,'dora-result')+'</div></section>':dora!=null?'<section class="rd-dora"><span>ドラ牌'+(doraIndicator?'（表示 '+esc(doraIndicator)+'）':'')+'</span>'+tile(dora,'dora-result')+'</section>':'';
   const row=(xs,inds,name,cls='')=>xs.length?'<div class="rd-extra-doras">'+xs.map((t,i)=>'<div class="rd-dora-item '+cls+'" title="'+esc(name)+' '+(i+1)+'（表示 '+esc(inds?.[i]??'')+'）"><span>'+esc(name)+(i+1)+'</span>'+tile(t,'dora-result')+'</div>').join('')+'</div>':'';
   return '<section class="rd-dora rd-dora-pair" aria-label="ドラ牌・裏ドラ牌">'+row(ds,doraIndicators,'ドラ')+row(us,uraIndicators,'裏ドラ','rd-ura')+'</section>'
  }
  return '<article class="rd-card'+(high?' rd-high':'')+'">'+
   '<header class="rd-person">'+avatar+'<div><strong>'+esc(name)+'</strong><span>'+esc(character)+(dealer?' <b>親</b>':'')+'</span></div></header>'+
   '<section class="rd-hand"><div class="rd-caption">和了した手牌'+(openGroups?'（下線：鳴き・暗カン）':'')+(marked?'<span class="rd-key">'+esc(drawLabel)+'牌</span>':'')+'</div><div class="rd-tiles">'+tiles+'</div></section>'+
   doraSection()+
   '<section class="rd-breakdown"><div class="rd-caption">得点の内訳</div><dl>'+rows.map(([label,v,reading,unit='点'])=>'<div><dt>'+esc(label)+(reading?' <small class="rd-reading">'+esc(reading)+'</small>':'')+'</dt><dd>'+esc(format(v))+'<small> '+esc(unit)+'</small></dd></div>').join('')+'</dl>'+refsHtml+'</section>'+
   '<footer class="rd-totals">'+(pot?'<div class="rd-subtotal"><span>和了点</span><b>'+score(amount)+'</b><span>供託（リーチ棒）</span><b>＋'+score(pot)+'</b></div>':'')+
   '<div class="rd-amount"><span>'+(pot?'獲得点（供託込み）':'和了点')+'</span><strong>'+score(amount+pot)+'</strong></div></footer></article>';
 }
 // All content exists before the animation. Only visibility and paint change,
 // so native scrolling, the result's reserved height and the proceed button
 // don't move. Multiple winners advance a row wave together, with one cue.
 // Measure the real scrollport before the first animation frame. Try roomier
 // layout first; only use denser styles when the rendered card cannot fit.
 function fit(container){
  const details=container?.querySelector?.('.result-details');
  if(!details||!details.dataset||details.clientHeight<=0)return;
  let note=container.querySelector('.rd-scroll-note');
  if(note)note.hidden=true;
  const oldScroll=details.scrollTop;
  delete details.dataset.rdFit;
  const overflow=()=>details.scrollHeight>details.clientHeight+1||details.scrollWidth>details.clientWidth+1;
  if(overflow())details.dataset.rdFit='compact';
  if(overflow())details.dataset.rdFit='tight';
  const needsScroll=overflow();
  if(needsScroll){
   if(!note){
    note=root.document.createElement('p');note.className='rd-scroll-note';note.textContent='上下にスクロールして内訳を確認';
    details.after(note);
   }
   note.hidden=false;
  }
  details.scrollTop=oldScroll;
 }
 let resizeFrame=0;
 function fitOnResize(){
  if(resizeFrame||!root.requestAnimationFrame)return;
  resizeFrame=root.requestAnimationFrame(()=>{resizeFrame=root.requestAnimationFrame(()=>{resizeFrame=0;const p=root.document?.querySelector?.('#panel[data-view="result"]');if(p&&p.getClientRects().length)fit(p)})});
 }
 root.addEventListener?.('resize',fitOnResize);
 root.visualViewport?.addEventListener('resize',fitOnResize);
 const reveals=new WeakMap(),ROW_DELAY=650,FIRST_DELAY=250,FINAL_PAUSE=350,FINAL_CUE_TAIL=1450;
 const nodesOf=panel=>Array.from(panel.querySelectorAll?.('.rd-breakdown dl>div,.rd-secondary,.rd-subtotal,.rd-amount')||[]);
 const show=(nodes,animated=false,final=false)=>nodes.forEach(el=>{
  el.classList?.remove('rd-pending');
  if(animated)el.classList?.add(final?'rd-total-pop':'rd-row-pop');
 });
 function finish(state){
  if(!state.active)return false;
  state.active=false;
  root.clearTimeout?.(state.timer);
  root.document?.removeEventListener?.('visibilitychange',state.visibility);
  root.removeEventListener?.('pagehide',state.pagehide);
  show(state.nodes);
  // Clear the transient animations on cancellation as well.
  state.nodes.forEach(el=>el.classList?.remove('rd-row-pop','rd-total-pop'));
  return true;
 }
 function cancel(container){
  if(!container)return false;
  const state=reveals.get(container);
  if(!state||!finish(state))return false;
  if(state.played)state.stop?.();
  return true;
 }
 function reveal(container,{key,valid=()=>true,play=()=>{},stop=()=>{},animate=true}={}){
  if(!container?.querySelectorAll)return false;
  const previous=reveals.get(container);
  cancel(container);
  const nodes=nodesOf(container);
  if(!nodes.length)return false;
  fit(container);
  // Resuming/replacing a result that already appeared never restarts a sound
  // or hides its values, even when the room recreates the result DOM.
  if(previous&&previous.key===key){show(nodes);return false}
  const cards=Array.from(container.querySelectorAll('.rd-card')),stages=[];
  const rows=cards.map(card=>Array.from(card.querySelectorAll('.rd-breakdown dl>div')));
  const max=Math.max(0,...rows.map(a=>a.length));
  for(let i=0;i<max;i++)stages.push({nodes:rows.map(a=>a[i]).filter(Boolean),cue:'role'});
  const refs=cards.flatMap(card=>Array.from(card.querySelectorAll('.rd-secondary')));
  const subtotals=cards.flatMap(card=>Array.from(card.querySelectorAll('.rd-subtotal')));
  if(subtotals.length)stages.push({nodes:[...refs,...subtotals],cue:'role'});
  const totals=cards.flatMap(card=>Array.from(card.querySelectorAll('.rd-amount')));
  stages.push({nodes:[...(!subtotals.length?refs:[]),...totals],cue:'role-high',final:true});
  const state={key,nodes,active:false,played:false,stop,timer:null,visibility:null};
  reveals.set(container,state);
  if(!animate||!root.setTimeout||root.matchMedia?.('(prefers-reduced-motion: reduce)').matches||root.document?.hidden||!valid()){show(nodes);return false}
  state.active=true;
  nodes.forEach(el=>el.classList?.add('rd-pending'));
  state.visibility=()=>{if(root.document?.hidden)cancel(container)};
  root.document?.addEventListener?.('visibilitychange',state.visibility);
  // A navigation can arrive while the iframe/socket is still settling.
  root.addEventListener?.('pagehide',state.pagehide=()=>cancel(container));
  let i=0;
  function step(){
   if(reveals.get(container)!==state||!state.active)return;
   if(!valid()||root.document?.hidden||root.matchMedia?.('(prefers-reduced-motion: reduce)').matches){cancel(container);return}
   const stage=stages[i++];
   show(stage.nodes,true,stage.final);
   state.played=true;play(stage.cue);
   if(stage.final){
    const details=container.querySelector?.('.result-details');
    if(details&&!details.classList.contains('rd-multi')&&details.scrollTop===0&&details.scrollHeight>details.clientHeight+1)details.scrollTop=details.scrollHeight-details.clientHeight;
    // Preserve the final visual immediately but allow a proceed/exit gesture
    // during the cue tail to cancel the currently playing result-only sound.
    state.timer=root.setTimeout(()=>finish(state),FINAL_CUE_TAIL);
    return;
   }
   state.timer=root.setTimeout(step,ROW_DELAY+(stages[i]?.final?FINAL_PAUSE:0));
  }
  state.timer=root.setTimeout(step,FIRST_DELAY);
  return true;
 }
 root.BodojanResultDetail={panel,reveal,cancel};
})(globalThis);
