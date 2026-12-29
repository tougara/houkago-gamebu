/* Shared reference presentation. Callers provide only game-specific data,
   existing tile renderers and their own actions; scoring is never performed here. */
(function(root){
 'use strict';
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 function roleCard({name,score,description,example='',before='',note='',base=false,id=null}){
  const title=base?'<div class="role-title"><b data-role-name="'+id+'">'+name+'</b><strong>'+score+'</strong></div>':'<h3><span>'+name+'</span><strong>'+score+'</strong></h3>';
  return '<'+(base?'article':'section')+' class="'+(base?'role-sheet':'pr-card')+'">'+title+'<p'+(id===null?'':' data-role-description="'+id+'"')+'>'+description+'</p>'+before+example+note+'</'+(base?'article':'section')+'>';
 }
 function referenceCard(title,html){return '<section class="pr-card"><h3>'+title+'</h3>'+html+'</section>'}
 function grouped(groups,flat,label=()=>'',labels=false){
  const total=groups.reduce((n,g)=>n+g.length,0);
  return '<div class="pr-groups" data-tile-count="'+total+'" data-group-count="'+groups.length+'" style="--pr-total:'+total+'">'+groups.map(g=>'<div class="pr-group" style="--pr-length:'+g.length+'">'+flat(g)+(labels?'<small>'+label(g)+'</small>':'')+'</div>').join('')+'</div>';
 }
 function inventoryControls(total,mode,action){
  return '<div class="inventory-mode-controls" aria-label="表示方法">'+[['types','種類別'],['all','全'+total+'枚']].map(([id,label])=>'<button type="button" aria-pressed="'+(mode===id)+'" data-inventory-mode="'+id+'" onclick="'+esc(action(id))+'">'+label+'</button>').join('')+'</div>';
 }
 function inventoryCard({tile,qty=4,red=false,name='',qualifier='',base=false}){
  const label=red?' aria-label="通常'+(qty-1)+'・赤1"':base?' aria-label="'+qty+'枚"':'';
  return '<div class="inventory-type-card"'+(base?' aria-label="'+qty+'枚"':'')+'>'+tile+'<b class="inventory-count"'+(red?label:'')+'>'+(name?'<span class="inventory-honor-name">'+name+'</span>':'')+(name?'<span class="inventory-honor-qty">'+qty+'枚</span>':qty+'枚')+(red?'<small class="inventory-red-count">赤1</small>':'')+(qualifier?' <span class="inventory-qualifier">'+qualifier+'</span>':'')+'</b></div>';
 }
 function inventoryFamily(title,qty,body){
  return '<section class="inventory-family"><h3 class="inventory-family-title"><span>'+title+'</span><small>'+qty+'枚</small></h3>'+body+'</section>';
 }
 function referenceScreen({head,lead,controls,content,inventory=false}){
  return '<div class="pr-screen'+(inventory?' inventory-plus':'')+'">'+head+(inventory?controls+lead:lead+controls)+'<div class="pr-scroll'+(inventory?' inventory-scroll':'')+'" role="region" aria-label="'+(inventory?'牌一覧':'説明・一覧')+'" tabindex="0">'+content+'</div></div>';
 }
 function cpuSettingsForm(fields,base=false){
  const header=base?'compact-subhead':'setup-dialog-head',body=base?'settings match-fields':'plus-match-fields',cancel=base?'cancelMatchSettings()':'closeSetupDialog()',finish=base?'closeMatchSettings()':'finishMatchSettings()';
  return '<div class="'+header+'"><h2>CPU対局設定</h2><button onclick="'+cancel+'">キャンセル</button></div><div class="'+body+'">'+fields+'</div><div class="cpu-settings-actions" style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px"><button type="button" onclick="'+(base?'resetLocalMatchDefaults()':'resetPlusMatchDefaults()')+'">デフォルトに戻す</button><button type="button" class="gold'+(base?' compact-done':'')+'" onclick="'+finish+'">設定を完了</button></div>';
 }
 function plusCpuForm(settings,lengths,limits,difficulties,yakuLabel,options){
  const fields=[
   ['人数','match-count',[2,3,4].map(n=>[n,n+'人（CPU'+(n-1)+'人）']),settings.count],
   ['対局','match-length',lengths.map((n,i)=>[i,n.split('（')[0]]),settings.length],
   ['同時ロン','match-multi',[[true,'全員ロン'],[false,'頭ハネ']],settings.multi],
   ['持ち時間＋予備','match-limit',limits.map(n=>[n,n+'秒＋'+(n>=60?0:20)+'秒']),settings.limit],
   ['フリテン（ロンの制限）','match-furiten',[[false,'なし'],[true,'あり']],settings.furiten],
   [yakuLabel,'match-yaku',[[false,'不要'],[true,'必須']],settings.requireYaku],
   ['CPU難易度','match-cpu',difficulties,settings.cpuDifficulty],
   ['親の得点倍率','match-dealer-bonus',[[false,'なし'],[true,'あり（1.5倍）']],settings.dealerBonus],
   ['本場の追加点','match-honba-bonus',[[false,'なし'],[true,'あり']],settings.honbaBonus]
  ];
  return cpuSettingsForm(fields.map(([label,id,choices,value])=>'<label>'+esc(label)+'<select id="'+id+'"'+(id==='match-yaku'?' aria-label="'+esc(label)+'"':'')+'>'+options(choices,value)+'</select></label>').join(''));
 }
 root.BodojanReferenceUI=Object.freeze({roleCard,referenceCard,grouped,inventoryControls,inventoryCard,inventoryFamily,referenceScreen,cpuSettingsForm,plusCpuForm});
})(typeof window!=='undefined'?window:globalThis);
