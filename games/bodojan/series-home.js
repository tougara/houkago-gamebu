/* Shared series lobby; gameplay and settings remain in their own documents. */
(function(g){
'use strict';
const escape=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const games=[['classic','ボド雀','王道の9枚・色とキャラの役','9枚','◇'],['blacklist','ブラックリスト雀','ブラックリスト版の対局','9枚','◆'],['plus','ボド雀＋','8枚・数字とポンで麻雀入門','8枚','✦']];
function markup({art,name,profile='プレイヤー',ticket=0,edition}){
 const e=escape;
 return '<section class="series-hub" aria-label="ボド雀シリーズホーム"><header class="hub-header"><div class="hub-brand"><span>放課後ゲーム部</span><b>ボド雀 <i>SERIES</i></b></div><button class="hub-profile" data-hub-action="profile"><img src="'+e(art)+'" alt=""><span><small>プレイヤー</small><b>'+e(profile)+'</b></span><span class="hub-arrow">›</span></button><button class="hub-ticket" data-hub-action="gacha" aria-label="ガチャ券 '+ticket+'枚"><span>🎟</span><b data-hub-ticket>'+ticket+'</b><small>枚</small></button><button class="hub-settings" data-hub-action="settings" aria-label="音量設定">⚙</button></header><div class="hub-body"><div class="hub-character"><div class="hub-halo" aria-hidden="true"></div><img class="hub-portrait" src="'+e(art)+'" alt="'+e(name)+'"><div class="hub-char-name"><small>YOUR PARTNER</small><strong>'+e(name)+'</strong></div><div class="hub-dialogue"><span>今日も、いっしょに遊ぼう！</span></div></div><div class="hub-modes"><div class="hub-modes-head"><span>PLAY MENU</span><h2>遊ぶゲームを選択</h2></div>'+games.map(([id,title,desc,size,icon])=>'<button type="button" class="hub-game hub-game-'+id+'" data-series-choice="'+id+'"><span class="hub-game-icon" aria-hidden="true">'+icon+'</span><span class="hub-game-text"><strong>'+title+'</strong><small>'+desc+'</small></span><span class="hub-game-size">'+size+'<b>›</b></span></button>').join('')+'</div></div><nav class="hub-nav" aria-label="ホームメニュー"><button data-hub-action="gacha"><span>🎁</span><b>ガチャ</b></button><button data-hub-action="achievements"><span>🏅</span><b>実績</b></button><button data-hub-action="rules"><span>▤</span><b>ルール・役</b></button><button data-hub-action="themes"><span>▧</span><b>牌・卓</b></button></nav></section>';
}
function bind(node,{choose,action}){
 node.addEventListener('click',e=>{const c=e.target.closest('[data-series-choice]'),a=e.target.closest('[data-hub-action]');if(c)choose(c.dataset.seriesChoice);else if(a)action(a.dataset.hubAction)});
}
function refreshTickets(){const n=g.BodojanAchievements?.gachaInfo()?.tickets??0;document.querySelectorAll('[data-hub-ticket]').forEach(x=>x.textContent=n)}
g.addEventListener('bodojan-achievements-change',refreshTickets);g.addEventListener('storage',refreshTickets);
g.BodojanSeriesHome={markup,bind,refreshTickets};
})(window);
