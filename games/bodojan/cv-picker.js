// The original select remains the source of truth for existing save/audio/network handlers.
(function(){
'use strict';
if(!window.HTMLDialogElement?.prototype.showModal)return;
const base=new URL('.',document.currentScript.src);
const portraits={ichika:'16',kiho:'15',yudai:'00',momo:'02',juri:'03'};
const selector='select[data-cv-select],select[data-plus-cv]';
const attached=new WeakMap();
let dialog,active=null;
function portrait(id){
 const img=document.createElement('img');
 img.className='bodo-cv-face';img.alt='';img.decoding='async';
 if(portraits[id])img.src=new URL('plus/art/'+portraits[id]+'.webp',base).href;
 return img;
}
function content(button,id,name,selected=false){
 button.replaceChildren(portrait(id));
 const text=document.createElement('span');text.className='bodo-cv-name';text.textContent=name;button.append(text);
 if(selected){const check=document.createElement('span');check.className='bodo-cv-check';check.textContent='選択中';button.append(check)}
}
function sync(select){
 const record=attached.get(select);if(!record)return;
 const option=select.selectedOptions[0];if(!option)return;
 if(record.value!==option.value||record.label!==option.textContent){
  content(record.button,option.value,option.textContent);record.value=option.value;record.label=option.textContent;
  record.button.setAttribute('aria-label','ボイスを変更：'+option.textContent);
 }
 record.button.disabled=select.disabled;
}
function attach(select){
 if(attached.has(select)){sync(select);return}
 const button=document.createElement('button');button.type='button';button.className='bodo-cv-open';
 button.setAttribute('aria-haspopup','dialog');button.setAttribute('aria-expanded','false');
 button.addEventListener('click',()=>open(select));
 select.classList.add('bodo-cv-native');select.after(button);attached.set(select,{button});
 select.addEventListener('change',()=>sync(select));sync(select);
}
function ensureDialog(){
 if(dialog)return;
 dialog=document.createElement('dialog');dialog.className='bodo-cv-dialog';dialog.setAttribute('aria-labelledby','bodo-cv-title');
 dialog.innerHTML='<div class="bodo-cv-head"><h2 id="bodo-cv-title">ボイスを選択</h2><button type="button" data-cv-close>戻る</button></div><div class="bodo-cv-options" aria-label="ボイス一覧"></div><div class="bodo-cv-foot"><small>キャラをタップすると選択・試聴できます。</small><button type="button" data-cv-audition>♪ 試聴</button></div>';
 dialog.querySelector('[data-cv-close]').onclick=()=>dialog.close();
 dialog.addEventListener('click',e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close()}});
 dialog.addEventListener('close',()=>{if(!dialog.open){const button=active?.button;active=null;button?.setAttribute('aria-expanded','false');if(button?.isConnected)button.focus({preventScroll:true})}});
 dialog.querySelector('[data-cv-audition]').onclick=()=>{active?.select.parentElement.querySelector('[data-cv-preview]')?.click();refresh()};
 document.body.append(dialog);
}
function open(select){
 if(select.disabled)return;ensureDialog();
 const button=attached.get(select).button;active={select,button};button.setAttribute('aria-expanded','true');
 const grid=dialog.querySelector('.bodo-cv-options');grid.replaceChildren();
 for(const option of select.options){
  const card=document.createElement('button');card.type='button';card.className='bodo-cv-option';card.disabled=option.disabled;
  card.dataset.cvChoice=option.value;card.setAttribute('aria-pressed',String(option.selected));content(card,option.value,option.textContent,option.selected);
  card.onclick=()=>{
   const source=active?.select;if(!source?.isConnected)return;
   const changed=source.value!==option.value;
   dialog.close();
   if(changed){source.value=option.value;source.dispatchEvent(new Event('change',{bubbles:true}));sync(source)}
   else source.parentElement.querySelector('[data-cv-preview]')?.click();
  };
  grid.append(card);
 }
 refresh();dialog.showModal();
 grid.querySelector('[aria-pressed="true"]')?.focus({preventScroll:true});
}
function refresh(){
 document.querySelectorAll(selector).forEach(attach);
 if(active){
  if(!active.select.isConnected){
   const replacement=document.getElementById(active.select.id);
   if(!replacement?.matches(selector)||replacement.disabled){dialog.close();return}
   active={select:replacement,button:attached.get(replacement).button};active.button.setAttribute('aria-expanded','true');
  }
  if(active.button.disabled||!active.button.getClientRects().length){dialog.close();return}
  const preview=active.select.parentElement.querySelector('[data-cv-preview]');
  const b=dialog.querySelector('[data-cv-audition]');
  b.disabled=!preview||preview.disabled;
  b.title=preview?.title||'試聴';
 }
}
window.BodojanCVPicker={refresh};
function init(){
 refresh();
 new MutationObserver(records=>{
  if(active&&!active.select.isConnected||records.some(r=>Array.from(r.addedNodes).some(n=>n.nodeType===1&&(n.matches(selector)||n.querySelector(selector)))))refresh();
 }).observe(document.body,{childList:true,subtree:true});
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
