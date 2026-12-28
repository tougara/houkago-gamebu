// Original SE revision. v1 is intentionally kept byte-for-byte for A/B comparison.
// Mahjong sound design: dry tile transients, distinct cue priorities, silence between events.
// No recording, sample, melody or proprietary game asset is used.
import {SE_GROUPS as V1_GROUPS,renderSE as renderV1,SEPlayer as PlayerV1} from './sfx.mjs?v=2';
export const SE_VERSION=2;
export const DEAL_INTERVAL=.110;
export const RON_BEAM_IMPACT=.180; // Same onset as the visual beam-hit animation.
export const RON_BEAM_ITEM=Object.freeze(['ron-beam','ロン・ビーム','鋭い落下音から、牌に当たる重い衝撃と短い余韻',.74]);
export const TILE_IDS=['select','draw','discard','deal','sort','reveal'];
// Five cues that already work for their intended use stay exactly the same.
export const KEPT_IDS=['button','draw-round','clock-end','rank','victory'];
const DORA_SLOT_ITEM=Object.freeze(['dora-slot','ドラ・スロット','軽い機械音、牌の停止音、小さなベル',.98]);
const changed={
 select:['指先のごく軽いカチッ。操作確定より小さく',.11],
 draw:['牌の側面が触れる音。小さく乾いたコトッ',.15],
 discard:['硬い一撃＋卓の低い響き。短く切れる',.18],
 deal:['110ms間隔で9回。音程を階段状に変えない',1.04],
 sort:['約380msの擦れと小さな牌の接触',.42],
 stick:['金属ではなく細い樹脂棒の軽い二連打',.22],
 reveal:['倒れる動作の後半に9枚が接地する音',.80],
 start:['低い一撃と短い立ち上がり。楽句は控えめ',.68],
 reach:['鋭い立ち上がりと締まった決め音',.57],
 ron:['重い一撃と短い衝撃。和音を抑えた緊張感',.82],
 tsumo:['力強い接地音と明るい解放感',.85],
 role:['役名表示の瞬間を強調する短い決め音',.55],
 'role-high':['通常役より厚い響きと残響。短い特別感',1.08],
 clock:['高すぎない短い一音。毎秒繰り返しても邪魔しにくい',.15],
 score:['得点移動の約900msに沿う細かな刻み音',.93],
};
// These are non-musical, original impacts. More layers and longer tails
// distinguish higher scores without increasing the overall mixer level.
export const WIN_SE_ITEMS=Object.freeze([
 ['ron-beam-high','ロン光線・高得点','黄金の落下音と強い着弾',.80],
 ['ron-beam-grand','ロン光線・大物手','重い着弾と広がる衝撃',.88],
 ['ron-beam-legend','ロン光線・最高演出','強い落下音、二重の衝撃と煌めき',.96],
 ['ron-high','ロン・高得点','重い衝撃と金属の余韻',1.05],
 ['ron-grand','ロン・大物手','二重の衝撃と広がる風切り音',1.32],
 ['ron-legend','ロン・最高演出','深い一撃、広がる衝撃波と煌めき',1.64],
 ['tsumo-high','ツモ・高得点','力強い衝撃と明るい余韻',1.05],
 ['tsumo-grand','ツモ・大物手','厚い衝撃と二重の煌めき',1.32],
 ['tsumo-legend','ツモ・最高演出','重厚な衝撃波と長く広がる煌めき',1.64]
]);
export const SE_GROUPS=V1_GROUPS.map(g=>({...g,items:g.items.flatMap(([id,name,description,duration])=>[[id,name,...(changed[id]??[description,duration])],...(id==='ron'?[RON_BEAM_ITEM]:id==='start'?[DORA_SLOT_ITEM]:[]),...WIN_SE_ITEMS.filter(x=>x[0].startsWith(id+'-'))])}));
export const SE_ITEMS=SE_GROUPS.flatMap(g=>g.items);
export const V1_ITEMS=V1_GROUPS.flatMap(g=>g.items);
const itemFor=(id,version=2)=>(version===1?V1_ITEMS:SE_ITEMS).find(x=>x[0]===id);
// Each row has both variants sharing the same onset timings. This is an audition
// montage, not a full round. Only deal/sort/reveal and cue-to-cue intervals mirror gameplay.
export function previewSequence(win='ron',version=2){
 if(win!=='ron'&&win!=='tsumo')throw new RangeError('Unknown win type');
 const revealAt=win==='ron'?11.50:10.50;
 return [
 ['start',0],['deal',1.30],['sort',2.60],['draw',3.30],['select',3.72],['discard',4.04],
 ['draw',4.65],['discard',5.05],['reach',5.70],['stick',6.62],['discard',7.13],
 ['clock',7.65],[win,8.00],...(win==='ron'&&version===2?[['ron-beam',10.50]]:[]),['reveal',revealAt],['role-high',revealAt+3.12],
 ['score',revealAt+5.48],['rank',revealAt+6.70],['victory',revealAt+7.40],
 ];
}
// Deterministic pseudo-random excitation; the individual impacts vary naturally
// within an event without making A/B comparisons change on every click.
const TAU=Math.PI*2;
const clamp=(x,a,b)=>Math.max(a,Math.min(x,b));
export function renderSE(id,variant='standard',rate=44100,version=2) {
 const item=itemFor(id,version);
 if(!item||![1,2].includes(version))throw new RangeError('Unknown sound or version: '+id);
 if(!['standard','soft'].includes(variant))throw new RangeError('Unknown variant');
 if(!Number.isInteger(rate)||rate<16000||rate>96000)throw new RangeError('Invalid sample rate');
 if(version===1||KEPT_IDS.includes(id))return renderV1(id,variant,rate);
 const out=new Float32Array(Math.ceil(item[3]*rate)),soft=TILE_IDS.includes(id)&&variant==='soft';
 let seed=2166136261;
 for(const c of id+'v2'+(soft?'soft':'hard'))seed=Math.imul(seed^c.charCodeAt(0),16777619);
 function rand(){seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return (seed>>>0)/2147483648-1}
 function layer(at,duration,fn){
  const start=Math.round(at*rate),n=Math.min(out.length-start,Math.ceil(duration*rate));
  for(let i=0;i<n;i++)out[start+i]+=fn(i/rate)*Math.min(1,(n-1-i)/(rate*.005))
 }
 function tone(at,f,duration,amp,{attack=.002,decay=.03,sweep=0,phase=0}={}){
  layer(at,duration,t=>amp*Math.min(1,t/attack)*Math.exp(-t/decay)*Math.sin(TAU*(f*t+sweep*t*t/2)+phase))
 }
 // First-order bandpass using rate-independent time constants, percussion envelope.
 function noise(at,duration,amp,{low=120,high=4000,attack=.0005,decay=.009,sustain=0}={}){
  const a=1-Math.exp(-TAU*low/rate),b=1-Math.exp(-TAU*high/rate);let slow=0,fast=0;
  layer(at,duration,t=>{const r=rand();slow+=a*(r-slow);fast+=b*(r-fast);return (fast-slow)*amp*Math.min(1,t/attack)*(sustain+(1-sustain)*Math.exp(-t/decay))})
 }
 // Melamine-like collision: very short broadband attack, irregular inharmonic
 // partials and body impact. Table yields a lower and less ringing spectrum
 // than two tiles touching. Softer version damps the upper modes further.
 function tile(at,weight=1,kind='table'){
  const edge=kind==='edge', detune=1+rand()*.045, damping=soft?.62:1;
  const freq=edge?[1110,2120,3110,4620,6370]:[280,790,1590,2750,4240];
  const gain=edge?[.12,.19,.17,.09,.035]:[.29,.19,.15,.09,.035];
  const decay=edge?[.010,.007,.005,.0035,.0025]:[.019,.012,.007,.005,.003];
  for(let i=0;i<freq.length;i++)tone(at,freq[i]*detune*(soft?.87:1),.070,weight*gain[i]*(soft&&i>1?.54:1),{attack:.00045,decay:decay[i]*damping,phase:rand()*Math.PI});
  noise(at,.055,weight*(soft?.40:.72),{low:edge?580:180,high:soft?4100:7600,attack:.0004,decay:soft?.004:.006});
  // An offset secondary click from the tile settling, not a tonal echo.
  if(!edge){noise(at+.008,.025,weight*.12,{low:340,high:3300,decay:.003});tone(at+.009,215*detune,.043,weight*.10,{attack:.0006,decay:.009})}
 }
 function thud(at,weight=1){
  tone(at,128,.32,weight*.53,{attack:.002,decay:.075,sweep:-170});
  tone(at,240,.17,weight*.24,{attack:.001,decay:.036,sweep:-415});
  tone(at,435,.12,weight*.11,{attack:.001,decay:.025,sweep:-1100});
  noise(at,.23,weight*.65,{low:80,high:4700,decay:.035});
 }
 function rush(at,weight=1,duration=.22){
  // Sweeping broadband energy, no pitched melody.
  const a=.035,b=.35;let slow=0,fast=0;
  layer(at,duration,t=>{const r=rand();slow+=a*(r-slow);fast+=b*(r-fast);const x=t/duration;return (fast-slow)*Math.sin(Math.PI*x)**1.5*weight})
 }
 function shine(at,weight=1,duration=.4,bright=1){
  // Sparse bright, inharmonic spectrum: restrained decorative finish.
  [880,1370,1980,2940].forEach((f,i)=>tone(at,f*bright,duration,weight*[.20,.13,.09,.045][i],{attack:.003,decay:duration*(.24-i*.045)}))
 }
 switch(id){
 case 'select':tile(0,.42,'edge');break;
 case 'draw':noise(0,.065,.17,{low:150,high:3300,attack:.005,decay:.013});tile(.026,.70,'edge');tile(.045,.43);break;
 case 'discard':tile(0,1.10);tone(0,175,.10,.19,{attack:.001,decay:.024,sweep:-170});break;
 case 'deal':for(let i=0;i<9;i++){tile(i*DEAL_INTERVAL,.64+rand()*.10,i%3===0?'table':'edge');if(i===8)tile(i*DEAL_INTERVAL+.012,.27)}break;
 case 'sort':noise(.012,.35,.26,{low:220,high:3900,attack:.022,decay:.086,sustain:.07});for(const t of [.04,.094,.153,.218,.277,.322])tile(t,.24+rand()*.04,'edge');tile(.345,.53);break;
 case 'stick':for(const [at,w] of [[0,.85],[.052,.45]]){noise(at,.04,w*.58,{low:300,high:6300,decay:.006});tone(at,1320,.07,w*.31,{attack:.0005,decay:.009});tone(at,570,.07,w*.19,{attack:.0005,decay:.012})}break;
 case 'reveal':
  // Each tile tips over for 550ms, with a 22ms stagger in the existing game.
  noise(.10,.29,.11,{low:140,high:2400,attack:.035,decay:.09});
  for(let i=0;i<9;i++){const at=.38+i*.022;tile(at,.60+rand()*.12);if(i===8)tile(at+.018,.32,'edge')}break;
 case 'dora-slot':for(const at of [.06,.13,.205,.29,.385,.50,.65])tile(at,.18,'edge');tile(.80,.40);tone(.815,1568,.155,.16,{attack:.004,decay:.042});tone(.819,2349,.10,.045,{attack:.004,decay:.028});break;
 case 'start':rush(0,.44,.18);thud(.13,.77);tone(.15,195,.40,.15,{attack:.01,decay:.13,sweep:95});shine(.18,.38,.37,.8);break;
 case 'reach':rush(0,.63,.13);noise(.08,.17,.55,{low:600,high:7300,attack:.001,decay:.025});thud(.095,.55);shine(.10,.82,.40,1.12);break;
 case 'ron':thud(0,1.15);noise(0,.19,.65,{low:850,high:5800,decay:.035});rush(.035,.52,.24);tone(.01,177,.57,.29,{attack:.004,decay:.15,sweep:-110});tone(.055,330,.4,.13,{attack:.01,decay:.083,sweep:-185});break;
 case 'ron-beam':case 'ron-beam-high':case 'ron-beam-grand':case 'ron-beam-legend':{
  // A falling flash: focus the energy into a short sweep, then strike the
  // discarded tile at 180ms. No new voice; leave room for the hand reveal.
  const hit=RON_BEAM_IMPACT,level=id.endsWith('legend')?3:id.endsWith('grand')?2:id.endsWith('high')?1:0;
  rush(0,.95+level*.12,hit);
  layer(0,hit,t=>{const x=t/hit;return .30*Math.sin(Math.PI*x)**.65*Math.sin(TAU*(1530*t-3150*t*t))});
  thud(hit,.92);
  noise(hit,.24,.70,{low:200,high:6500,attack:.0008,decay:.042});
  tone(hit+.007,340,.42,.27,{attack:.002,decay:.09,sweep:-330});
  tone(hit+.015,680,.24,.11,{attack:.002,decay:.044,sweep:-850});
  if(level){thud(hit+.035,.38*level);rush(hit+.02,.33+.14*level,.26+.08*level);shine(hit+.03,.36+.12*level,.38+.09*level,.82)}
  if(level>=2){noise(hit+.11,.42,.31,{low:90,high:2300,attack:.012,decay:.14});thud(hit+.17,.44)}
  if(level===3){shine(hit+.20,.57,.48,1.12);noise(hit+.22,.45,.27,{low:650,high:6800,attack:.016,decay:.12})}
  break;
 }
 case 'tsumo':thud(0,.91);shine(.035,.98,.53,1.06);tone(.045,330,.45,.19,{attack:.005,decay:.12,sweep:110});tone(.14,520,.45,.12,{attack:.009,decay:.13,sweep:140});break;
 case 'ron-high':case 'ron-grand':case 'ron-legend':
 case 'tsumo-high':case 'tsumo-grand':case 'tsumo-legend':{
  const kind=id.startsWith('ron-')?'ron':'tsumo',level=id.endsWith('legend')?3:id.endsWith('grand')?2:1;
  thud(0,1.02+level*.10);noise(0,.20,.55+level*.08,{low:kind==='ron'?160:450,high:6500,decay:.035});
  rush(.04,.43+level*.13,.30+level*.09);
  // Inharmonic resonance and broad noise, not a melodic fanfare.
  shine(.08,.42+level*.16,.47+level*.14,kind==='ron'?.68:1.13);
  if(level>=2){thud(.23,.56);rush(.24,.58,.34);shine(.27,.52,.64,kind==='ron'?.84:1.34)}
  if(level===3){thud(.46,.52);rush(.45,.64,.55);noise(.48,.83,.23,{low:120,high:1800,attack:.025,decay:.22});shine(.53,.66,.88,kind==='ron'?.95:1.48)}
  break;
 }
 case 'role':rush(0,.35,.085);thud(.055,.40);shine(.065,.75,.35,.94);break;
 case 'role-high':rush(0,.64,.18);thud(.13,.9);shine(.15,1.02,.75,.84);tone(.14,196,.77,.17,{attack:.012,decay:.22});tone(.17,294,.68,.13,{attack:.009,decay:.17});shine(.35,.31,.56,1.18);break;
 case 'clock':tone(0,850,.13,.43,{attack:.005,decay:.032});tone(0,1400,.08,.045,{attack:.004,decay:.014});break;
 case 'score':for(let i=0;i<10;i++){const at=i*.083;tone(at,660+i*8,.065,.18,{attack:.001,decay:.014});noise(at,.042,.14,{low:470,high:3800,decay:.004})}shine(.79,.31,.13,1.05);break;
 }
 // Relative peak levels are intentional: touch/draw are quiet, discard clear,
 // warnings audible, important cut-ins strong. Keep headroom even in rapid playback.
 const target={select:.24,draw:.36,discard:.61,deal:.39,sort:.36,stick:.39,reveal:.50,start:.62,reach:.67,ron:.82,'ron-beam':.72,'ron-beam-high':.78,'ron-beam-grand':.82,'ron-beam-legend':.84,tsumo:.78,role:.56,'role-high':.76,clock:.36,score:.39,'dora-slot':.27,'ron-high':.79,'ron-grand':.82,'ron-legend':.84,'tsumo-high':.79,'tsumo-grand':.82,'tsumo-legend':.84}[id];
 let peak=0;for(const x of out)peak=Math.max(peak,Math.abs(x));
 for(let i=0;i<out.length;i++)out[i]=out[i]*target/Math.max(peak,1e-8)*Math.min(1,i/(rate*.0005),(out.length-1-i)/(rate*.008));
 out[0]=out[out.length-1]=0;
 return out;
}
// Keep the stable v1 audio lifecycle. Version is part of the buffer cache key
// so switching profiles cannot accidentally replay the preceding waveform.
export class SEPlayer extends PlayerV1{
 constructor(){super();this.version=2}
 setVersion(v){if(![1,2].includes(v))throw new RangeError('Unknown version');this.version=v}
 buffer(id,variant='standard'){
  const key=this.version+':'+id+':'+variant;
  if(!this.cache.has(key)){
   const actual=this.context.sampleRate,rate=Number.isInteger(actual)&&actual>=16000&&actual<=96000?actual:44100,s=renderSE(id,variant,rate,this.version),b=this.context.createBuffer(1,s.length,rate);
   b.getChannelData(0).set(s);this.cache.set(key,b);
  }
  return this.cache.get(key)
 }
}
