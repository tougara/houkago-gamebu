import {createGame,gameView,command,validKingdom,actor} from '../games/core-deck/engine.mjs';
import {driveCpu} from '../games/core-deck/cpu.mjs';
import {AVATARS,SETS} from '../games/core-deck/cards.mjs';
const TTL=3*60*60*1000, ORIGIN='https://houkago-gamebu.pages.dev';
const alphabet='23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const randomBytes=n=>crypto.getRandomValues(new Uint8Array(n));
const token=()=>Array.from(randomBytes(32),b=>b.toString(16).padStart(2,'0')).join('');
const code=()=>Array.from(randomBytes(8),b=>alphabet[b&31]).join('');
const seed=()=>crypto.getRandomValues(new Uint32Array(1))[0]||1;
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json;charset=UTF-8','Cache-Control':'no-store'}});
const fail=(msg,status=400)=>json({ok:false,error:msg},status);
const safeName=x=>typeof x==='string'?x.trim().replace(/[<>\x00-\x1f\x7f]/g,'').slice(0,16):'';
const validAvatar=x=>Number.isInteger(x)&&AVATARS[x]!==null&&!!AVATARS[x];
const chooseAvatar=x=>validAvatar(x)?x:18;
const difficulty=x=>['easy','normal','hard'].includes(x)?x:'normal';
async function body(req){const s=await req.text();if(s.length>5000)throw new Error('入力が長すぎます');return JSON.parse(s||'{}')}
export default {async fetch(req,env){
 const u=new URL(req.url),origin=req.headers.get('Origin'),allowed=[env.ALLOWED_ORIGIN||ORIGIN,'http://localhost:8788','http://127.0.0.1:8788'];const cors=allowed.includes(origin)?{'Access-Control-Allow-Origin':origin,'Vary':'Origin','Access-Control-Allow-Methods':'GET, POST, OPTIONS','Access-Control-Allow-Headers':'Content-Type'}:{};
 const send=r=>new Response(r.body,{status:r.status,headers:{...Object.fromEntries(r.headers),...cors}});
 if(u.pathname==='/api/health'&&req.method==='GET')return send(json({ok:true,game:'bodo-kingdom',version:1}));
 if(!allowed.includes(origin))return fail('許可されていない接続',403);
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers:cors});
 if(req.method!=='POST')return send(fail('POSTで接続してください',405));
 try{const b=await body(req);
 if(u.pathname==='/api/create'){
   if(!safeName(b.name))return send(fail('名前を入力してください'));
   // Bound anonymous room creation per network without retaining a raw IP.
   const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(req.headers.get('CF-Connecting-IP')||'local'));
   const hash=Array.from(new Uint8Array(bytes),x=>x.toString(16).padStart(2,'0')).join('');
   const gate=env.ROOMS.get(env.ROOMS.idFromName('gate:'+hash)),limited=await gate.fetch(new Request('https://internal/rate',{method:'POST'}));if(!limited.ok)return send(fail('作成回数が多すぎます。少し待ってください',429));
   for(let j=0;j<3;j++){const c=code(),room=env.ROOMS.get(env.ROOMS.idFromName(c));const r=await room.fetch(new Request('https://internal/create',{method:'POST',body:JSON.stringify({...b,code:c})}));if(r.status!==409)return send(r)}return send(fail('部屋を作れませんでした',503))
 }
 const m=u.pathname.match(/^\/api\/room\/([23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{8})\/(join|status|start|action|leave|rematch|settings)$/);if(!m)return send(fail('部屋が見つかりません',404));
 const room=env.ROOMS.get(env.ROOMS.idFromName(m[1]));return send(await room.fetch(new Request('https://internal/'+m[2],{method:'POST',body:JSON.stringify(b)})));
 }catch(e){return send(fail('通信内容を確認してください'))}
}};
export class KingdomRoom{
 constructor(state){this.state=state;this.store=state.storage;this.serial=Promise.resolve()}
 fetch(req){const next=this.serial.then(()=>this.handle(req));this.serial=next.catch(()=>{});return next}
 async handle(req){
  const path=new URL(req.url).pathname;
  if(path==='/rate'){let rate=await this.store.get('rate')||{time:0,n:0};if(Date.now()-rate.time>600000)rate={time:Date.now(),n:0};if(++rate.n>20)return fail('rate',429);await this.store.put('rate',rate);await this.store.setAlarm(rate.time+600001);return json({ok:true})}
  let b;try{b=await body(req)}catch{return fail('入力エラー')};
  let room=await this.store.get('room');const now=Date.now();
  if(room&&room.expire<now){await this.store.deleteAll();room=null}
  if(path==='/create'){
   if(room)return fail('重複',409);
   const name=safeName(b.name);if(!name)return fail('名前を確認してください');
   const t=token();room={code:b.code,expire:now+TTL,revision:0,members:[{token:t,name,avatar:chooseAvatar(b.avatar),seat:0}],host:0,settings:{number:[2,3,4].includes(b.number)?b.number:2,difficulty:difficulty(b.difficulty),kingdom:validKingdom(b.kingdom)?b.kingdom:[...SETS.first.cards]},game:null,nextSeat:1,closed:false};
   await this.save(room);return json({ok:true,token:t,room:this.view(room,0)})
  }
  if(!room||room.closed)return fail('部屋の有効期限が切れたか、終了しました',404);
  if(path==='/join'){
   if(room.game)return fail('対戦が始まっています。再接続から戻ってください',409);
   if(room.members.length>=room.settings.number)return fail('部屋は満員です',409);
   const name=safeName(b.name);if(!name)return fail('名前を確認してください');
   const t=token(),seat=room.nextSeat++;room.members.push({token:t,name,avatar:chooseAvatar(b.avatar),seat});room.revision++;await this.save(room);return json({ok:true,token:t,room:this.view(room,seat)})
  }
  const m=room.members.find(m=>typeof b.token==='string'&&m.token===b.token);if(!m)return fail('参加情報が無効です',403);
  const isHost=m.seat===room.host,gameSeat=room.members.indexOf(m);
  try{
   if(path==='/status'){if(m.left)return fail('退出済みです',403);
    // No writes on idle polling. CPU work resumes only when needed.
    if(room.game&&!room.game.finished&&room.game.players[actor(room.game)]?.cpu){driveCpu(room.game,300);room.revision++;await this.save(room)}
    return json({ok:true,room:this.view(room,m.seat)})
   }
   if(path==='/leave'){
    if(room.game&&!room.game.finished){if(b.confirm!==true)return fail('対戦中の退出には確認が必要です');room.game.players[gameSeat].cpu=true;room.game.players[gameSeat].difficulty='normal';m.left=true;driveCpu(room.game,300);if(room.host===m.seat)room.host=room.members.find(x=>!x.left)?.seat;if(room.members.every(x=>x.left))room.closed=true}
    else if(!room.game){room.members=room.members.filter(x=>x!==m);if(room.host===m.seat)room.host=room.members[0]?.seat;room.closed=!room.members.length}
    else {m.left=true;if(room.host===m.seat)room.host=room.members.find(x=>!x.left)?.seat;if(room.members.every(x=>x.left))room.closed=true}
    room.revision++;await this.save(room);return json({ok:true})
   }
   if(m.left)return fail('退出済みです',403);
   if(b.revision!==room.revision)return json({ok:false,error:'最新の状態に同期しました',room:this.view(room,m.seat)},409);
   if(path==='/settings'){
    if(room.game||!isHost)throw Error('ホストのみ設定できます');
    if(![2,3,4].includes(b.number)||b.number<room.members.length||!validKingdom(b.kingdom))throw Error('設定を確認してください');
    room.settings={number:b.number,kingdom:b.kingdom,difficulty:difficulty(b.difficulty)}
   }else if(path==='/start'||path==='/rematch'){
    if(!isHost||path==='/start'&&room.game||path==='/rematch'&&!room.game?.finished)throw Error('開始条件を確認してください');
    // Rematch preserves seats of still-connected players; the host can fill empty seats with CPU.
    room.members=room.members.filter(x=>!x.left);if(!room.members.length){room.closed=true;await this.save(room);return fail('部屋終了',404)}
    const players=room.members.map(x=>({name:x.name,avatar:x.avatar,cpu:false}));const used=new Set(players.map(x=>x.avatar));while(players.length<room.settings.number){let av=AVATARS.findIndex((x,j)=>x&&!used.has(j));used.add(av);players.push({name:'CPU '+(players.length+1),avatar:av,cpu:true,difficulty:room.settings.difficulty})}
    let first;const old=room.game;if(path==='/rematch'&&old.result.ranking.filter(x=>x.rank===1).length===1&&old.players.length===players.length&&old.players.every((x,j)=>x.name===players[j].name)){first=(old.result.ranking[0].seat+1)%players.length}
    room.game=createGame({players,kingdom:room.settings.kingdom,seed:seed(),first});driveCpu(room.game,300)
   }else if(path==='/action'){
    if(!room.game)throw Error('まだ対戦が始まっていません');if(!b.cmd||typeof b.cmd!=='object')throw Error('操作を確認してください');
    // Transactional validation: an invalid command never changes stored state.
    const next=structuredClone(room.game);command(next,gameSeat,b.cmd);driveCpu(next,300);room.game=next
   }else return fail('不明な操作',404);
   room.revision++;await this.save(room);return json({ok:true,room:this.view(room,m.seat)})
  }catch(e){return json({ok:false,error:e.message||'操作できません',room:this.view(room,m.seat)},400)}
 }
 view(room,seat){const member=room.members.find(m=>m.seat===seat),i=room.members.indexOf(member);return {code:room.code,revision:room.revision,host:room.host,me:seat,settings:room.settings,members:room.members.map(({seat,name,avatar,left})=>({seat,name,avatar,left:!!left})),game:room.game?gameView(room.game,i):null}}
 async save(room){room.expire=Date.now()+TTL;await this.store.put('room',room);await this.store.setAlarm(room.expire)}
 async alarm(){await this.store.deleteAll()}
}
