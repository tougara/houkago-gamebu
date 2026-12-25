/* Shared achievement presentation and legacy-selection compatibility. No gameplay counters. */
(()=>{
 'use strict';
 const core=()=>window.BodojanAchievements;
 const assetBase=typeof document!=='undefined'&&document.currentScript?.src?document.currentScript.src:null;
 const art=n=>assetBase?new URL('plus/art/'+n+'.webp',assetBase).href:'plus/art/'+n+'.webp';
 const list=()=>core()?.list?.()||[];
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const can=key=>core()?.isUnlocked?.(key)!==false;
 const charKey=n=>'plus-char:'+n;
 const cvKey=v=>'cv:'+v;
 const themeKey=(k,v)=>'theme:'+({tileColor:'tile',boardColor:'board',tilePattern:'tilePattern',boardPattern:'boardPattern'}[k]||k)+':'+v;
 const entry=key=>list().find(a=>a.reward?.key===key);
 const condition=key=>entry(key)?.description||core()?.gachaInfo?.().pool?.some(a=>a.key===key)&&'無料ガチャで解放'||'実績・無料ガチャで解放';
 const lockedText=key=>can(key)?'': ' 🔒';
 const lockAttr=key=>can(key)?'':' aria-disabled="true" data-achievement-lock="'+esc(key)+'" title="'+esc(condition(key))+'"';
 const lockMark=key=>can(key)?'':'<small class="achievement-lock-mark" aria-hidden="true">🔒 未解放</small>';
 const option=(value,label,key,current,allowCurrent=false)=>'<option value="'+esc(value)+'" '+(String(value)===String(current)?'selected ':'')+(!can(key)&&!(allowCurrent&&String(value)===String(current))?'disabled ':'')+'>'+esc(label+(key.startsWith('cv:')?(can(key)&&core().gachaInfo().pool.filter(x=>x.key.startsWith('voice:')&&x.key.endsWith(':'+key.slice(3))).every(x=>x.owned)?' 全解放':''):(can(key)?'':' 🔒 解放待ち')))+'</option>';
 function migrateLegacy(){
   const api=core();if(!api?.grantLegacy)return;
   try{
    const marker='bodojan.achievements.legacy.v1';if(localStorage.getItem(marker)==='1')return;
    const get=k=>{try{return JSON.parse(localStorage.getItem(k)||'null')}catch{return null}};
    const keys=new Set(),add=n=>{if(n===15||n===16)keys.add(charKey(n))};
    const avatar=localStorage.getItem('bodojan.plus.avatar');if(avatar!==null)add(Number(avatar));
    // Existing CPU choice is explicit for head-only avatars; default roster uses 0–5.
    const cpu=get('bodojan.plus.cpuAvatars');if(Array.isArray(cpu))cpu.forEach(add);
    // Auto picks are generated, not personally selected unlocks.
    const picks=get('bodojan.plus.characters');if(localStorage.getItem('bodojan.plus.pickMode')==='manual'&&Array.isArray(picks))picks.forEach(add);
    const audio=get('bodojan.audio');if(audio?.cv)keys.add(cvKey(audio.cv));
    // Design rewards are all gacha-only; legacy design preferences do not unlock them.
    const known=new Set([...api.list().map(a=>a.reward?.key).filter(Boolean),...(api.gachaInfo?.().pool||[]).map(x=>x.key)]);
    const old=get(api.KEY||'bodojan.achievements.v1');for(const k of [...(old?.legacy||[]),...(old?.gacha||[])])known.add(k);
    const selected=[...keys].filter(k=>known.has(k));
    if(!selected.length){localStorage.setItem(marker,'1');return;}
    Promise.resolve(api.grantLegacy(selected)).then(ok=>{try{const stored=get(api.KEY||'bodojan.achievements.v1');if(ok||selected.every(k=>stored?.legacy?.includes(k)||stored?.gacha?.includes(k)||api.list().some(a=>a.reward?.key===k&&a.unlocked)))localStorage.setItem(marker,'1')}catch{}}).catch(()=>{});
   }catch{}
 }
 let drawing=false,gachaMessage='';
 function gachaMarkup(){
   const g=core()?.gachaInfo?.();if(!g)return '<p class="achievement-empty">ガチャを読み込めませんでした。</p>';
   const pool=Array.isArray(g.pool)?g.pool:[],jackpot=n=>pool.some(x=>x.key===charKey(n)&&!x.owned);
   const portrait=(n,name,color)=>'<div class="pickup-card pickup-'+color+(jackpot(n)?'':' pickup-owned')+'"><span>'+ (jackpot(n)?'★ 大当たり':'✓ 獲得済み')+'</span><img src="'+esc(art(n))+'" alt="'+name+'"><b>'+name+'</b><small>キャラ ＋ 牌</small></div>';
   const prize=(x,i)=>'<div class="gacha-floating-prize gacha-prize-'+i+'" aria-hidden="true"><i class="'+(x.key.includes('board')?'gacha-board':'gacha-tile')+'" data-prize="'+esc(x.key.split(':').pop())+'"></i><span>'+esc(x.label)+'</span></div>';
   const status=gachaMessage||(g.tickets<g.cost?'チケットが不足しています':!g.canDraw?'現在は引けません（保存状態を確認）':'重複時は交換メダル10枚');
   return '<section class="achievement-gacha">'
   +'<div class="achievement-banner"><div class="achievement-banner-title"><small>ボド雀シリーズ 限定 PICK UP</small><b>プレミアム<br>ガチャ</b><span>大当たりは＋限定キャラ・牌</span><p>きほ・いちかが登場！<br>Plus限定キャラ・牌を<br>シリーズ共通ガチャで解放。</p></div><div class="achievement-banner-prizes">'+pool.filter(x=>x.rarity!=='jackpot').map(prize).join('')+'</div><div class="achievement-pickup">'+portrait(15,'きほ','kiho')+portrait(16,'いちか','ichika')+'</div><div class="achievement-banner-note">未獲得 '+g.remaining+' / '+g.total+' 種　・　重複あり・課金なし</div></div>'
   +'<div class="achievement-gacha-footer"><div class="achievement-gacha-note" role="status">'+esc(status)+'</div><div class="achievement-gacha-action"><button type="button" class="gacha-rate-button" data-gacha-rates>提供割合・詳細</button><button type="button" class="gold gacha-draw-button" data-achievement-draw '+(!g.canDraw||drawing?'disabled':'')+'>'+ (drawing?'抽選中…':'3枚で1回引く')+'</button></div><small>初回ログイン3枚・以降毎日1枚｜完走：ボド雀・BL雀1枚／ボド雀＋3枚｜3枚で1回</small></div>'
   +'<div class="achievement-gacha-footer"><b>交換メダル '+g.medals+' / '+g.exchangeCost+' 枚</b><div class="achievement-gacha-action"><select aria-label="交換する報酬" data-exchange-choice>'+pool.filter(x=>!x.owned).map(x=>'<option value="'+esc(x.key)+'">'+esc(x.label)+'</option>').join('')+'</select><button type="button" class="gold" data-gacha-exchange '+(g.medals<g.exchangeCost||!g.remaining?'disabled':'')+'>100枚で交換</button></div></div>'
   +'<div class="achievement-rate-modal" role="dialog" aria-label="提供割合" hidden><div class="achievement-rate-card"><div class="achievement-rate-head"><h3>提供割合・詳細</h3><button type="button" data-gacha-rates-close>閉じる</button></div><p>全報酬から抽選します。重複時は交換メダル10枚。表示は四捨五入です。</p><ul>'+[...pool].sort((a,b)=>({jackpot:0,hit:1,normal:2}[a.rarity]??2)-({jackpot:0,hit:1,normal:2}[b.rarity]??2)).map(x=>'<li class="'+(x.rarity==='jackpot'?'achievement-jackpot':x.rarity==='hit'?'achievement-hit':'')+'"><span>'+(x.rarity==='jackpot'?'🌟 大当たり　':x.rarity==='hit'?'★ 当たり　':'')+esc(x.label)+'</span><b>'+((Number(x.probability)||0)*100).toFixed(2)+'%</b></li>').join('')+'</ul><p>'+(!pool.length?'すべて解放済みです。':'大当たり10%／当たり30%／通常報酬60%。重複あり・課金なし。')+'</p></div></div></section>';
 }
 if(typeof window!=='undefined')window.addEventListener('bodojan-achievements-change',()=>{updateTicket();const b=document.querySelector('[data-achievement-draw]');if(b&&!drawing)b.disabled=!core()?.gachaInfo?.().canDraw});
 function updateTicket(){const g=core()?.gachaInfo?.(),el=typeof document!=='undefined'&&document.querySelector('[data-gacha-ticket]');if(el&&g)el.textContent='🎟 '+g.tickets+' 枚'}
 async function draw(button){if(drawing||!core()?.gachaInfo?.().canDraw)return;drawing=true;button.disabled=true;gachaMessage='';let result=null;try{result=await core().drawGacha();gachaMessage=result?.duplicate?result.label+' は獲得済み！ 交換メダル +10':result?(result.rarity==='jackpot'?'🌟 大当たり！ ':result.rarity==='hit'?'★ 当たり！ ':'🎉 ')+result.label+' を解放！':'解放できませんでした。チケット残数を確認してね。'}catch{gachaMessage='保存に失敗しました。チケット残数を確認してね。'}finally{drawing=false;const target=typeof document!=='undefined'&&document.querySelector('.achievement-gacha');if(target){target.outerHTML=gachaMarkup();updateTicket();const n=document.querySelector('.achievement-gacha-note');if(result)n?.classList.add('gacha-result-reveal');document.querySelector('[data-achievement-draw]:not(:disabled)')?.focus({preventScroll:true})}}}
 function title(){const a=list();return '実績・ガチャ'}
 function markup(backAction,mode='gacha'){
   if(typeof document!=='undefined'){const notice=document.getElementById('achievement-notice');if(notice)notice.hidden=true;}
   const a=list(),done=a.filter(x=>x.unlocked).length;
   const g=core()?.gachaInfo?.();
   return '<div class="achievement-sheet achievement-full achievement-single"><div class="achievement-head"><button type="button" class="gold" onclick="'+esc(backAction)+'">‹ 戻る</button><div><h2 id="dialog-title">'+(mode==='list'?'実績':'ガチャ')+'</h2><small>'+done+' / '+a.length+' 達成　シリーズ共通</small></div><div class="achievement-ticket"><small>無料チケット</small><b data-gacha-ticket>🎟 '+(g?.tickets??0)+' 枚</b></div></div><div class="achievement-scroll" role="region" aria-label="ガチャ・実績" tabindex="0"><div class="achievement-pane achievement-pane-gacha" data-achievement-pane="gacha" '+(mode==='list'?'hidden':'')+'>'+(mode==='list'?'':gachaMarkup())+'</div><div class="achievement-pane achievement-pane-list" data-achievement-pane="list" '+(mode==='list'?'':'hidden')+'><p class="achievement-lead">実績・称号を獲得して報酬を解放。記録はこのブラウザに保存されます。</p>'+(a.length?a.map(x=>{const target=Math.max(1,Number(x.target)||1),progress=Math.max(0,Math.min(target,Number(x.progress)||0)),pct=(x.unlocked?100:progress/target*100);return '<article class="achievement-card '+(x.unlocked?'is-unlocked':'is-locked')+'"><div class="achievement-card-head"><h3>'+esc(x.title)+'</h3><span class="achievement-state">'+(x.unlocked?'✓ 達成済':'未達成')+'</span></div><p>'+esc(x.description)+'</p><div class="achievement-progress" role="progressbar" aria-label="'+esc(x.title)+'" aria-valuemin="0" aria-valuemax="'+target+'" aria-valuenow="'+progress+'"><span style="width:'+pct+'%"></span></div><div class="achievement-reward"><b>報酬：'+esc(x.reward?.label||'称号：'+x.title)+'</b><small>'+progress+' / '+target+'</small></div></article>'}).join(''):'<p class="achievement-empty">実績の読み込みができませんでした。ページを更新してね。</p>')+'</div></div></div>';
 }
 let noticeTimer=null;
 function notify(key){
   let el=document.getElementById('achievement-notice');if(!el){el=document.createElement('div');el.id='achievement-notice';el.setAttribute('role','status');document.body.appendChild(el)}
   el.textContent='🔒 '+condition(key);el.hidden=false;clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>{el.hidden=true},4200);
 }
 if(typeof document!=='undefined')document.addEventListener('click',e=>{
   const exchange=e.target?.closest?.('[data-gacha-exchange]');if(exchange){e.preventDefault();e.stopImmediatePropagation();const key=exchange.closest('.achievement-gacha').querySelector('[data-exchange-choice]')?.value;exchange.disabled=true;core().exchange(key).then(ok=>{gachaMessage=ok?'交換完了！':'交換できませんでした。';const target=document.querySelector('.achievement-gacha');if(target)target.outerHTML=gachaMarkup()});return;}const rate=e.target?.closest?.('[data-gacha-rates]');if(rate){const modal=rate.closest('.achievement-gacha').querySelector('.achievement-rate-modal');modal.hidden=false;modal.querySelector('[data-gacha-rates-close]')?.focus();return;}const close=e.target?.closest?.('[data-gacha-rates-close]');if(close){close.closest('.achievement-rate-modal').hidden=true;document.querySelector('[data-gacha-rates]')?.focus();return;}const tab=e.target?.closest?.('[data-achievement-tab]');if(tab){const sheet=tab.closest('.achievement-sheet'),mode=tab.dataset.achievementTab;sheet.querySelectorAll('[data-achievement-tab]').forEach(x=>x.setAttribute('aria-selected',String(x===tab)));sheet.querySelectorAll('[data-achievement-pane]').forEach(x=>x.hidden=x.dataset.achievementPane!==mode);sheet.querySelector('.achievement-scroll').scrollTop=0;sheet.dataset.achievementMode=mode;const rates=sheet.querySelector('.achievement-rate-modal');if(rates)rates.hidden=true;return;}const drawButton=e.target?.closest?.('[data-achievement-draw]');if(drawButton){e.preventDefault();e.stopImmediatePropagation();draw(drawButton);return;}const button=e.target?.closest?.('[data-achievement-lock]');if(!button)return;const key=button.dataset.achievementLock;if(can(key))return;e.preventDefault();e.stopImmediatePropagation();notify(key);
 },true);
 if(typeof document!=='undefined')document.addEventListener('keydown',e=>{if(e.key!=='Escape')return;const panel=document.querySelector('.achievement-rate-modal:not([hidden])');if(panel){e.preventDefault();e.stopImmediatePropagation();panel.hidden=true;document.querySelector('[data-gacha-rates]')?.focus()}},true);
 window.BodojanAchievementUI={can,charKey,cvKey,themeKey,condition,lockedText,lockAttr,lockMark,option,title,markup,notify,migrateLegacy};
 migrateLegacy();
})();