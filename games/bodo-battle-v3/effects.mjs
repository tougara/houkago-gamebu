/* Original presentation-only vector effects and short synthesized SE. */
const ring=(x,y,r,cl='pulse')=>`<circle class="${cl}" cx="${x}" cy="${y}" r="${r}" fill="none"/>`;
const path=(d,cl='trace')=>`<path class="${cl}" d="${d}" fill="none"/>`;
const polygon=(points,cl='shard')=>`<polygon class="${cl}" points="${points}"/>`;
const shield=(x=0,cls='rise')=>`<path class="${cls}" transform="translate(${x} 0)" d="M-42 -36 L42 -36 L42 8 Q32 42 0 54 Q-32 42 -42 8Z" fill="none"/>`;
const ray=(n=12,r=200)=>Array.from({length:n},(_,i)=>{const t=i*Math.PI*2/n;return path(`M${Math.cos(t)*25} ${Math.sin(t)*25} L${Math.cos(t)*r} ${Math.sin(t)*r}`,'burst')}).join('');
const sparks=(n=9)=>Array.from({length:n},(_,i)=>`<circle class="spark" style="--d:${i*45}ms" cx="${Math.cos(i*2.4)*190}" cy="${Math.sin(i*2.4)*65}" r="${2+i%3}"/>`).join('');
const flame=(x=0)=>`<path class="flame" transform="translate(${x} 0)" d="M0 66 Q-74 25 -38 -42 Q-20 -12 0 -62 Q14 -20 32 -36 Q66 18 0 66Z"/>`;
const wing=(x=1)=>`<path class="wing" transform="scale(${x} 1)" d="M0 40 Q-50 10 -160 -65 Q-145 -5 -100 5 L-137 2 Q-90 46 -26 54Z"/>`;
const slash=(y=0)=>path(`M-430 ${y+50} Q-70 ${y-75} 430 ${y-25}`,'slash');
const star=polygon('0,-68 11,-12 68,0 11,12 0,68 -11,12 -68,0 -11,-12','star');
const cross=path('M-45 -45 L45 45 M45 -45 L-45 45','cross');
const map={
 0:['goldburst','#ffd477','#e34338',ray(18,450)+ring(0,0,90)+sparks(13),[190,420,96]],
 1:['target','#7ae5ff','#287da8',ring(0,0,72,'target')+ring(0,0,38,'target')+path('M-120 0 H-80 M80 0 H120 M0 -85 V-55 M0 55 V85','target')+slash(),[600,330,130]],
 2:['pinklink','#ffb3db','#d83c92',ring(-115,0,38)+ring(115,0,38)+path('M-115 0 Q0 -80 115 0 Q0 80 -115 0','beam')+sparks(),[440,760,980]],
 3:['illusion','#dfb6ff','#7445c0',[-145,0,145].map(x=>polygon(`${x},-64 ${x+40},0 ${x},64 ${x-40},0`,'illusion')).join('')+ring(0,0,75,'spin'),[270,400,290]],
 4:['awaken','#ffec9c','#9e6b23',ring(0,0,15,'dark')+ring(0,0,80,'pulse')+star+ray(8,260),[75,140,680]],
 5:['precision','#e6ffbc','#327f54',path('M-420 0 H420','focus')+path('M-14 -50 V50','focus')+slash(),[720,95,240]],
 6:['thunder','#a3d6ff','#305de0',path('M-340 -90 L-100 -30 -144 8 80 -7 15 60 350 95','lightning')+path('M-240 88 L-50 5 -85 -20 170 -60','lightning')+sparks(),[120,180,90]],
 7:['revenge','#ff655f','#9b203b',ring(0,0,20,'dark')+path('M-360 70 L-230 22 -130 40 -55 -15 20 12 110 -46 220 -23 360 -78','lightning')+ray(12,310),[90,120,350]],
 8:['shieldlink','#a9f9d9','#166b6a',shield(-112)+shield(0,'rise delay1')+shield(112,'rise delay2')+path('M-160 0 H160','beam'),[180,260,350]],
 9:['shieldbreak','#ffe0a1','#b85132',shield(0,'breakshield')+path('M0 -38 L-17 -4 17 -1 -5 45','lightning')+Array.from({length:8},(_,i)=>`<polygon class="breaking" style="--dx:${Math.cos(i*.785)*145}px;--dy:${Math.sin(i*.785)*75}px" points="-10,-10 12,-4 0,14"/>`).join(''),[275,100,66]],
 10:['giant','#ffd99d','#9d5529',`<g class="giant"><circle cy="-35" r="35"/><path d="M-70 78 V20 Q-70 -15 0 -15 Q70 -15 70 20 V78Z"/></g>`+slash()+ring(0,0,100),[62,260,83]],
 11:['reflect','#ffe6bc','#b65a3f',path('M-390 0 H-40 L-75 -25 M-40 0 L-75 25','incoming')+shield(0,'target')+path('M40 0 H390 L355 -25 M390 0 L355 25','outgoing'),[300,160,640]],
 12:['double','#ffc5ed','#9f365d',slash(-32)+path('M430 50 Q75 75 -430 -10','slash delay1')+sparks(),[220,420,220]],
 13:['baton','#d0c4ff','#7260cf',ring(-190,0,30,'pulse')+path('M-230 35 Q-100 -60 0 0 T230 -30','beam')+`<circle class="baton" cx="0" cy="0" r="12"/>`+ring(190,0,28,'pulse delay2'),[340,510,700]],
 15:['pierce','#a2f1ff','#2387c5',`<g class="wallbars">${[-45,-15,15,45].map(y=>`<rect x="30" y="${y}" width="20" height="24"/>`).join('')}</g>`+path('M-420 0 H420','pierce')+ring(40,0,70),[550,820,160]],
 16:['starlight','#fff2e0','#e05a9b',star+ring(0,0,60,'spin')+sparks(14),[650,850,1100]],
 17:['phoenix','#ffcc75','#b34b23',wing()+wing(-1)+flame()+sparks(),[160,300,510]],
 18:['barrier','#edf6ff','#6f819f',polygon('-75,-45 0,-85 75,-45 75,45 0,85 -75,45','hex')+polygon('-52,-30 0,-57 52,-30 52,30 0,57 -52,30','hex delay1')+ring(0,0,106,'spin'),[360,180,320]]
};
const supports={
 boost:['boostfire','#ffbb75','#b84a2d',flame(-100)+flame()+flame(100)+ray(9,280),[130,260,520]],
 rally:['rallyrise','#ffdf89','#933e4c',ring(0,0,20,'dark')+path('M-280 55 L-120 25 -30 45 100 -35 250 -55 M200 -75 L250 -55 224 -9','outgoing')+star,[90,240,530]],
 seal:['seallock','#e0baff','#754399',`<path class="rise" d="M-42 -5 V-27 A42 42 0 0 1 42 -27 V-5"/><rect class="rise" x="-62" y="-6" width="124" height="68" rx="10"/>`+cross,[410,180,80]],
 wall:['wallguard','#93eaff','#225d8a',shield(-65)+shield(65,'rise delay1')+ring(0,0,100)+path('M-300 60 H300','focus'),[170,220,280]],
 swap:['swapturn','#bcffdd','#147c81',path('M-125 8 A75 65 0 1 1 -14 -52 L-35 -65 M125 -8 A75 65 0 1 1 14 52 L35 65','spin')+`<text class="swap-left" x="-85" y="10">基</text><text class="swap-right" x="85" y="10">技</text>`,[500,310,780]],
 counter:['counterbreak','#ffe9bc','#844aa8',path('M-420 0 H-50','incoming')+cross+path('M50 0 H420','outgoing')+sparks(),[250,95,680]],
 mutual:['mutual','#e1d9ef','#666b87',path('M-420 0 H-30 M420 0 H30','incoming')+ring(0,0,50)+cross,[210,210,80]],
 cancelled:['cancelled','#ccb9d9','#655a78',cross+path('M-300 0 H300','focus'),[250,90,55]],
 fail:['fail','#bdc5d1','#566176',ring(0,0,45,'dim')+path('M-26 26 L26 -26','dim'),[170,115]]
};
export const characterFx=id=>map[id]||map[5];
export const supportFx=(id,state='active')=>state==='mutual'?supports.mutual:state==='cancelled'?supports.cancelled:state==='fail'?supports.fail:supports[id]||supports.fail;
export function vectorMarkup(fx){return `<svg class="signature-vector" data-signature="${fx[0]}" viewBox="-450 -100 900 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true" style="--fx-rim:${fx[1]};--fx-deep:${fx[2]}">${fx[3]}</svg>`}
let ac=null;
export function unlockFxAudio(){try{const C=globalThis.AudioContext||globalThis.webkitAudioContext;if(!C)return;ac??=new C();if(ac.state==='suspended')ac.resume().catch(()=>{});}catch{}}
export function playFx(fx){if(!ac||ac.state!=='running')return;try{if(localStorage.getItem('bodo-battle-support-trial.fx-muted')==='1')return;const start=ac.currentTime;fx[4].forEach((f,i)=>{const o=ac.createOscillator(),g=ac.createGain(),t=start+i*.085;const duration=.16+i*.015;o.type=i===1?'triangle':'sine';o.frequency.setValueAtTime(f,t);o.frequency.exponentialRampToValueAtTime(Math.max(45,f*.55),t+duration);g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(.045,t+.018);g.gain.exponentialRampToValueAtTime(.0001,t+duration);o.connect(g);g.connect(ac.destination);o.start(t);o.stop(t+duration+.02)});}catch{}}
