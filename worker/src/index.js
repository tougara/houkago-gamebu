/* 放課後ゲーム部 共通オンラインルーム Worker (ひみつ投票を先行対応) */
import {SECRET_QUESTIONS} from './secret-questions.js';
import {BATTLE_QUESTIONS} from './battle-questions.js';
import {createNise,niseView,niseAction} from './nise-engine.js';
import {createWolf,wolfView,wolfAction} from './wolf-engine.js';
import {createPita,pitaView,pitaAction} from './pita-engine.js';
import {createMeter,meterView,meterAction} from './meter-engine.js';
import {createTower,towerView,towerAction} from './tower-engine.js';
import {createLink,linkView,linkAction,advanceLink,interruptLink} from './link-game.js';
import {createSabotage,sabotageAction,sabotageView,sabotageDefaultSettings,sabotageValidateSettings} from '../../games/sabotage/engine.js';
import {RISE_ID,RISE_MAX_PLAYERS,createRise,riseView,riseAction} from '../../games/shusse-race/engine.js';
import {BODO_ID,BODO_MAX,createBodojan,bodojanView,bodojanAction,advanceBodojan} from './bodojan-engine.js';
import {BODO_PLUS_ID,createBodojanPlus,bodojanPlusView,bodojanPlusAction,advanceBodojanPlus} from './bodojan-plus-engine.js';
import {BODO_DX_ID,createBodojanDX,bodojanDXView,bodojanDXAction,advanceBodojanDX} from './bodojan-dx-engine.js';
import {routeGuild,guildRoomRequest} from './chapi-guild-room.js';
import {createGame as createBodoBattle,applyAction as applyBodoBattle,viewFor as viewBodoBattle} from '../../games/bodo-battle/engine.mjs';
import {createGame as createBodoBattleV2,applyAction as applyBodoBattleV2,viewFor as viewBodoBattleV2,RULE_VERSION as BATTLE_V2_VERSION,BALANCE_VERSION as BATTLE_V2_BALANCE} from '../../games/bodo-battle-offline/engine.mjs';
import {createGame as createBodoBattleV3,applyAction as applyBodoBattleV3,viewFor as viewBodoBattleV3,RULE_VERSION as BATTLE_V3_VERSION} from '../../games/bodo-battle-v3/engine.mjs';
import {createGame as createBodoBattleV4,applyAction as applyBodoBattleV4,viewFor as viewBodoBattleV4,RULE_VERSION as BATTLE_V4_VERSION} from '../../games/bodo-battle-v4/engine.mjs';
const BATTLE_ID='bodo-battle', BATTLE_V2_ID='bodo-battle-v2', BATTLE_V3_ID='bodo-battle-v3', BATTLE_V4_STANDARD='bodo-battle-v4-standard', BATTLE_V4_ADVANCE='bodo-battle-v4-advance';
const isBattleV4Id=id=>id===BATTLE_V4_STANDARD||id===BATTLE_V4_ADVANCE;
const battleFormat=id=>id===BATTLE_V4_ADVANCE?'advance':'standard';
const battleFormation=room=>room.formation==='random'?'random':'draft';
const validFormation=(id,f)=>f===undefined||f==='draft'||(id===BATTLE_V4_STANDARD&&f==='random');
const formationValue=f=>f===undefined?'draft':f;
const isBattleV4=room=>isBattleV4Id(room.gameId);
const isBattle=id=>id===BATTLE_ID||id===BATTLE_V2_ID||id===BATTLE_V3_ID||isBattleV4Id(id);
const isBattleV2=room=>room.gameId===BATTLE_V2_ID;
const isBattleV3=room=>room.gameId===BATTLE_V3_ID;
const battleEngine=room=>isBattleV4(room)?{create:options=>createBodoBattleV4({...options,format:battleFormat(room.gameId),formation:battleFormation(room),supportVisibility:room.gameId===BATTLE_V4_STANDARD?'hidden':'public'}),apply:applyBodoBattleV4,view:viewBodoBattleV4,version:BATTLE_V4_VERSION}:isBattleV3(room)?{create:createBodoBattleV3,apply:applyBodoBattleV3,view:viewBodoBattleV3,version:BATTLE_V3_VERSION}:isBattleV2(room)?{create:createBodoBattleV2,apply:applyBodoBattleV2,view:viewBodoBattleV2,version:BATTLE_V2_VERSION}:{create:createBodoBattle,apply:applyBodoBattle,view:viewBodoBattle,version:1};
function battleRoomView(room,id){
 const b=room.bodoBattle,seat=room.members.findIndex(m=>m.id===id);
 if(!isBattle(room.gameId)||!b||seat<0||seat>1||room.members.length!==2)return null;
 const engine=battleEngine(room);
 if(((isBattleV2(room)||isBattleV3(room)||isBattleV4(room))&&b.game.ruleVersion!==engine.version)||isBattleV4(room)&&(b.game.format!==battleFormat(room.gameId)||formationValue(b.game.formation)!==battleFormation(room)))return null;
 return {game:engine.view(b.game,seat),seat,names:room.members.map(m=>m.name),matchId:b.matchId,rematchReady:b.rematchReady.slice()};
}
const isBodo=id=>id===BODO_ID||id===BODO_PLUS_ID||id===BODO_DX_ID;
// Observers are room members for authentication but never game participants.
const isObserver=m=>m?.spectator===true;
const activeMembers=room=>room.members.filter(m=>!isObserver(m));
const observers=room=>room.members.filter(isObserver);
const BODO_SPECTATOR_MAX=1;
// Only the host may exchange seats, and never while a hand is in progress.
function swapBodojanRole(room, data, connected){
 const g=room.bodojan, people=activeMembers(room), watcher=observers(room)[0];
 if(!isBodo(room.gameId))return 'ボド雀シリーズ専用です';
 if(g&&(!['setup','result'].includes(g.phase)||g.finished||g.plan?.finished||data.stamp!==g.stamp))return '対局前または局終了後に交代できます';
 const incoming=data.observerId==null?null:watcher?.id===data.observerId?watcher:null;
 if(data.observerId!=null&&!incoming)return '神視点の参加者が変わりました';
 const seat=g?g.players.find(p=>p.id===data.seatId):people.find(p=>p.id===data.seatId);
 if(data.seatId!=null&&!seat)return '指定の席が見つかりません';
 if(!incoming&&!seat)return '交代する参加者を選んでね';
 if(g&&!seat)return '引き継ぐ席を選んでね';
 const outgoing=seat&&!seat.cpu?people.find(m=>m.id===seat.id):null;
 if(seat&&!seat.cpu&&!outgoing)return '対局者が見つかりません';
 if(!incoming&&(watcher||!outgoing))return '神視点の枠が空いていません';
 if(incoming&&!seat&&people.length>=BODO_MAX)return '対局席が満員です';
 if(g&&outgoing&&!incoming&&people.length<=1)return '対局者を1人以上残してね';
 if(incoming&&!connected.has(incoming.id)||outgoing&&!connected.has(outgoing.id))return '交代する人の再接続を待ってね';
 if(incoming){delete incoming.spectator;incoming.ready=false}
 if(outgoing){outgoing.spectator=true;outgoing.ready=false}
 if(g){
  // Keep the physical seat and its score/round state unchanged. Never
  // attribute an old owner's achievements or client capability to a new one.
  if(incoming){seat.id=incoming.id;seat.name=incoming.name;seat.cpu=false;seat.cv='ichika'}
  else{
   let n=1;while(g.players.some(p=>p.id==='cpu:'+n))n++;
   seat.id='cpu:'+n;seat.name='CPU '+n;seat.cpu=true;
  }
  for(const key of ['akaReady','tsuuiisouReady','honorUnifiedReady','dxReady'])delete seat[key];
  if(g.achievement?.players)g.achievement.players[g.players.indexOf(seat)]={wins:0,pons:0,roles:[]};
  g.hostId=g.players.find(p=>p.id===room.hostId&&!p.cpu)?.id||g.players.find(p=>!p.cpu).id;
  g.stamp++;
 }
 return null
}
const BODO_ADMIN_ACTIONS=new Set(['settings','begin','next','rematch','cpu-avatar']);
const bodoEngine=room=>room.gameId===BODO_DX_ID?{create:createBodojanDX,view:bodojanDXView,action:bodojanDXAction,advance:advanceBodojanDX}:room.gameId===BODO_PLUS_ID?{create:createBodojanPlus,view:bodojanPlusView,action:bodojanPlusAction,advance:advanceBodojanPlus}:{create:createBodojan,view:bodojanView,action:bodojanAction,advance:advanceBodojan};
// Never authorize omniscient data from a client-requested perspective or id.
// Existing engine views remain the only player-facing projection. Construct a
// separate observer projection using explicit public fields and actual hands,
// not the game/wall/dead-wall/ura/decision internals.
function bodojanRoomView(room,id){
 const g=room.bodojan,member=room.members.find(m=>m.id===id);
 if(!g||!member||!isBodo(room.gameId))return null;
 const engine=bodoEngine(room);
 if(!isObserver(member))return engine.view(g,id);
 const seed=g.players.find(p=>!p.cpu)||g.players[0];
 if(!seed)return null;
 const projected=engine.view(g,seed.id);
 if(!projected)return null;
 const result={...projected,spectator:true,observerHost:room.hostId===id,achievement:null};
 for(const k of Object.keys(result))if(k.startsWith('my'))delete result[k];
 result.players=projected.players.map((visible,i)=>{
  const actual=g.players[i],p={...visible};
  delete p.first;delete p.initial;delete p.furitenPassed;delete p.firstWin;
  if(room.gameId===BODO_ID){
   p.hand=actual.h.slice();p.drawnTile=actual.drawn?actual.h.at(-1)??null:null;
  }else{
   p.hand=actual.hand.slice();p.drawnTile=actual.drawn??null;
   p.melds=actual.melds.map(m=>m.slice());p.river=actual.river.map(r=>({...r}));
   if(actual.meldCalled)p.meldCalled=actual.meldCalled.slice();
  }
  return p
 });
 if(projected.akaTiles){
  result.akaTiles={...projected.akaTiles,players:projected.akaTiles.players.map((p,i)=>({
   ...p,hand:g.players[i].hand.slice(),drawnTile:g.players[i].drawn??null
  }))};
  result.dora=result.akaTiles.dora;
  result.last=result.akaTiles.last;
 }
 return result
}
const TTL=2*60*60*1000, MAX=10;
const ROUND_OPTIONS=[3,5,7,10], DEFAULT_ROUNDS=5;
const CATEGORIES=[...new Set(SECRET_QUESTIONS.map(q=>q.category))];
const BATTLE_CATEGORIES=[...new Set(BATTLE_QUESTIONS.map(q=>q.category))];
const DEFAULT_CATEGORIES=CATEGORIES.filter(c=>!['恋バナ','ちょっとディープ'].includes(c));
const questionsFor=g=>g.mode==='battle'?BATTLE_QUESTIONS:SECRET_QUESTIONS;
const categoriesFor=g=>g.mode==='battle'?BATTLE_CATEGORIES:CATEGORIES;
const defaultCategoriesFor=mode=>mode==='battle'?[...BATTLE_CATEGORIES]:[...DEFAULT_CATEGORIES];
const CODE=/^(?:[0-9]{4}|[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{8})$/;
const TOKEN=/^[a-f0-9]{64}$/;
const GAMES=new Set(['minna-wa-docchi','kyokasho-tower','kankaku-meter','pitadome-challenge','link-burst','nise-transfer-student','gesture-battle','word-wolf','sabotage',RISE_ID,BODO_ID,BODO_PLUS_ID,BODO_DX_ID,BATTLE_ID,BATTLE_V2_ID,BATTLE_V3_ID,BATTLE_V4_STANDARD,BATTLE_V4_ADVANCE]);
const ICONS=new Set(['🐶','🐱','🐰','🐼','🦊','🐸','🐧','🐯','🐨','🐵','🦁','🐹','🦍','🦄','👻']);
const response=(data,status=200,headers={})=>new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json;charset=utf-8','cache-control':'no-store',...headers}});
const err=(text,status=400)=>response({ok:false,error:text},status);
const safeName=x=>typeof x==='string'?x.trim().replace(/[\u0000-\u001f\u007f<>]/g,'').slice(0,16):'';
const randomCode=()=>{const a=new Uint16Array(1);do{crypto.getRandomValues(a)}while(a[0]>=60000);return String(a[0]%10000).padStart(4,'0')};
const randomToken=()=>{let a=new Uint8Array(32);crypto.getRandomValues(a);return [...a].map(b=>b.toString(16).padStart(2,'0')).join('')};
async function digest(s){const v=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s));return [...new Uint8Array(v)].map(x=>x.toString(16).padStart(2,'0')).join('')}
const cleanQuestion=x=>{
 if(!x||typeof x!=='object')return null;
 const fields=['q','a','b'].map(k=>typeof x[k]==='string'?x[k].trim().replace(/[\u0000-\u001f\u007f<>]/g,''):'');
 if(!fields[0]||!fields[1]||!fields[2]||fields[0].length>70||fields[1].length>30||fields[2].length>30)return null;
 return {category:'マイお題',q:fields[0],a:fields[1],b:fields[2]};
};
const questionKey=q=>JSON.stringify([q.category,q.q,q.a,q.b]);
const availablePreviewQuestions=g=>{
 const pool=questionsFor(g).filter(q=>g.settings.categories.includes(q.category))
  .concat(g.settings.includeCustom?g.customQuestions:[]);
 const reserved=new Set((g.roundQuestions||[]).map(questionKey));
 for(const key of g.skippedKeys||[])reserved.add(key);
 return pool.filter(q=>!reserved.has(questionKey(q)));
};
const secretView=room=>{
 if(!room.secret)return null;
 const g=room.secret,questions=g.roundQuestions||g.indices?.map(i=>SECRET_QUESTIONS[i])||[];
 const question=g.stage==='setup'?null:questions[g.round]||null;
 return {
   stage:g.stage,mode:g.mode||'secret',modeSelected:g.mode!==null,
   round:g.stage==='setup'?0:g.round+1,roundCount:g.settings?.roundCount||DEFAULT_ROUNDS,
   categories:categoriesFor(g),selectedCategories:g.settings?.categories||defaultCategoriesFor(g.mode),
   includeCustom:g.settings?.includeCustom??true,customQuestions:g.customQuestions||[],
   poolCount:questionsFor(g).filter(q=>(g.settings?.categories||defaultCategoriesFor(g.mode)).includes(q.category)).length+
    ((g.settings?.includeCustom??true)?(g.customQuestions?.length||0):0),
   question,alternatives:g.stage==='preview'?availablePreviewQuestions(g).length:0,
   answered:g.stage==='voting'?(g.mode==='battle'?Object.keys(g.predictions||{}).length:Object.keys(g.votes||{}).length):g.answeredCount||room.members.length,
   total:room.members.length,counts:g.stage==='result'?g.counts:null,
   battleResult:g.mode==='battle'&&g.stage==='result'?g.battleResult:null,
   scores:g.mode==='battle'&&['result','finished'].includes(g.stage)?g.scores:null
 };
};
const sabotageRoomSettings=room=>{
 if(room.gameId!=='sabotage'||room.members.length<4||room.members.length>10)return null;
 const saved=room.sabotageRoleSettings;
 if(saved?.n===room.members.length){
  try{return sabotageValidateSettings(room.members.length,saved)}catch{}
 }
 return sabotageDefaultSettings(room.members.length);
};
const view=room=>({code:room.code,gameId:room.gameId,hostId:room.hostId,
  ...(isBattleV4(room)?{formation:battleFormation(room)}:{}),
  expiresAt:room.expiresAt,phase:room.bodoBattle?'bodo-battle':room.bodojan?'bodojan':room.rise?'rise':room.sabotage?'sabotage':room.link?'link':room.tower?'tower':room.meter?'meter':room.pita?'pita':room.wolf?'wolf':room.nise?'nise':room.secret?'secret':'lobby',secret:secretView(room),
  maxPlayers:isBattle(room.gameId)?2:isBodo(room.gameId)?BODO_MAX:room.gameId===RISE_ID?RISE_MAX_PLAYERS:MAX,sabotageSettings:sabotageRoomSettings(room),rise:riseView(room.rise),
  ...(isBodo(room.gameId)?{roleSwap:true,lobbyObserverSelection:true,maxSpectators:BODO_SPECTATOR_MAX,observerHost:observers(room).some(m=>m.id===room.hostId),activePlayers:activeMembers(room).length,spectatorCount:observers(room).length,spectatorAvailable:observers(room).length<BODO_SPECTATOR_MAX,
    spectators:observers(room).map(({id,name,icon})=>({id,name,icon,spectator:true}))}:{}),
  members:activeMembers(room).map(({id,name,icon,ready})=>({id,name,icon,ready}))});
const cors=origin=>({'access-control-allow-origin':origin,'vary':'Origin','access-control-allow-methods':'GET,POST,OPTIONS','access-control-allow-headers':'Content-Type'});
async function readBody(request){
  if(Number(request.headers.get('content-length'))>1024)return null;
  const text=await request.text();if(text.length>1024)return null;
  try{return text?JSON.parse(text):{}}catch{return null}
}
async function admit(env,request,kind){
  const hash=await digest('online-rate-v1:'+(request.headers.get('CF-Connecting-IP')||'local'));
  const obj=env.ROOMS.get(env.ROOMS.idFromName('gate:'+hash));
  const r=await obj.fetch(new Request('https://internal/limit',{method:'POST',body:JSON.stringify({kind})}));
  return r.ok;
}
export default {
  async fetch(request,env){
    const url=new URL(request.url),origin=request.headers.get('Origin');
    const allowed=[env.ALLOWED_ORIGIN,'http://localhost:8788','http://127.0.0.1:8788'].filter(Boolean);
    if(request.method==='GET'&&url.pathname==='/api/health')
      return response({ok:true,mode:'lobby-secret-nise-wolf-pita-meter-tower-link-sabotage-rise-bodojan-bodo-battle',version:57,bodoBattleKarappy4:true,bodoBattleMoe7:true,bodoBattleHiddenSupport:true,bodoBattle:true,bodoBattleRandom:true,bodoBattleV2:true,bodoBattleV2Rules:BATTLE_V2_VERSION,bodoBattleV2Balance:BATTLE_V2_BALANCE,bodoBattleV3:true,bodoBattleV3Rules:BATTLE_V3_VERSION,bodoBattleV4:true,bodoBattleV4Rules:BATTLE_V4_VERSION,bodojanSpectator:true,bodojanRoleSwap:true,bodojanLobbyObserver:true,bodojanDX:true,bodojanDXRules:1,bodojanDXCallRules:2,bodojanTempo:800,bodojanNegativeBust:true,bodojanRoleRules:3,bodojanPlus:true,bodojanPlusRules:13,bodojanPlusRoleRules:15},200,allowed.includes(origin)?cors(origin):{});
    if(!allowed.includes(origin))return err('許可されていないアクセスです',403);
    const headers=cors(origin),reply=(data,status=200)=>response(data,status,headers);
    if(request.method==='OPTIONS')return new Response(null,{status:204,headers});
    if(url.pathname.startsWith('/api/chapi-guild/'))return routeGuild(request,env,reply,admit);
    if(request.method==='POST'&&url.pathname==='/api/rooms'){
      const body=await readBody(request),name=safeName(body?.name),gameId=body?.gameId||'minna-wa-docchi';
      if(!name||!GAMES.has(gameId))return reply({ok:false,error:'名前かゲームを確認してね'},400);
      if(!validFormation(gameId,body?.formation))return reply({ok:false,error:'編成方法を確認してください'},400);
      if(!await admit(env,request,'create'))return reply({ok:false,error:'作成回数が多すぎます。時間をおいてね'},429);
      for(let i=0;i<12;i++){
        const code=randomCode(),obj=env.ROOMS.get(env.ROOMS.idFromName('room:'+code));
        const r=await obj.fetch(new Request('https://internal/create',{method:'POST',
          body:JSON.stringify({code,name,gameId,icon:ICONS.has(body.icon)?body.icon:'🎮',spectator:body.spectator===true,lobbyRoles:body.lobbyRoles===true,...(isBattleV4Id(gameId)?{formation:formationValue(body.formation)}:{})})}));
        if(r.status===409)continue;
        return reply(await r.json(),r.status);
      }
      return reply({ok:false,error:'部屋を作成できませんでした'},503);
    }
    const path=url.pathname.match(/^\/api\/rooms\/([0-9]{4}|[A-Z2-9]{8})\/(join|ws|exit)$/);
    if(!path||!CODE.test(path[1]))return reply({ok:false,error:'部屋が見つかりません'},404);
    const [,code,action]=path,obj=env.ROOMS.get(env.ROOMS.idFromName('room:'+code));
    if(action==='join'&&request.method==='POST'){
      const body=await readBody(request),name=safeName(body?.name);
      if(!name)return reply({ok:false,error:'名前を入力してね'},400);
      if(!await admit(env,request,'join'))return reply({ok:false,error:'参加操作が多すぎます'},429);
      const r=await obj.fetch(new Request('https://internal/join',{method:'POST',
        body:JSON.stringify({name,icon:ICONS.has(body.icon)?body.icon:'🎮',spectator:body.spectator===true,expectedGameId:typeof body.expectedGameId==='string'?body.expectedGameId:null,currentBodoBattleOnly:body.currentBodoBattleOnly===true,supportsFormation:body.supportsFormation===true})}));
      return reply(await r.json(),r.status);
    }
    if(action==='exit'&&request.method==='POST'){
      const body=await readBody(request);
      if(!TOKEN.test(body?.token)||!['leave','stop'].includes(body.mode))
        return reply({ok:false,error:'退出情報を確認してね'},400);
      const r=await obj.fetch(new Request('https://internal/exit',{method:'POST',
        body:JSON.stringify({token:body.token,mode:body.mode})}));
      return reply(await r.json(),r.status);
    }
    if(action==='ws'&&request.method==='GET'){
      if(request.headers.get('Upgrade')?.toLowerCase()!=='websocket')return reply({ok:false,error:'WebSocketが必要です'},426);
      const token=url.searchParams.get('token')||'';
      if(!TOKEN.test(token))return reply({ok:false,error:'接続情報が無効です'},401);
      return obj.fetch(new Request('https://internal/ws',{headers:{Upgrade:'websocket','X-Room-Token':token}}));
    }
    return reply({ok:false,error:'対応していない操作です'},404);
  }
};
export class OnlineRoom{
  constructor(ctx,env){
    this.ctx=ctx;this.env=env;this.room=null;
    this.linkTimer=null;this.linkLastTime=0;this.linkLastBroadcast=0;this.linkLastPersist=0;this.linkPersistPromise=null;
    ctx.blockConcurrencyWhile(async()=>{this.room=await ctx.storage.get('room')||null;this.startLinkLoop()});
  }
  startLinkLoop(){
    if(this.linkTimer||!this.room?.link||
      !['countdown','playing'].includes(this.room.link.stage))return;
    if(this.snapshot().members.length!==2||!this.snapshot().members.every(m=>m.connected))return;
    this.linkLastTime=Date.now();this.linkLastBroadcast=0;this.linkLastPersist=Date.now();
    this.linkTimer=setInterval(()=>{
      if(!this.room?.link){this.stopLinkLoop();return}
      const members=this.snapshot().members;
      if(members.length!==2||!members.every(m=>m.connected)){
        if(interruptLink(this.room.link))
          void this.ctx.storage.put('room',this.room).then(()=>this.broadcast()).catch(()=>{});
        this.stopLinkLoop();return;
      }
      const now=Date.now(),elapsed=Math.min(200,Math.max(0,now-this.linkLastTime));
      this.linkLastTime=now;advanceLink(this.room.link,elapsed);
      if(now-this.linkLastBroadcast>=100||this.room.link.stage==='finished'){
        this.linkLastBroadcast=now;this.broadcast();
      }
      if(now-this.linkLastPersist>=2000||this.room.link.stage==='finished'){
        this.linkLastPersist=now;
        if(!this.linkPersistPromise)
          this.linkPersistPromise=this.ctx.storage.put('room',this.room)
            .catch(()=>{}).finally(()=>{this.linkPersistPromise=null});
      }
      if(this.room.link.stage==='finished')this.stopLinkLoop();
    },50);
  }
  stopLinkLoop(){if(this.linkTimer){clearInterval(this.linkTimer);this.linkTimer=null}}
  async fetch(request){
    const path=new URL(request.url).pathname;
    if(path.startsWith('/chapi-guild/'))return guildRoomRequest(this.ctx,request);
    if(path==='/limit')return this.limit(request);
    if(path==='/create')return this.create(request);
    if(path==='/join')return this.join(request);
    if(path==='/ws')return this.connect(request);
    if(path==='/exit')return this.exitRoom(request);
    return err('not found',404);
  }
  async limit(request){
    const {kind}=await request.json();
    if(!['create','join'].includes(kind))return err('bad input');
    const now=Date.now(),period=kind==='create'?60000:600000,max=kind==='create'?60:40;
    const items=(await this.ctx.storage.get(kind)||[]).filter(t=>t>now-period);
    if(items.length>=max)return err('rate limited',429);
    items.push(now);await this.ctx.storage.put(kind,items);
    await this.ctx.storage.setAlarm(now+3600000);
    return response({ok:true});
  }
  active(){return this.room&&this.room.expiresAt>Date.now()}
  async create(request){
    if(this.active())return err('room exists',409);
    const {code,name,gameId,icon,spectator,lobbyRoles,formation}=await request.json();
    if(!validFormation(gameId,formation))return err('編成方法を確認してください',400);
    if(lobbyRoles===true&&spectator===true)return err('入室後にホストが神視点を設定してください',400);
    if(spectator===true&&!isBodo(gameId))return err('神視点はボド雀シリーズ専用です',400);
    if(!CODE.test(code)||!safeName(name)||!GAMES.has(gameId))return err('bad input');
    const token=randomToken(),id=crypto.randomUUID(),now=Date.now();
    this.room={code,gameId,hostId:id,createdAt:now,expiresAt:now+TTL,...(isBattleV4Id(gameId)?{formation:formationValue(formation)}:{}),...(lobbyRoles===true?{lobbyRoles:true}:{}),
      members:[{id,name:safeName(name),icon:ICONS.has(icon)?icon:'🎮',ready:false,...(spectator===true?{spectator:true}:{}),tokenHash:await digest(token)}]};
    await this.ctx.storage.put('room',this.room);
    await this.ctx.storage.setAlarm(this.room.expiresAt);
    return response({ok:true,code,id,token,room:view(this.room)},201);
  }
  async join(request){
    if(!this.active())return err('部屋が見つからないか期限切れです',404);
    const {name,icon,spectator,expectedGameId,currentBodoBattleOnly,supportsFormation}=await request.json(),spectating=spectator===true;
    if(!safeName(name))return err('名前が必要です',400);
    // Complete asynchronous token hashing before checking seat capacity, so
    // simultaneous joins cannot pass a stale seat count across an await.
    const token=randomToken(),id=crypto.randomUUID(),tokenHash=await digest(token);
    if(!this.active())return err('部屋が見つからないか期限切れです',404);
    if(currentBodoBattleOnly===true&&isBattle(this.room.gameId)&&this.room.gameId!==BATTLE_V4_STANDARD)return err('旧仕様のボドバトには新しく参加できません。最新のボドバトで部屋を作ってください。',409);
    if(isBattleV4(this.room)&&battleFormation(this.room)==='random'&&supportsFormation!==true)return err('ランダム編成に参加するには画面を再読み込みしてください',409);
    if(isBattleV4(this.room)&&expectedGameId!==this.room.gameId)return response({ok:false,requiresModeConfirm:true,gameId:this.room.gameId,error:'新ルールのモードを確認してから参加してください'},409);
    if(isBodo(this.room.gameId)&&this.room.members.length>=BODO_MAX+BODO_SPECTATOR_MAX)return err('部屋は5人までです（対局4人・神視点1人）',409);
    if(spectating){
      if(this.room.lobbyRoles)return err('入室後にホストが神視点を設定してください',409);
      if(!isBodo(this.room.gameId))return err('神視点はボド雀シリーズ専用です',409);
      if(observers(this.room).length>=BODO_SPECTATOR_MAX)return err('神視点は1人まで参加できます',409);
    }else{
      if(this.room.secret||this.room.nise||this.room.wolf||this.room.pita||this.room.meter||this.room.tower||this.room.link||this.room.sabotage||this.room.rise||this.room.bodojan||this.room.bodoBattle)return err(isBodo(this.room.gameId)?'ゲーム中は新しく対局参加できません。神視点での参加又は終了後に試してね':'ゲーム中は新しく参加できません。終了後に試してね',409);
      if(this.room.gameId==='link-burst'&&this.room.members.length>=2)return err('リンクバースト！は2人専用です',409);
      if(isBattle(this.room.gameId)&&this.room.members.length>=2)return err('ボドバトは2人専用です',409);
      if(this.room.gameId===RISE_ID&&this.room.members.length>=RISE_MAX_PLAYERS)return err('出世競争は6人までだよ',409);
      if(isBodo(this.room.gameId)&&!this.room.lobbyRoles&&activeMembers(this.room).length>=BODO_MAX)return err('対局席は4人まで。神視点で参加できます',409);
      if(this.room.members.length>=MAX)return err('満員です',409);
    }
    this.room.members.push({id,name:safeName(name),icon:ICONS.has(icon)?icon:'🎮',ready:false,...(spectating?{spectator:true}:{}),tokenHash});
    if(!spectating)this.room.sabotageRoleSettings=null;
    await this.ctx.storage.put('room',this.room);this.broadcast(spectating);
    return response({ok:true,code:this.room.code,id,token,room:view(this.room)},201);
  }
  sockets(){return this.ctx.getWebSockets()}
  snapshot(){
    const connected=new Set(this.sockets().map(s=>s.deserializeAttachment()?.id).filter(Boolean));
    const room=view(this.room);
    room.members=room.members.map(m=>({...m,connected:connected.has(m.id)}));
    if(room.spectators)room.spectators=room.spectators.map(m=>({...m,connected:connected.has(m.id)}));
    const players=activeMembers(room);
    room.allReady=players.length>=2&&(!isBattle(room.gameId)||players.length===2)&&(!isBodo(room.gameId)||players.length<=BODO_MAX)&&players.every(m=>m.ready&&m.connected);
    if(isBodo(room.gameId))room.allActiveConnected=players.every(m=>m.connected);
    return room;
  }
  send(ws,data){try{ws.send(JSON.stringify(data))}catch{}}
  broadcast(cvOnly=false){
    if(!this.room)return;
    const room=this.snapshot();
    for(const ws of this.sockets()){
      const id=ws.deserializeAttachment()?.id;
      this.send(ws,{type:'room',...(cvOnly?{cvOnly:true}:{}),room:{...room,nise:niseView(this.room,id),wolf:wolfView(this.room,id),pita:pitaView(this.room,id),meter:meterView(this.room,id),tower:towerView(this.room,id),link:linkView(this.room,id),sabotage:sabotageView(this.room.sabotage,id),bodojan:bodojanRoomView(this.room,id),bodoBattle:battleRoomView(this.room,id)},voted:!!this.room.secret?.votes?.[id],
        myChoice:this.room.secret?.mode==='battle'&&this.room.secret?.stage==='voting'?
          (this.room.secret.votes?.[id]||null):null,
        predicted:!!this.room.secret?.predictions?.[id]});
    }
  }
  async scheduleBodojanAlarm(){
    if(!isBodo(this.room?.gameId))return;
    const deadline=this.room.bodojan?.deadline;
    await this.ctx.storage.setAlarm(Math.min(this.room.expiresAt,deadline??this.room.expiresAt));
  }
  // The lobby snapshot is authoritative. An explicit closing handshake
  // also wakes clients whose previous match socket missed that last frame.
  closeEndedBoardSockets(sockets){
    for(const ws of sockets)try{ws.close(4004,'match-ended')}catch{}
  }
  async saveAndBroadcast(){
    await this.ctx.storage.put('room',this.room);
    await this.scheduleBodojanAlarm();
    this.broadcast();
  }
  finishVotingIfReady(){
    const g=this.room?.secret;
    if(!g||g.stage!=='voting'||Object.keys(g.votes).length!==this.room.members.length)return;
    if(g.mode==='battle'&&Object.keys(g.predictions||{}).length!==this.room.members.length)return;
    g.counts={a:Object.values(g.votes).filter(v=>v==='a').length,
      b:Object.values(g.votes).filter(v=>v==='b').length};
    if(g.mode==='battle'){
      const tie=g.counts.a===g.counts.b,majority=tie?null:(g.counts.a>g.counts.b?'a':'b');
      const players=this.room.members.map(m=>{
        const answer=g.votes[m.id],prediction=g.predictions[m.id];
        const actual=answer===majority?'majority':'minority';
        const gain=!tie&&prediction===actual?1:0;
        g.scores[m.id]=(g.scores[m.id]||0)+gain;
        return {id:m.id,name:m.name,icon:m.icon,answer,prediction,gain,score:g.scores[m.id]};
      });
      g.battleResult={tie,majority,players};
      g.predictions={};
    }
    g.answeredCount=this.room.members.length;
    g.votes={};
    // Do not expose the count, predictions, answer identities or scores until host reveal.
    g.stage='allAnswered';
  }
  startSecret(){
    this.room.secret={
      stage:'setup',mode:null,round:0,settings:{roundCount:DEFAULT_ROUNDS,
        categories:[...DEFAULT_CATEGORIES],includeCustom:true},
      customQuestions:[],roundQuestions:[],votes:{},predictions:{},counts:null,answeredCount:0,
      scores:{},battleResult:null
    };
  }
  beginSecret(){
    const g=this.room.secret;
    if(!['secret','battle'].includes(g.mode))return false;
    const pool=questionsFor(g).filter(q=>g.settings.categories.includes(q.category))
      .concat(g.settings.includeCustom?g.customQuestions:[]);
    if(pool.length<g.settings.roundCount)return false;
    const random=new Uint32Array(pool.length);
    crypto.getRandomValues(random);
    const shuffled=pool.map((_,i)=>i);
    shuffled.sort((a,b)=>random[a]-random[b]);
    g.roundQuestions=shuffled.slice(0,g.settings.roundCount).map(i=>pool[i]);
    g.stage='preview';g.round=0;g.skippedKeys=[];g.votes={};g.predictions={};
    g.scores=Object.fromEntries(this.room.members.map(m=>[m.id,0]));
    g.battleResult=null;g.counts=null;g.answeredCount=0;
    return true;
  }
  async exitRoom(request){
    if(!this.active())return err('部屋が見つからないか期限切れです',404);
    const body=await readBody(request);
    if(!TOKEN.test(body?.token)||!['stop','leave'].includes(body.mode))return err('無効な退出操作です',400);
    const hash=await digest(body.token);
    const me=this.room.members.find(m=>m.tokenHash===hash);
    if(!me)return err('参加情報が無効です',401);
    if(body.mode==='stop'){
      if(me.id!==this.room.hostId)return err('対戦の終了はホスト専用です',403);
      const ended=this.room.bodojan?this.sockets().slice():[];
      this.stopLinkLoop();
      for(const phase of ['secret','nise','wolf','pita','meter','tower','link','sabotage','rise','bodojan','bodoBattle'])this.room[phase]=null;
      for(const member of this.room.members)member.ready=false;
      await this.saveAndBroadcast();this.closeEndedBoardSockets(ended);
      return response({ok:true,mode:'stop'});
    }
    await this.removeMember(me.id);
    return response({ok:true,mode:'leave'});
  }
  async connect(request){
    if(!this.active())return err('部屋が見つからないか期限切れです',404);
    const token=request.headers.get('X-Room-Token')||'';
    const hash=TOKEN.test(token)?await digest(token):'';
    const player=this.room.members.find(m=>m.tokenHash===hash);
    if(!player)return err('接続情報が無効です',401);
    for(const old of this.sockets())if(old.deserializeAttachment()?.id===player.id)try{old.close(4001,'reconnected')}catch{}
    if(!isObserver(player)&&this.room.bodojan&&bodoEngine(this.room).advance(this.room.bodojan)){await this.ctx.storage.put('room',this.room);await this.scheduleBodojanAlarm()}
    const [client,server]=Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({id:player.id,...(isObserver(player)?{spectator:true}:{})});
    this.send(server,{type:'welcome',selfId:player.id,room:{...this.snapshot(),nise:niseView(this.room,player.id),wolf:wolfView(this.room,player.id),pita:pitaView(this.room,player.id),meter:meterView(this.room,player.id),tower:towerView(this.room,player.id),link:linkView(this.room,player.id),sabotage:sabotageView(this.room.sabotage,player.id),bodojan:bodojanRoomView(this.room,player.id),bodoBattle:battleRoomView(this.room,player.id)},
      voted:!!this.room.secret?.votes?.[player.id],
      myChoice:this.room.secret?.mode==='battle'&&this.room.secret?.stage==='voting'?
        (this.room.secret.votes?.[player.id]||null):null,
      predicted:!!this.room.secret?.predictions?.[player.id]});
    this.broadcast(isObserver(player));
    this.startLinkLoop();
    return new Response(null,{status:101,webSocket:client});
  }
  async webSocketMessage(ws,message){
    if(!this.active())return void ws.close(4000,'expired');
    if(typeof message!=='string'||message.length>512)return;
    let data;try{data=JSON.parse(message)}catch{return}
    if(!data||typeof data!=='object')return;
    const id=ws.deserializeAttachment()?.id,player=this.room.members.find(m=>m.id===id);
    if(this.room?.link)this.startLinkLoop();
    if(!player)return void ws.close(4003,'unauthorized');
    if(data.type==='bodojan-lobby-observer'){
      if(id!==this.room.hostId||!isBodo(this.room.gameId)||this.snapshot().phase!=='lobby')return;
      const target=data.observerId===null?null:this.room.members.find(m=>m.id===data.observerId);
      if(data.observerId!==null&&!target){this.send(ws,{type:'error',error:'参加者を確認してください'});return}
      if((observers(this.room)[0]?.id||null)===(target?.id||null))return;
      if(target&&!this.sockets().some(s=>s.deserializeAttachment()?.id===target.id)){
        this.send(ws,{type:'error',error:'神視点にする人の接続を待ってください'});return;
      }
      for(const member of this.room.members){
        if(member===target)member.spectator=true;else delete member.spectator;
        member.ready=false;
      }
      for(const s of this.sockets()){
        const m=this.room.members.find(m=>m.id===s.deserializeAttachment()?.id);
        if(m)s.serializeAttachment?.({id:m.id,...(isObserver(m)?{spectator:true}:{})});
      }
      await this.saveAndBroadcast();return;
    }
    if(data.type==='bodojan-role-swap'){
      if(id!==this.room.hostId)return;
      const connected=new Set(this.sockets().map(s=>s.deserializeAttachment()?.id));
      const error=swapBodojanRole(this.room,data,connected);
      if(error){this.send(ws,{type:'error',error});return}
      for(const s of this.sockets()){
        const m=this.room.members.find(m=>m.id===s.deserializeAttachment()?.id);
        if(m)s.serializeAttachment?.({id:m.id,...(isObserver(m)?{spectator:true}:{})});
      }
      await this.saveAndBroadcast();return
    }
    // Observer authority is determined by the authenticated membership.
    if(isObserver(player)){
      if(data.type==='leave')return this.removeMember(id);
      if(id!==this.room.hostId||!['game','bodojan-start','bodojan-action','room-stop','remove'].includes(data.type))return;
      if(data.type==='bodojan-action'&&!BODO_ADMIN_ACTIONS.has(data.action))return;
    }
    if(data.type==='ready'){
      if(this.room.secret||this.room.nise||this.room.wolf||this.room.pita||this.room.meter||this.room.tower||this.room.link||this.room.sabotage||this.room.rise||this.room.bodojan||this.room.bodoBattle||typeof data.ready!=='boolean')return;
      player.ready=data.ready;await this.ctx.storage.put('room',this.room);this.broadcast();return;
    }
    if(data.type==='game'){
      if(this.room.secret||this.room.nise||this.room.wolf||this.room.pita||this.room.meter||this.room.tower||this.room.link||this.room.sabotage||this.room.rise||this.room.bodojan||this.room.bodoBattle||this.room.hostId!==id||!GAMES.has(data.gameId))return;
      if(!isBodo(data.gameId)&&observers(this.room).length){
        this.send(ws,{type:'error',error:'神視点の参加者が退出してから別のゲームを選んでね'});return;
      }
      if((isBattleV4(this.room)||isBattleV4Id(data.gameId))&&data.gameId!==this.room.gameId){this.send(ws,{type:'error',error:'ボドバトのモードは部屋作成時に確定します。変更には新しい部屋を作ってください'});return;}
      if(data.gameId==='link-burst'&&this.room.members.length!==2)return;
      if(isBattle(data.gameId)&&this.room.members.length>2){this.send(ws,{type:'error',error:'ボドバトは2人専用です'});return;}
      if(data.gameId===RISE_ID&&this.room.members.length>RISE_MAX_PLAYERS)return;
      if(isBodo(data.gameId)&&(this.room.lobbyRoles?this.room.members.length>BODO_MAX+BODO_SPECTATOR_MAX:activeMembers(this.room).length>BODO_MAX))return;
      this.room.gameId=data.gameId;
      this.room.sabotageRoleSettings=null;
      for(const m of this.room.members)m.ready=false;
      await this.ctx.storage.put('room',this.room);this.broadcast();return;
    }
    if(data.type==='bodojan-start'){
      if(!isBodo(this.room.gameId)||this.room.bodojan||id!==this.room.hostId||
         activeMembers(this.room).length<2||activeMembers(this.room).length>BODO_MAX||!this.snapshot().allReady)return;
      this.room.bodojan=bodoEngine(this.room).create(activeMembers(this.room),isObserver(player)?activeMembers(this.room)[0].id:this.room.hostId);
      await this.saveAndBroadcast();return;
    }
    if(data.type==='bodojan-action'){
      if(!this.room.bodojan)return;
      const g=this.room.bodojan,now=Date.now(),engine=bodoEngine(this.room);
      const admin=BODO_ADMIN_ACTIONS.has(data.action);
      // Engine host may be an active-seat proxy, not the actual room host.
      // Gate admin actions before advance or dispatch; observers can only
      // invoke the explicit host management whitelist.
      if(admin&&id!==this.room.hostId)return;
      const actorId=isObserver(player)?g.hostId:id;
      if(isObserver(player)){
        if(!admin||data.stamp!==g.stamp)return;
        if(data.action==='begin'||data.action==='rematch'){
          const ready=key=>g.players.every(q=>q.cpu||q[key]===true);
          // Some legacy engines treat the calling seat as implicitly
          // capable; a spectator isn't that seat. Never forge capability.
          if(this.room.gameId===BODO_PLUS_ID)data={...data,
            aka:data.aka===true&&ready('akaReady'),
            tsuuiisou:data.tsuuiisou===true&&ready('tsuuiisouReady'),
            honorUnified:data.honorUnified===true&&ready('honorUnifiedReady')};
          if(this.room.gameId===BODO_DX_ID&&data.dx===true&&!ready('dxReady')){
            this.send(ws,{type:'error',error:'対局者全員の準備ができるまでお待ちください'});return;
          }
        }
      }
      // A CV edit can arrive while another player owns a decision or the
      // alarm is due. It must not advance gameplay, change a deadline or
      // acknowledge a pending discard. The normal alarm remains scheduled.
      if(data.action==='cv'){
        const before=JSON.stringify(g.players.map(p=>[p.cv,p.akaReady,p.tsuuiisouReady,p.honorUnifiedReady,p.dxReady]));
        if(engine.action(g,id,data,now)&&before!==JSON.stringify(g.players.map(p=>[p.cv,p.akaReady,p.tsuuiisouReady,p.honorUnifiedReady,p.dxReady]))){
          await this.ctx.storage.put('room',this.room);this.broadcast(true);
        }
        return;
      }
      const advanced=engine.advance(g,now);
      const changed=engine.action(g,actorId,data,now,activeMembers(this.snapshot()).every(m=>m.connected));
      if(advanced||changed)await this.saveAndBroadcast();
      else this.send(ws,{type:'error',error:'現在の操作はできません。対局状況を確認してね。'});
      return;
    }
    if(data.type==='bodo-battle-start'){
      if(!isBattle(this.room.gameId)||this.room.bodoBattle||id!==this.room.hostId||this.room.members.length!==2||!this.snapshot().allReady)return;
      if(isBattleV4(this.room)&&(data.ruleVersion!==BATTLE_V4_VERSION||data.format!==battleFormat(this.room.gameId)||formationValue(data.formation)!==battleFormation(this.room))){this.send(ws,{type:'error',error:'新ルールのロビーへ再読み込みしてください'});return;}
      this.room.bodoBattle={game:battleEngine(this.room).create(isBattleV4(this.room)?{moeAbilityVersion:data.moeAbilityVersion===2?2:1,karappyAbilityVersion:data.karappyAbilityVersion===2?2:1}:undefined),matchId:crypto.randomUUID(),rematchReady:[false,false]};
      await this.saveAndBroadcast();return;
    }
    if(data.type==='bodo-battle-action'||data.type==='bodo-battle-rematch'){
      const b=this.room.bodoBattle,seat=this.room.members.findIndex(m=>m.id===id);
      if(!isBattle(this.room.gameId)||!b||seat<0||seat>1||this.room.members.length!==2)return;
      if(data.matchId!==b.matchId){this.send(ws,{type:'error',error:'対戦情報が変わりました。画面を確認してね。'});return;}
      const g=b.game,engine=battleEngine(this.room),v2=isBattleV2(this.room),v3=isBattleV3(this.room),v4=isBattleV4(this.room);
      if((v2||v3||v4)&&g.ruleVersion!==engine.version)return;
      if(v4&&((g.moeAbilityVersion===2&&data.moeAbilityVersion!==2)||(g.karappyAbilityVersion===2&&data.karappyAbilityVersion!==2))){this.send(ws,{type:'error',error:'新ルールの画面へ再読み込みしてください'});return;}
      if(v4&&(g.format!==battleFormat(this.room.gameId)||data.ruleVersion!==BATTLE_V4_VERSION||data.format!==g.format||formationValue(g.formation)!==battleFormation(this.room)||formationValue(data.formation)!==battleFormation(this.room))){this.send(ws,{type:'error',error:'対戦モードが異なります。最新画面を確認してください'});return;}
      if(v3&&data.ruleVersion!==BATTLE_V3_VERSION){this.send(ws,{type:'error',error:'新ルールの画面へ再読み込みしてください'});return;}
      if(data.type==='bodo-battle-rematch'){
        if(g.phase!=='end'||b.rematchReady[seat])return;
        b.rematchReady[seat]=true;
        if(b.rematchReady.every(Boolean))this.room.bodoBattle={game:engine.create({first:1-g.draftFirst,...(v4?{moeAbilityVersion:g.moeAbilityVersion===2?2:1,karappyAbilityVersion:g.karappyAbilityVersion===2?2:1}:{})}),matchId:crypto.randomUUID(),rematchReady:[false,false]};
        await this.saveAndBroadcast();return;
      }
      const a=data.action;
      const validPhase=g.phase==='draft'||g.phase==='battle'||((v2||v3||v4)&&g.phase==='support');
      const turn=g.phase==='draft'?g.draftIndex:g.phase==='support'?0:g.round;
      // New rules are isolated by gameId. Keep legacy packets and engine unchanged;
      // v2 accepts only the explicitly supported fields, never browser-computed scores.
      const expected=g.phase==='draft'?'draft':g.phase==='support'?'support':'play';
      const safeAction=a&&typeof a==='object'?((v3||v4)&&expected==='support'?{type:a.type,supports:a.supports}:(v3||v4)&&expected==='play'?{type:a.type,card:a.card,support:a.support}:expected==='support'?{type:a.type,support:a.support}:v2&&expected==='play'?{type:a.type,card:a.card,useSupport:a.useSupport}:{type:a.type,card:a.card}):null;
      if(!validPhase||data.phase!==g.phase||data.turn!==turn||!safeAction||safeAction.type!==expected||
         ((v3||v4)&&expected==='play'&&safeAction.support!==null&&typeof safeAction.support!=='string')||(v2&&expected==='play'&&typeof safeAction.useSupport!=='boolean')||!engine.apply(g,seat,safeAction)){
        this.send(ws,{type:'error',error:'現在はその操作ができません。最新の画面を確認してね。'});return;
      }
      await this.saveAndBroadcast();return;
    }
    if(data.type==='rise-start'){
      if(this.room.gameId!==RISE_ID||this.room.rise||id!==this.room.hostId||
         this.room.members.length<2||this.room.members.length>RISE_MAX_PLAYERS||
         !this.snapshot().allReady)return;
      // The shared lobby already verifies that each participant is connected and ready.
      this.room.rise=createRise(this.room.members);
      await this.saveAndBroadcast();return;
    }
    if(data.type==='rise-action'){
      if(!this.room.rise||!data.action||typeof data.action!=='object')return;
      // State is never accepted from clients: only turn-owner, costs and exact operations.
      if(riseAction(this.room.rise,id,data.action))await this.saveAndBroadcast();
      return;
    }
    if(data.type==='sabotage-settings'){
      if(id!==this.room.hostId||this.room.gameId!=='sabotage'||this.room.members.length<4||
         this.room.members.length>10||this.room.sabotage||this.room.secret||this.room.nise||
         this.room.wolf||this.room.pita||this.room.meter||this.room.tower||this.room.link)return;
      let cfg;try{cfg=sabotageValidateSettings(this.room.members.length,data.settings)}catch{return}
      this.room.sabotageRoleSettings={n:this.room.members.length,...cfg};
      for(const m of this.room.members)m.ready=false;
      await this.saveAndBroadcast();return;
    }
    if(data.type==='sabotage-start'){
      if(this.room.sabotage||this.room.link||this.room.tower||this.room.meter||this.room.pita||
         this.room.wolf||this.room.nise||this.room.secret||this.room.gameId!=='sabotage'||
         id!==this.room.hostId||this.room.members.length<4||this.room.members.length>10||!this.snapshot().allReady)return;
      this.room.sabotage=createSabotage(this.room.members,sabotageRoomSettings(this.room));
      await this.saveAndBroadcast();return;
    }
    if(data.type==='sabotage-stop'){
      if(!this.room.sabotage||id!==this.room.hostId)return;
      this.room.sabotage=null;
      for(const member of this.room.members)member.ready=false;
      await this.saveAndBroadcast();return;
    }
    if(data.type?.startsWith('sabotage-')){
      const g=this.room.sabotage;if(!g)return;
      if(data.type==='sabotage-next'&&id!==this.room.hostId)return;
      if(sabotageAction(g,id,data))await this.saveAndBroadcast();
      return;
    }
    if(data.type==='nise-stop'){
      if(!this.room.nise||id!==this.room.hostId)return;
      this.room.nise=null;
      for(const member of this.room.members)member.ready=false;
      await this.saveAndBroadcast();return;
    }
    if(data.type==='nise-start'){
      if(this.room.nise||this.room.secret||this.room.wolf||this.room.pita||this.room.meter||this.room.tower||this.room.link||this.room.hostId!==id||this.room.gameId!=='nise-transfer-student'||
         this.room.members.length<3||!this.snapshot().allReady)return;
      this.room.nise=createNise(this.room);
      await this.saveAndBroadcast();return;
    }
    if(data.type?.startsWith('nise-')){
      if(!this.room.nise)return;
      if(niseAction(this.room,id,data))await this.saveAndBroadcast();
      return;
    }
    if(data.type==='wolf-start'){
      if(this.room.wolf||this.room.nise||this.room.secret||this.room.pita||this.room.meter||this.room.tower||this.room.link||id!==this.room.hostId||
         this.room.gameId!=='word-wolf'||this.room.members.length<3||!this.snapshot().allReady)return;
      this.room.wolf=createWolf(this.room);await this.saveAndBroadcast();return;
    }
    if(data.type==='wolf-stop'){
      if(!this.room.wolf||id!==this.room.hostId)return;
      this.room.wolf=null;
      for(const member of this.room.members)member.ready=false;
      await this.saveAndBroadcast();return;
    }
    if(data.type?.startsWith('wolf-')){
      if(this.room.wolf&&wolfAction(this.room,id,data))await this.saveAndBroadcast();
      return;
    }
    if(data.type==='link-start'){
      if(this.room.link||this.room.tower||this.room.meter||this.room.secret||this.room.nise||
        this.room.wolf||this.room.pita||id!==this.room.hostId||
        this.room.gameId!=='link-burst'||this.room.members.length!==2||!this.snapshot().allReady)return;
      this.room.link=createLink(this.room);await this.saveAndBroadcast();return;
    }
    if(data.type==='link-stop'){
      if(!this.room.link||id!==this.room.hostId)return;
      this.stopLinkLoop();this.room.link=null;
      for(const member of this.room.members)member.ready=false;
      await this.saveAndBroadcast();return;
    }
    if(data.type?.startsWith('link-')){
      if(!this.room.link)return;
      if((data.type==='link-begin'||data.type==='link-resume')&&
        !this.snapshot().members.every(m=>m.connected))return;
      if(linkAction(this.room,id,data)){
        if(data.type==='link-control')this.broadcast();
        else{await this.saveAndBroadcast();this.startLinkLoop()}
      }
      return;
    }
    if(data.type==='tower-start'){
      if(this.room.tower||this.room.meter||this.room.secret||this.room.nise||this.room.wolf||this.room.pita||this.room.link||
         id!==this.room.hostId||this.room.gameId!=='kyokasho-tower'||
         this.room.members.length<2||this.room.members.length>6||!this.snapshot().allReady)return;
      this.room.tower=createTower(this.room);await this.saveAndBroadcast();return;
    }
    if(data.type==='tower-stop'){
      if(!this.room.tower||id!==this.room.hostId)return;
      this.room.tower=null;
      for(const member of this.room.members)member.ready=false;
      await this.saveAndBroadcast();return;
    }
    if(data.type?.startsWith('tower-')){
      if(this.room.tower&&towerAction(this.room,id,data))await this.saveAndBroadcast();
      return;
    }
    if(data.type==='meter-start'){
      if(this.room.meter||this.room.secret||this.room.nise||this.room.wolf||this.room.pita||this.room.tower||this.room.link||
         id!==this.room.hostId||this.room.gameId!=='kankaku-meter'||
         this.room.members.length<2||!this.snapshot().allReady)return;
      this.room.meter=createMeter(this.room);await this.saveAndBroadcast();return;
    }
    if(data.type==='meter-stop'){
      if(!this.room.meter||id!==this.room.hostId)return;
      this.room.meter=null;
      for(const member of this.room.members)member.ready=false;
      await this.saveAndBroadcast();return;
    }
    if(data.type?.startsWith('meter-')){
      if(this.room.meter&&meterAction(this.room,id,data))await this.saveAndBroadcast();
      return;
    }
    if(data.type==='pita-start'){
      if(this.room.pita||this.room.secret||this.room.nise||this.room.wolf||this.room.meter||this.room.tower||this.room.link||
         id!==this.room.hostId||this.room.gameId!=='pitadome-challenge'||
         this.room.members.length<2||!this.snapshot().allReady)return;
      this.room.pita=createPita(this.room);await this.saveAndBroadcast();return;
    }
    if(data.type==='pita-stop-game'){
      if(!this.room.pita||id!==this.room.hostId)return;
      this.room.pita=null;
      for(const member of this.room.members)member.ready=false;
      await this.saveAndBroadcast();return;
    }
    if(data.type?.startsWith('pita-')){
      if(this.room.pita&&pitaAction(this.room,id,data))await this.saveAndBroadcast();
      return;
    }
    if(data.type==='secret-start'){
      if(this.room.secret||this.room.nise||this.room.wolf||this.room.pita||this.room.meter||this.room.tower||this.room.link||this.room.hostId!==id||this.room.gameId!=='minna-wa-docchi'||!this.snapshot().allReady)return;
      this.startSecret();
      await this.saveAndBroadcast();return;
    }
    if(data.type==='secret-mode'){
      const g=this.room.secret;
      if(!g||g.stage!=='setup'||id!==this.room.hostId||
         ![null,'secret','battle'].includes(data.mode))return;
      g.mode=data.mode;
      g.settings.categories=defaultCategoriesFor(g.mode);
      if(g.mode===null)g.settings.includeCustom=false;
      await this.saveAndBroadcast();return;
    }
    if(data.type==='secret-config'){
      const g=this.room.secret;
      if(!g||g.stage!=='setup'||id!==this.room.hostId||!g.mode)return;
      const categories=data.categories,valid=categoriesFor(g);
      if(!Array.isArray(categories)||categories.length>valid.length||
         categories.some(c=>typeof c!=='string'||!valid.includes(c))||
         !ROUND_OPTIONS.includes(data.roundCount)||typeof data.includeCustom!=='boolean')return;
      g.settings={roundCount:data.roundCount,categories:[...new Set(categories)],includeCustom:data.includeCustom};
      await this.saveAndBroadcast();return;
    }
    if(data.type==='secret-custom-add'){
      const g=this.room.secret;
      if(!g||g.stage!=='setup'||id!==this.room.hostId||g.customQuestions.length>=20)return;
      const q=cleanQuestion(data.question);if(!q)return;
      if(g.customQuestions.some(x=>x.q===q.q&&x.a===q.a&&x.b===q.b))return;
      g.customQuestions.push(q);
      await this.saveAndBroadcast();return;
    }
    if(data.type==='secret-custom-delete'){
      const g=this.room.secret;
      if(!g||g.stage!=='setup'||id!==this.room.hostId||
         !Number.isInteger(data.index)||data.index<0||data.index>=g.customQuestions.length)return;
      g.customQuestions.splice(data.index,1);await this.saveAndBroadcast();return;
    }
    if(data.type==='secret-begin'){
      if(!this.room.secret||this.room.secret.stage!=='setup'||id!==this.room.hostId)return;
      if(this.beginSecret())await this.saveAndBroadcast();return;
    }
    if(data.type==='secret-accept-question'){
      const g=this.room.secret;
      if(!g||g.stage!=='preview'||id!==this.room.hostId)return;
      g.stage='voting';g.votes={};g.predictions={};g.counts=null;g.answeredCount=0;
      await this.saveAndBroadcast();return;
    }
    if(data.type==='secret-change-question'){
      const g=this.room.secret;
      if(!g||g.stage!=='preview'||id!==this.room.hostId)return;
      const choices=availablePreviewQuestions(g);
      if(!choices.length)return;
      const current=g.roundQuestions[g.round];
      if(current)g.skippedKeys.push(questionKey(current));
      const random=new Uint32Array(1);
      crypto.getRandomValues(random);
      g.roundQuestions[g.round]=choices[random[0]%choices.length];
      await this.saveAndBroadcast();return;
    }
    if(data.type==='secret-use-question'){
      const g=this.room.secret;
      if(!g||g.stage!=='preview'||id!==this.room.hostId)return;
      const q=cleanQuestion(data.question);if(!q)return;
      // An original question returns everyone to the preview, as in offline mode.
      // Do not auto-reveal a vote or disclose any participant answer.
      g.roundQuestions[g.round]=q;
      await this.saveAndBroadcast();return;
    }
    if(data.type==='secret-vote'){
      const g=this.room.secret;
      if(!g||g.stage!=='voting'||!['a','b'].includes(data.choice)||g.votes[id])return;
      g.votes[id]=data.choice;
      this.finishVotingIfReady();
      await this.saveAndBroadcast();return;
    }
    if(data.type==='battle-predict'){
      const g=this.room.secret;
      if(!g||g.mode!=='battle'||g.stage!=='voting'||
        !g.votes[id]||g.predictions[id]||!['majority','minority'].includes(data.prediction))return;
      g.predictions[id]=data.prediction;
      this.finishVotingIfReady();
      await this.saveAndBroadcast();return;
    }
    if(data.type==='secret-reveal'){
      const g=this.room.secret;
      if(!g||id!==this.room.hostId||g.stage!=='allAnswered')return;
      g.stage='result';await this.saveAndBroadcast();return;
    }
    if(data.type==='secret-next'){
      const g=this.room.secret;
      if(!g||this.room.hostId!==id||g.stage!=='result')return;
      if(g.round+1>=(g.settings?.roundCount||DEFAULT_ROUNDS))g.stage='finished';
      else{g.round++;g.stage='preview';g.votes={};g.predictions={};g.battleResult=null;g.counts=null;g.answeredCount=0}
      await this.saveAndBroadcast();return;
    }
    if(data.type==='secret-stop'){
      if(!this.room.secret||this.room.hostId!==id)return;
      this.room.secret=null;
      for(const member of this.room.members)member.ready=false;
      await this.saveAndBroadcast();return;
    }
    // Every online game accepts the same host-only safe return-to-lobby action.
    // Do not touch memberships: guests can remain in the room and ready up again.
    if(data.type==='room-stop'){
      if(id!==this.room.hostId)return;
      const ended=this.room.bodojan?this.sockets().slice():[];
      this.stopLinkLoop();
      for(const phase of ['secret','nise','wolf','pita','meter','tower','link','sabotage','rise','bodojan','bodoBattle'])
        this.room[phase]=null;
      for(const member of this.room.members)member.ready=false;
      await this.saveAndBroadcast();this.closeEndedBoardSockets(ended);return;
    }
    if(data.type==='remove'){
      if(id!==this.room.hostId||data.memberId===id||typeof data.memberId!=='string')return;
      return this.removeMember(data.memberId);
    }
    if(data.type==='leave')return this.removeMember(id);
  }
  async removeMember(id){
    const removed=this.room?.members.find(m=>m.id===id);
    if(!removed)return;
    this.room.members=this.room.members.filter(m=>m.id!==id);
    if(isObserver(removed)){
      for(const ws of this.sockets())if(ws.deserializeAttachment()?.id===id){
        this.send(ws,{type:'left'});try{ws.close(4002,'left')}catch{}
      }
      // Host authority moves to an active seat when the observing host
      // leaves. Do not stop or regenerate the match.
      const hostLeft=this.room.hostId===id;
      if(hostLeft){
        this.room.hostId=activeMembers(this.room)[0]?.id||null;
        if(this.room.bodojan&&this.room.hostId)this.room.bodojan.hostId=this.room.hostId;
        if(!this.room.hostId){
          this.room=null;await this.ctx.storage.deleteAll();await this.ctx.storage.deleteAlarm();return;
        }
      }
      await this.ctx.storage.put('room',this.room);this.broadcast(!hostLeft);return;
    }
    const ended=this.room.bodojan?this.sockets().filter(ws=>ws.deserializeAttachment()?.id!==id):[];
    this.room.sabotageRoleSettings=null;
    if(this.room.hostId===id)this.room.hostId=activeMembers(this.room)[0]?.id||null;
    if(!activeMembers(this.room).length&&!observers(this.room).some(m=>m.id===this.room.hostId)){
      for(const ws of this.sockets())try{
        if(ws.deserializeAttachment()?.id===id)this.send(ws,{type:'left'});
        ws.close(4000,'empty')
      }catch{}
      this.room=null;await this.ctx.storage.deleteAll();await this.ctx.storage.deleteAlarm();return;
    }
    if(this.room.sabotage){
      this.room.sabotage=null;
      for(const member of this.room.members)member.ready=false;
    }
    if(this.room.bodojan){
      this.room.bodojan=null;
      for(const member of this.room.members)member.ready=false;
    }
    if(this.room.bodoBattle){
      this.room.bodoBattle=null;
      for(const member of this.room.members)member.ready=false;
    }
    if(this.room.rise){
      // Reconcile play order after departure by returning everyone to the lobby.
      this.room.rise=null;
      for(const member of this.room.members)member.ready=false;
    }
    if(this.room.wolf){
      // お題配布・投票中の退出では秘密情報を保持せずロビーへ戻す。
      this.room.wolf=null;
      for(const member of this.room.members)member.ready=false;
    }
    if(this.room.nise){
      // 途中での人数変更は秘密情報と投票の整合性を崩すため、安全にロビーへ戻す。
      this.room.nise=null;
      for(const member of this.room.members)member.ready=false;
    }
    if(this.room.link){
      this.stopLinkLoop();this.room.link=null;
      for(const member of this.room.members)member.ready=false;
    }
    if(this.room.tower){
      // 秘密の手札・配布枚数の整合性を守るため人数が変わったらロビーへ戻す。
      this.room.tower=null;
      for(const member of this.room.members)member.ready=false;
    }
    if(this.room.meter){
      // 数字の秘密と人数・採点の整合性を守るため途中退出時は全員ロビーへ戻す。
      this.room.meter=null;
      for(const member of this.room.members)member.ready=false;
    }
    if(this.room.pita){
      // 対戦途中に人数が変わると全員の同期条件が崩れるため、ロビーへ安全に戻す。
      this.room.pita=null;
      for(const member of this.room.members)member.ready=false;
    }
    if(this.room.secret){
      delete this.room.secret.votes[id];
      if(this.room.secret.predictions)delete this.room.secret.predictions[id];
      if(this.room.secret.scores)delete this.room.secret.scores[id];
      if(this.room.members.length<2){
        this.room.secret=null;
        for(const member of this.room.members)member.ready=false;
      }else this.finishVotingIfReady();
    }
    for(const ws of this.sockets())if(ws.deserializeAttachment()?.id===id){
      this.send(ws,{type:'left'});try{ws.close(4002,'left')}catch{}
    }
    if(!this.room.members.length){
      for(const ws of this.sockets())try{ws.close(4000,'empty')}catch{}
      this.room=null;await this.ctx.storage.deleteAll();await this.ctx.storage.deleteAlarm();
    }else{
      await this.ctx.storage.put('room',this.room);await this.scheduleBodojanAlarm();this.broadcast();this.closeEndedBoardSockets(ended);
    }
  }
  webSocketClose(ws){
    const attachment=ws?.deserializeAttachment();
    const spectatorClosed=attachment?.spectator===true||isObserver(this.room?.members.find(m=>m.id===attachment?.id));
    if(this.room?.link&&this.linkTimer&&!this.snapshot().members.every(m=>m.connected)){
      interruptLink(this.room.link);this.stopLinkLoop();
      void this.ctx.storage.put('room',this.room).catch(()=>{});
    }
    this.broadcast(spectatorClosed);
  }
  webSocketError(ws){this.webSocketClose(ws)}
  async alarm(){
    if(isBodo(this.room?.gameId)&&this.active()){
      if(this.room.bodojan&&bodoEngine(this.room).advance(this.room.bodojan))await this.saveAndBroadcast();
      else await this.scheduleBodojanAlarm();
      return;
    }
    this.stopLinkLoop();
    for(const ws of this.sockets())try{ws.close(4000,'expired')}catch{}
    this.room=null;await this.ctx.storage.deleteAll();
  }
}

