import {CHARACTERS,CLUES,SCENES,ENDINGS} from './story.mjs';
export const VERSION=1;
export function start(id) {
 const p=CHARACTERS.find(x=>x.id===id);if(!p)throw Error('unknown character');
 return {version:VERSION,player:id,node:p.start,clues:[],trust:0,pressure:0,shame:0,deal:0,safe:0,history:[],ending:null};
}
export function outcome(s,choice) {
 const has=k=>s.clues.includes(k);
 const solid=has('ledger')&&has('clock')&&(has('account')||has('audio'))&&has('copy');
 const contact=has('statement')&&(s.trust>=1||s.safe>0);
 switch(choice){
  case '@publish':return solid?(s.trust>=0?'truth_public':'truth_alone'):'false_public';
  case '@private':return solid&&contact?'truth_private':solid?'truth_alone':contact?'rescue':'missed';
  case '@deal':return solid&&!s.deal?'defy':'betrayal';
  case '@leave':return contact?'rescue':'missed';
  default:throw Error('unknown conclusion');
 }
}
export function choose(state,index){
 if(!valid(state)||state.ending)throw Error('invalid state');
 const scene=SCENES[state.node],ch=scene.choices[index];if(!ch||!available(state,ch))throw Error('invalid choice');
 const next={...state,clues:[...state.clues],history:[...state.history,{node:state.node,index}]};
 for(const [k,v] of Object.entries(ch.effect||{})){
  if(k==='clues'){for(const clue of v){if(!CLUES[clue])throw Error('unknown clue');if(!next.clues.includes(clue))next.clues.push(clue);}}
  else if(k==='remove')next.clues=next.clues.filter(x=>!v.includes(x));
  else if(['trust','pressure','shame','deal','safe'].includes(k))next[k]+=v;
 }
 if(ch.to.startsWith('@'))next.ending=outcome(next,ch.to);else {next.node=ch.to;if(ch.to==='reversal'&&['locker_open','bench','taku_offer'].includes(state.node)){if(next.pressure>=4&&!next.clues.includes('copy'))next.node='intercept';else if(next.trust>=4)next.node='ally_tip';}}
 return next;
}
export function available(state,choice){return (choice.requires||[]).every(k=>state.clues.includes(k));}
export function valid(s){
 return !!s&&s.version===VERSION&&CHARACTERS.some(p=>p.id===s.player)&&Object.hasOwn(SCENES,s.node)&&Array.isArray(s.clues)&&s.clues.every(k=>Object.hasOwn(CLUES,k))&&Array.isArray(s.history)&&s.history.length<=30&&s.history.every(h=>Object.hasOwn(SCENES,h.node)&&Number.isInteger(h.index)&&!!SCENES[h.node].choices[h.index])&&['trust','pressure','shame','deal','safe'].every(k=>Number.isFinite(s[k]))&&(!s.ending||Object.hasOwn(ENDINGS,s.ending));
}
export function readSave(raw){try{const s=JSON.parse(raw);if(!valid(s))return null;let replay=start(s.player);for(const h of s.history){if(replay.node!==h.node||replay.ending)return null;replay=choose(replay,h.index);}return replay}catch{return null}}
export function relationship(s){return s.trust>=3?'結衣はあなたを信頼している。':s.trust>=1?'結衣はあなたに少し心を開いている。':s.trust<=-2?'結衣はあなたへの警戒を強めている。':'まだ、お互いに探り合っている。'}
export function linesFor(s){
 const scene=SCENES[s.node];const body=scene.body.map(x=>[...x]);const p=CHARACTERS.find(x=>x.id===s.player);
 if(s.node==='gather')body.push(['',({mio:'親友だった自分は、あの噂をどうして確かめなかったのだろう。',ren:'かつて恋人だった自分は、彼女の沈黙を別れの理由にしてしまった。',sota:'記録を残すことと、都合よく編集すること。その境目はどこだった？'})[p.id]]);
 if(s.node==='locker'&&s.clues.includes('ticket'))body.push(['','ポケットには、ロッカーB17の控えが入っている。凛の残した情報と一致している。']);
 if(s.node==='locker_open'&&!s.clues.includes('ticket'))body.push(['','掲示板の裏に、控えの場所を示す手書きの矢印があった。']);
 if(s.node==='reversal'&&s.pressure>=4)body.push(['','拓海は周囲に、あなたが騒ぎを起こしていると説明している。さっきまで味方だった人も、警戒するようになった。']);
 if(s.node==='reversal'&&s.shame>0)body.push(['','あのとき、真実を確かめるより自分を守ることを選んだ。凛に何を言えばいいのかわからない。']);
 if(s.node==='reversal'&&s.trust>=3)body.push(['結衣','「あなたなら、ちゃんと凛の話を聞いてくれると思う」']);
 if(s.node==='evidence'){
  if(s.clues.includes('ledger'))body.push(['','旧会計記録を手に入れた。だが記録だけで結論を急いでいいのだろうか。']);
  if(s.clues.includes('clock'))body.push(['','23:47の送信時刻には、別の意味があった。時系列は重要な証拠になる。']);
  if(s.deal)body.push(['','拓海と交わした約束が頭をよぎる。彼はあなたが沈黙を選ぶと信じている。']);
 }
 return body;
}
