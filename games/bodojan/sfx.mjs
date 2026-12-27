// Original procedural sound effects, no recordings or external dependencies.
// A deterministic, offline renderer makes the preview and eventual game use identical sounds.
export const SE_GROUPS = [
 {name:'操作音',items:[
  ['button','ボタン操作','短く控えめなクリック',.18],
  ['select','牌を選択','軽い指先のタップ',.19],
  ['draw','ツモ牌を引く','卓に触れるコトッという音',.28],
  ['discard','打牌','硬い牌が卓に当たるパチン',.32],
  ['deal','配牌','9回、順番に牌を置く',1.30],
  ['sort','理牌','短い横滑りと牌同士の接触',.58],
  ['stick','リーチ棒','細い棒が卓に当たる音',.38],
  ['reveal','手牌を倒す','牌が順番に倒れるジャラッ',.65],
 ]},
 {name:'対局・和了演出',items:[
  ['start','勝負開始','短い低音と上昇する決め音',.85],
  ['reach','リーチ宣言','鋭い金属音と上昇する音',.85],
  ['ron','ロン','強い一撃と低音の余韻',.98],
  ['tsumo','ツモ和了','明るく力強い上昇音',1.1],
  ['role','役名登場','小気味よい決め音',.82],
  ['role-high','高得点役','重厚な決め音と響き',1.45],
  ['draw-round','流局','静かに落ち着く音',.75],
 ]},
 {name:'時間・リザルト',items:[
  ['clock','残り5秒','短く聞き取りやすい警告音',.22],
  ['clock-end','時間切れ','警告音より低い区切り音',.37],
  ['score','得点移動','点数が動く軽い連続音',.8],
  ['rank','順位発表','1人ずつ結果が出る音',.5],
  ['victory','優勝','短いオリジナルファンファーレ',2.1],
 ]},
];
export const SE_ITEMS=SE_GROUPS.flatMap(g=>g.items);
export const SE_SEQUENCE=[
 ['start',0],['deal',1.1],['sort',2.5],['draw',3.3],['select',3.65],['discard',3.95],
 ['reach',4.5],['stick',5.35],['clock',6.1],['clock',6.7],['ron',7.3],['reveal',8.45],
 ['role-high',9.25],['score',10.9],['rank',11.85],['victory',12.55],
];
const TAU=Math.PI*2;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const env=(t,a,d)=>Math.min(1,t/a)*Math.exp(-t/d);
export function renderSE(id,variant='standard',rate=44100){
 const item=SE_ITEMS.find(x=>x[0]===id);
 if(!item)throw new RangeError('Unknown sound: '+id);
 if(!['standard','soft'].includes(variant))throw new RangeError('Unknown variant: '+variant);
 if(!Number.isInteger(rate)||rate<16000||rate>96000)throw new RangeError('Invalid sample rate');
 const out=new Float32Array(Math.ceil(item[3]*rate)),soft=variant==='soft';
 let seed=2166136261;for(const c of id+(['select','draw','discard','deal','sort','reveal'].includes(id)?variant:'standard'))seed=Math.imul(seed^c.charCodeAt(0),16777619);
 function random(){seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return (seed>>>0)/2147483648-1}
 function layer(at,duration,fn){
  const start=Math.round(at*rate),n=Math.min(out.length-start,Math.ceil(duration*rate));
  for(let i=0;i<n;i++){const t=i/rate,tail=Math.min(1,(n-i)/(rate*.008));out[start+i]+=fn(t)*tail}
 }
 function tone(at,f,duration,amp,opts={}){
  const {attack=.004,decay=duration*.28,sweep=0,over=.12}=opts;
  layer(at,duration,t=>{const p=TAU*(f*t+sweep*t*t/2);return amp*env(t,attack,decay)*(Math.sin(p)+over*Math.sin(2.013*p))})
 }
 function noise(at,duration,amp,{decay=duration*.2,low=0.19,high=0.5,attack=.0015}={}){
  let a=0,b=0;
  layer(at,duration,t=>{const n=random();a+=low*(n-a);b+=high*(n-b);return amp*env(t,attack,decay)*((b-a)*2+.24*a)})
 }
 // Two material characters: crisp melamine and a softer, more felt-damped impact.
 function tile(at=0,weight=1,kind='table'){
  const hard=kind==='tile',pitch=(soft?.83:1)*(hard?1.19:1),d=soft?.66:1;
  const freq=[490,1060,1830,2760,3950].map(v=>v*pitch);
  const gains=hard?[.12,.22,.17,.12,.055]:[.23,.16,.1,.065,.023];
  const dec=[.035,.024,.015,.011,.007];
  freq.forEach((f,i)=>tone(at,f,.17,weight*gains[i],{attack:.0007,decay:dec[i]*d,over:.035,sweep:-f*.015}));
  noise(at,.075,weight*(soft?.29:.48),{decay:soft?.007:.012,low:.1,high:.7,attack:.0005});
  // Small, irregular secondary contact on the felt.
  tone(at+.013,340*pitch,.13,weight*.09,{attack:.001,decay:.02,over:.06});
 }
 function metal(at=0,weight=1){
  [790,1243,1938,2830,4200].forEach((f,i)=>tone(at,f,.30,weight*[.17,.13,.075,.045,.025][i],{attack:.001,decay:.065/(1+i*.30),over:.025}));
  noise(at,.07,.12*weight,{decay:.01,high:.75})
 }
 function hit(at,weight=1){
  tone(at,110,.55,.47*weight,{attack:.006,decay:.11,sweep:-78,over:.25});
  tone(at,235,.24,.19*weight,{attack:.002,decay:.045,sweep:-380,over:.18});
  noise(at,.48,.5*weight,{decay:.075,low:.045,high:.37});
 }
 function bell(at,f,amp=.18,duration=.38){
  tone(at,f,duration,amp,{attack:.008,decay:duration*.27,over:.17});
  tone(at,f*2.76,duration,amp*.25,{attack:.003,decay:duration*.09,over:0})
 }
 function chord(at,notes,amp=.12,len=.5){notes.forEach((f,i)=>bell(at+i*.018,f,amp,len))}
 switch(id){
 case 'button':tone(0,760,.11,.27,{attack:.001,decay:.022,sweep:-1600,over:.13});noise(0,.06,.11);break;
 case 'select':tile(0,.66,'tile');break;
 case 'draw':noise(0,.10,.14,{decay:.035,low:.08,high:.42});tile(.07,.72);break;
 case 'discard':tile(0,1.25);tone(0,230,.18,.20,{attack:.002,decay:.032});break;
 case 'deal':for(let i=0;i<9;i++)tile(i*.11,.65+(i%3)*.06,i%2?'tile':'table');break;
 case 'sort':noise(.025,.34,.19,{attack:.025,decay:.11,low:.06,high:.5});for(let i=0;i<5;i++)tile(.075+i*.045,.35+i*.035,'tile');tile(.33,.69);break;
 case 'stick':metal(0,.69);metal(.085,.32);break;
 case 'reveal':for(let i=0;i<8;i++)tile(i*.033,.61+(i%3)*.08);tile(.31,.86);break;
 case 'start':hit(0,.74);tone(.13,180,.38,.18,{attack:.03,decay:.15,sweep:750});chord(.31,[330,440,660],.16,.47);break;
 case 'reach':metal(0,.95);tone(.04,310,.42,.22,{attack:.027,decay:.15,sweep:1400,over:.27});chord(.31,[523,659,784],.14,.48);break;
 case 'ron':hit(0,1.22);noise(.03,.5,.34,{decay:.13,low:.035,high:.22});chord(.14,[196,294,392],.18,.77);break;
 case 'tsumo':hit(0,.86);[392,523,659,784].forEach((f,i)=>bell(.12+i*.09,f,.22,.60));chord(.49,[523,659,784],.14,.55);break;
 case 'role':hit(0,.51);bell(.12,440,.24,.34);chord(.27,[523,659,784],.16,.50);break;
 case 'role-high':hit(0,1.05);[262,392,523,659].forEach((f,i)=>bell(.15+i*.09,f,.18,.60));chord(.60,[262,392,523,659,784],.16,.78);break;
 case 'draw-round':bell(0,392,.19,.39);bell(.21,294,.17,.49);break;
 case 'clock':tone(0,1040,.18,.35,{attack:.004,decay:.065,over:.09});break;
 case 'clock-end':tone(0,440,.13,.33,{attack:.002,decay:.036});tone(.14,330,.20,.36,{attack:.003,decay:.062});break;
 case 'score':for(let i=0;i<7;i++)tone(i*.076,440+i*63,.15,.19,{attack:.002,decay:.035,over:.14});bell(.56,932,.18,.21);break;
 case 'rank':bell(0,523,.23,.24);bell(.12,659,.20,.34);break;
 case 'victory':
  [392,494,587,784,659,784].forEach((f,i)=>bell(i*.18,f,.21,.5));
  hit(1.08,.43);chord(1.13,[392,523,659,784,1047],.15,.90);break;
 }
 // Consistent headroom, de-click at the buffer edges, no hard clipping.
 let peak=0;for(const x of out)peak=Math.max(peak,Math.abs(x));
 const target=({button:.38,select:.48,draw:.52,discard:.68,deal:.51,sort:.48,stick:.54,reveal:.59,clock:.46,'clock-end':.52,score:.48,rank:.50,ron:.82,tsumo:.79,victory:.79,'role-high':.77})[id]??.65;
 for(let i=0;i<out.length;i++)out[i]=out[i]*target/Math.max(peak,1e-8)*Math.min(1,i/(rate*.0008),(out.length-1-i)/(rate*.012));
 out[0]=out[out.length-1]=0;return out;
}
// Playback is explicitly unlocked by a button gesture, including on iOS Safari.
export class SEPlayer {
 constructor(){this.context=null;this.gain=null;this.active=new Set();this.cache=new Map();this.volume=.55}
 async unlock(trusted=false){
  const C=globalThis.AudioContext||globalThis.webkitAudioContext;
  if(!C)throw new Error('このブラウザは音声再生に対応していません');
  if(!this.context||this.context.state==='closed'){
   this.active.clear();this.cache.clear();this.context=new C();this.gain=this.context.createGain();this.gain.gain.value=this.volume;this.gain.connect(this.context.destination);this.primed=false
  }
  const pending=this.context.state!=='running'?this.context.resume():null;
  // A silent, one-sample buffer started inside the actual tap also activates
  // older touch WebViews that do not fully activate on resume() alone.
  if(trusted&&!this.primed)try{const source=this.context.createBufferSource();source.buffer=this.context.createBuffer(1,1,this.context.sampleRate);source.connect(this.gain);source.onended=()=>source.disconnect();source.start();this.primed=true}catch{}
  if(pending)await pending;
  if(this.context.state!=='running')throw new Error('音声を有効にするため、もう一度タップしてください');
 }
 setVolume(v){this.volume=clamp(Number(v)||0,0,1);if(this.gain)this.gain.gain.setTargetAtTime(this.volume,this.context.currentTime,.02)}
 buffer(id,variant){const key=id+':'+variant;if(!this.cache.has(key)){const actual=this.context.sampleRate,rate=Number.isInteger(actual)&&actual>=16000&&actual<=96000?actual:44100,samples=renderSE(id,variant,rate),buffer=this.context.createBuffer(1,samples.length,rate);buffer.getChannelData(0).set(samples);this.cache.set(key,buffer)}return this.cache.get(key)}
 play(id,variant='standard',when=this.context.currentTime){const source=this.context.createBufferSource();source.buffer=this.buffer(id,variant);source.connect(this.gain);this.active.add(source);source.onended=()=>{this.active.delete(source);source.disconnect()};source.start(Math.max(this.context.currentTime,when));return source}
 stop(){for(const source of this.active){try{source.stop()}catch{} }this.active.clear()}
}
