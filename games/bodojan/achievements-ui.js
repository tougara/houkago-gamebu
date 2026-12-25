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
 const option=(value,label,key,current,allowCurrent=false)=>'<option value="'+esc(value)+'" '+(String(value)===String(current)?'selected ':'')+(!can(key)&&!(allowCurrent&&String(value)===String(current))?'disabled ':'')+'>'+esc(label+(can(key)?'': ' 🔒 解放待ち'))+'</option>';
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
    const theme=get('bodojan.theme');if(theme&&typeof theme==='object')for(const k of ['tileColor','tilePattern','boardColor','boardPattern'])if(typeof theme[k]==='string')keys.add(themeKey(k,theme[k]));
    const known=new Set([...api.list().map(a=>a.reward?.key).filter(Boolean),...(api.gachaInfo?.().pool||[]).map(x=>x.key)]);
    const old=get(api.KEY||'bodojan.achievements.v1');for(const k of [...(old?.legacy||[]),...(old?.gacha||[])])known.add(k);
    const selected=[...keys].filter(k=>known.has(k));
    if(!selected.length){localStorage.setItem(marker,'1');return;}
    Promise.resolve(api.grantLegacy(selected)).then(ok=>{try{const stored=get(api.KEY||'bodojan.achievements.v1');if(ok||selected.every(k=>stored?.legacy?.includes(k)||stored?.gacha?.includes(k)||api.list().some(a=>a.reward?.key===k&&a.unlocked)))localStorage.setItem(marker,'1')}catch{}}).catch(()=>{});
   }catch{}
 }
 let drawing=false,gachaMessage='';
 function gachaMarkup(){const g=core()?.gachaInfo?.();if(!g)return '';const pool=Array.isArray(g.pool)?g.pool:[];return '<section class="achievement-gacha"><div class="achievement-banner"><div class="achievement-banner-title"><small>プレミアム PICK UP</small><b>大当たり</b><span>キャラクター ＋ 牌</span></div><div class="achievement-banner-prizes" aria-hidden="true"><i class="gacha-tile gacha-prize-a"></i><i class="gacha-tile gacha-prize-b"></i><i class="gacha-board gacha-prize-c"></i><i class="gacha-board gacha-prize-d"></i><i class="gacha-tile gacha-prize-e"></i><i class="gacha-tile gacha-prize-f"></i></div><div class="achievement-pickup"><div class="pickup-card pickup-kiho"><span>★ 大当たり</span><img src="'+esc(art(15))+'" alt="きほ"><b>きほ</b></div><div class="pickup-card pickup-ichika"><span>★ 大当たり</span><img src="'+esc(art(16))+'" alt="いちか"><b>いちか</b></div></div><small class="achievement-banner-note">Plus限定キャラ＆牌。どのシリーズからでも抽選できます。</small></div><div class="achievement-card-head"><h3>無料ガチャ</h3><b>🎟 '+Math.max(0,Number(g.tickets)||0)+' 枚</b></div><p>対局完走で1枚。3枚で未所持の報酬を1つ解放。大当たりはきほ・いちか（キャラ＋牌）。重複・課金なし。</p><div class="achievement-gacha-action"><button type="button" class="gold" data-achievement-draw '+(!g.canDraw||drawing?'disabled':'')+'>'+ (drawing?'解放中…':'3枚で1回引く')+'</button><small>残り '+g.remaining+' / '+g.total+' 種</small></div><p class="achievement-gacha-note" role="status">'+esc(gachaMessage||(g.remaining===0?'すべて解放済み':g.tickets<g.cost?'チケットが不足しています':!g.canDraw?'現在は引けません（保存状態を確認）':'引けるデザインは下記の通り'))+'</p>'+(pool.length?'<details><summary>候補と現在の確率（'+pool.length+'種）</summary><ul>'+pool.map(x=>'<li class="'+(x.rarity==='jackpot'?'achievement-jackpot':'')+'">'+(x.rarity==='jackpot'?'🌟 大当たり　':'')+esc(x.label)+' <small>'+((Number(x.probability)||0)*100).toFixed(2)+'%</small></li>').join('')+'</ul><p>表示は四捨五入。未所持報酬から抽選するため、解放に応じて確率が変わります。</p></details>':'')+'</section>'}
 async function draw(button){if(drawing||!core()?.gachaInfo?.().canDraw)return;drawing=true;button.disabled=true;gachaMessage='';let result=null;try{result=await core().drawGacha();gachaMessage=result?(result.rarity==='jackpot'?'🌟 大当たり！ ':'🎉 ')+result.label+' を解放！':'解放できませんでした。チケット残数を確認してね。'}catch{gachaMessage='保存に失敗しました。チケット残数を確認してね。'}finally{drawing=false;const target=document.querySelector('.achievement-gacha');if(target){const open=target.querySelector('details')?.open;target.outerHTML=gachaMarkup();if(open){const d=document.querySelector('.achievement-gacha details');if(d)d.open=true}document.querySelector('[data-achievement-draw]:not(:disabled)')?.focus({preventScroll:true})}}}
 function title(){const a=list();return '実績・ガチャ'}
 function markup(backAction){
   if(typeof document!=='undefined'){const notice=document.getElementById('achievement-notice');if(notice)notice.hidden=true;}
   const a=list(),done=a.filter(x=>x.unlocked).length;
   return '<div class="achievement-sheet"><div class="achievement-head"><div><h2 id="dialog-title">実績・ガチャ</h2><small>'+done+' / '+a.length+' 達成　シリーズ共通</small></div><button type="button" class="gold" onclick="'+esc(backAction)+'">戻る</button></div><div class="achievement-tabs" role="tablist" aria-label="ガチャ・実績"><button type="button" role="tab" aria-selected="true" data-achievement-tab="gacha">🎁 ガチャ</button><button type="button" role="tab" aria-selected="false" data-achievement-tab="list">🏅 実績 '+done+'/'+a.length+'</button></div><div class="achievement-scroll" role="region" aria-label="ガチャ・実績" tabindex="0"><div class="achievement-pane achievement-pane-gacha" data-achievement-pane="gacha">'+gachaMarkup()+'</div><div class="achievement-pane achievement-pane-list" data-achievement-pane="list" hidden><p class="achievement-lead">実績・称号を獲得して報酬を解放。記録はこのブラウザに保存されます。</p>'+(a.length?a.map(x=>{const target=Math.max(1,Number(x.target)||1),progress=Math.max(0,Math.min(target,Number(x.progress)||0)),pct=(x.unlocked?100:progress/target*100);return '<article class="achievement-card '+(x.unlocked?'is-unlocked':'is-locked')+'"><div class="achievement-card-head"><h3>'+esc(x.title)+'</h3><span class="achievement-state">'+(x.unlocked?'✓ 達成済':'未達成')+'</span></div><p>'+esc(x.description)+'</p><div class="achievement-progress" role="progressbar" aria-label="'+esc(x.title)+'" aria-valuemin="0" aria-valuemax="'+target+'" aria-valuenow="'+progress+'"><span style="width:'+pct+'%"></span></div><div class="achievement-reward"><b>報酬：'+esc(x.reward?.label||'称号：'+x.title)+'</b><small>'+progress+' / '+target+'</small></div></article>'}).join(''):'<p class="achievement-empty">実績の読み込みができませんでした。ページを更新してね。</p>')+'</div></div></div>';
 }
 let noticeTimer=null;
 function notify(key){
   let el=document.getElementById('achievement-notice');if(!el){el=document.createElement('div');el.id='achievement-notice';el.setAttribute('role','status');document.body.appendChild(el)}
   el.textContent='🔒 '+condition(key);el.hidden=false;clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>{el.hidden=true},4200);
 }
 if(typeof document!=='undefined')document.addEventListener('click',e=>{
   const tab=e.target?.closest?.('[data-achievement-tab]');if(tab){const sheet=tab.closest('.achievement-sheet'),mode=tab.dataset.achievementTab;sheet.querySelectorAll('[data-achievement-tab]').forEach(x=>x.setAttribute('aria-selected',String(x===tab)));sheet.querySelectorAll('[data-achievement-pane]').forEach(x=>x.hidden=x.dataset.achievementPane!==mode);sheet.querySelector('.achievement-scroll').scrollTop=0;return;}const drawButton=e.target?.closest?.('[data-achievement-draw]');if(drawButton){e.preventDefault();e.stopImmediatePropagation();draw(drawButton);return;}const button=e.target?.closest?.('[data-achievement-lock]');if(!button)return;const key=button.dataset.achievementLock;if(can(key))return;e.preventDefault();e.stopImmediatePropagation();notify(key);
 },true);
 window.BodojanAchievementUI={can,charKey,cvKey,themeKey,condition,lockedText,lockAttr,lockMark,option,title,markup,notify,migrateLegacy};
 migrateLegacy();
})();