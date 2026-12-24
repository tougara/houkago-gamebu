/* Shared result display only. All points come from the authoritative settlement. */
(function(root){
 const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 function panel({avatar,name,character,dealer,groups,winningTile,openGroups=0,dora,uraDora,drawLabel,rows,secondaryRoles=[],amount,pot=0,format,tile,high=false}){
  let marked=false;
  const tiles=groups.filter(g=>g.length).map((g,i)=>{
   // A tile may occur in multiple groups. Mark one copy, never a previously called tile.
   return '<div class="rd-group'+(i<openGroups?' rd-open':'')+'"'+(i<openGroups?' title="ポン済み" aria-label="ポン済み"':'')+'>'+g.map(t=>{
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
  return '<article class="rd-card'+(high?' rd-high':'')+'">'+
   '<header class="rd-person">'+avatar+'<div><strong>'+esc(name)+'</strong><span>'+esc(character)+(dealer?' <b>親</b>':'')+'</span></div></header>'+
   '<section class="rd-hand"><div class="rd-caption">和了した手牌'+(openGroups?'（下線：ポン）':'')+(marked?'<span class="rd-key">'+esc(drawLabel)+'牌</span>':'')+'</div><div class="rd-tiles">'+tiles+'</div></section>'+
   (uraDora!=null?'<section class="rd-dora rd-dora-pair" aria-label="ドラ牌・裏ドラ牌">'+(dora!=null?'<div class="rd-dora-item"><span>ドラ牌</span>'+tile(dora,'dora-result')+'</div>':'')+'<div class="rd-dora-item rd-ura"><span>裏ドラ牌</span>'+tile(uraDora,'dora-result')+'</div></section>':dora!=null?'<section class="rd-dora"><span>ドラ牌</span>'+tile(dora,'dora-result')+'</section>':'')+
   '<section class="rd-breakdown"><div class="rd-caption">得点の内訳</div><dl>'+rows.map(([label,v,reading])=>'<div><dt>'+esc(label)+(reading?' <small class="rd-reading">'+esc(reading)+'</small>':'')+'</dt><dd>'+score(v)+'</dd></div>').join('')+'</dl>'+refsHtml+'</section>'+
   '<footer class="rd-totals">'+(pot?'<div class="rd-subtotal"><span>和了点</span><b>'+score(amount)+'</b><span>供託（リーチ棒）</span><b>＋'+score(pot)+'</b></div>':'')+
   '<div class="rd-amount"><span>'+(pot?'獲得点（供託込み）':'和了点')+'</span><strong>'+score(amount+pot)+'</strong></div></footer></article>';
 }
 root.BodojanResultDetail={panel};
})(globalThis);
