/* Local display preference only: no tile IDs, game state or transport changes. */
(function(){
'use strict';
const key='bodojan.mahjongDisplay',root=document.documentElement;
const suits=['m','p','s'],suitNames=['萬','筒','索'],honors=['east','south','west','north','white','green','red'],honorNames=['東','南','西','北','白','發','中'];
const read=()=>{try{return localStorage.getItem(key)==='traditional'?'traditional':'character'}catch{return 'character'}};
const mode=()=>root.dataset.mahjongDisplay==='traditional'?'traditional':'character';
function face(suit,rank,honor,red){return honor?honors[suit-3]:(suits[suit]+rank+(red?'r':''))}
function label(suit,rank,honor,red){return (honor?honorNames[suit-3]:rank+suitNames[suit])+(red?'（赤ドラ）':'')}
function syncButtons(){document.querySelectorAll('[data-mahjong-toggle]').forEach(b=>{
 const on=mode()==='traditional';b.setAttribute('aria-pressed',String(on));
 b.setAttribute('title',on?'現在：麻雀牌。タップでキャラ牌へ':'現在：キャラ牌。タップで麻雀牌へ');
 b.setAttribute('aria-label',b.title);
 // Keep the header button width stable, change only the setting's mode label.
 if(b.hasAttribute('data-mahjong-mode-label'))b.textContent=on?'麻雀牌':'キャラ牌';
})}
function set(next,save=true){root.dataset.mahjongDisplay=next==='traditional'?'traditional':'character';if(save)try{localStorage.setItem(key,mode())}catch{}syncButtons()}
function toggle(){set(mode()==='traditional'?'character':'traditional')}
function button(){const on=mode()==='traditional',hint=on?'現在：麻雀牌。タップでキャラ牌へ':'現在：キャラ牌。タップで麻雀牌へ';return '<button type="button" data-mahjong-toggle aria-pressed="'+on+'" aria-label="'+hint+'" title="'+hint+'">牌切替</button>'}
function setting(){return '<div class="mj-mode-setting"><span><b>牌の表面表示</b><small>対局中も変更できます（自分の画面だけ）</small></span><button type="button" data-mahjong-toggle data-mahjong-mode-label aria-pressed="'+(mode()==='traditional')+'">'+(mode()==='traditional'?'麻雀牌':'キャラ牌')+'</button></div>'}
function labels(character,traditional){return '<span class="mj-character-label">'+character+'</span><span class="mj-traditional-label">'+traditional+'</span>'}
set(read(),false);
document.addEventListener('DOMContentLoaded',syncButtons,{once:true});
document.addEventListener('click',e=>{const b=e.target.closest?.('[data-mahjong-toggle]');if(!b)return;e.preventDefault();e.stopPropagation();toggle()},true);
window.addEventListener('storage',e=>{if(e.key===key)set(read(),false)});
window.MahjongDisplay={face,label,button,setting,labels,toggle,mode,set};
})();
