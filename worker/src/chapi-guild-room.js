import {VERSION,AVATARS,createGame,act,current,gameView,cpuTurn} from '../../games/after-school-guild/engine.mjs';
const ROOT='/api/chapi-guild',TTL=4*60*60*1000,CODE=/^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{6}$/,TOKEN=/^[a-f0-9]{64}$/;
const alphabet='23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const json=(d,status=200)=>new Response(JSON.stringify(d),{status,headers:{'content-type':'application/json;charset=utf-8','cache-control':'no-store'}});
const reject=(error,status=400)=>json({ok:false,error},status);
const safeName=x=>typeof x==='string'?x.trim().replace(/[\u0000-\u001f\u007f<>]/g,'').slice(0,16):'';
const randomToken=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,'0')).join('');
const randomCode=()=>Array.from(crypto.getRandomValues(new Uint8Array(6)),x=>alphabet[x%32]).join('');
const hash=async str=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(str))),x=>x.toString(16).padStart(2,'0')).join('');
const avatarChoice=(members,wanted)=>AVATARS.includes(wanted)&&!members.some(m=>m.avatar===wanted)?wanted:AVATARS.find(id=>!members.some(m=>m.avatar===id));
async function read(request){
 if(Number(request.headers.get('content-length'))>4096)return null;
 try{const text=await request.text();if(text.length>4096)return null;const b=JSON.parse(text);return b&&typeof b==='object'&&!Array.isArray(b)?b:null}catch{return null}
}
export async function routeGuild(request,env,reply,admit){
 const url=new URL(request.url),path=url.pathname;
 if(path===ROOT+'/health'&&request.method==='GET')return reply({ok:true,guild:VERSION});
 if(!path.startsWith(ROOT+'/'))return null;
 if(request.method!=='POST')return reply({ok:false,error:'操作を確認してください'},405);
 const b=await read(request);if(!b)return reply({ok:false,error:'操作情報が無効です'},400);
 const call=async(code,verb,data)=>{
  const obj=env.ROOMS.get(env.ROOMS.idFromName('chapi-guild:'+code));
  return obj.fetch(new Request('https://internal/chapi-guild/'+verb,{method:'POST',body:JSON.stringify(data)}));
 };
 if(path===ROOT+'/rooms'){
  if(!safeName(b.name))return reply({ok:false,error:'名前を入力してね'},400);
  if(!await admit(env,request,'create'))return reply({ok:false,error:'時間をおいて試してね'},429);
  for(let i=0;i<10;i++){const code=randomCode(),r=await call(code,'create',{code,name:safeName(b.name),avatar:b.avatar});
   if(r.status===409)continue;return reply(await r.json(),r.status)}
  return reply({ok:false,error:'部屋を作れませんでした'},503);
 }
 const match=path.match(/^\/api\/chapi-guild\/rooms\/([23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{6})\/(join|state|action|leave)$/);
 if(!match)return reply({ok:false,error:'部屋が見つかりません'},404);
 const [,code,verb]=match;
 if(verb==='join'){
  if(!safeName(b.name))return reply({ok:false,error:'名前を入力してね'},400);
  if(!await admit(env,request,'join'))return reply({ok:false,error:'時間をおいて試してね'},429);
 }else if(!TOKEN.test(b.token||''))return reply({ok:false,error:'接続情報が無効です'},401);
 const r=await call(code,verb,b);return reply(await r.json(),r.status);
}
function roomView(r,id){
 return {code:r.code,host:r.host,expires:r.expires,me:id,members:r.members.map(({id,name,avatar})=>({id,name,avatar})),game:gameView(r.game,id)};
}
function advance(r,now){
 if(!r.game||r.game.finished)return false;
 let changed=false;
 // Disconnected players explicitly forfeiting become CPU. Timed-out players
 // take one CPU turn automatically and can still reconnect for their next turn.
 for(let i=0;i<r.game.players.length&&!r.game.finished;i++){
  const p=current(r.game);
  if(!p.cpu&&r.game.deadline>now)break;
  cpuTurn(r.game,Math.random,now);changed=true;
 }return changed;
}
export async function guildRoomRequest(ctx,request){
 const path=new URL(request.url).pathname,verb=path.split('/').at(-1),b=await read(request);
 if(!b)return reject('入力情報が無効です');
 const now=Date.now();
 const execute=async tx=>{
  let r=await tx.get('chapi-guild');
  if(verb==='create'){
   if(r&&r.expires>now)return {response:reject('部屋が存在します',409)};
   if(!CODE.test(b.code)||!safeName(b.name))return {response:reject('無効な入力')};
   const id=crypto.randomUUID(),token=randomToken();
   r={code:b.code,host:id,expires:now+TTL,members:[{id,name:safeName(b.name),avatar:avatarChoice([],b.avatar),tokenHash:await hash(token)}],game:null};
   await tx.put('chapi-guild',r);
   return {response:json({ok:true,id,token,room:roomView(r,id)},201),alarm:r.expires};
  }
  if(!r||r.expires<=now)return {response:reject('部屋が見つからないか、期限切れです',404)};
  if(verb==='join'){
   if(r.game&&!r.game.finished)return {response:reject('対戦中です。次の対戦から参加できます',409)};
   if(r.members.length>=4)return {response:reject('満員です',409)};
   if(!safeName(b.name))return {response:reject('名前を入力してね')};
   const id=crypto.randomUUID(),token=randomToken();
   r.members.push({id,name:safeName(b.name),avatar:avatarChoice(r.members,b.avatar),tokenHash:await hash(token)});
   await tx.put('chapi-guild',r);return {response:json({ok:true,id,token,room:roomView(r,id)},201)};
  }
  if(!TOKEN.test(b.token||''))return {response:reject('接続情報が無効です',401)};
  const tokenHash=await hash(b.token),member=r.members.find(x=>x.tokenHash===tokenHash);
  if(!member)return {response:reject('この部屋の参加者ではありません',401)};
  const id=member.id;
  if(verb==='leave'){
   r.members=r.members.filter(x=>x.id!==id);
   if(!r.members.length){await tx.delete('chapi-guild');return {response:json({ok:true})}}
   if(r.host===id)r.host=r.members[0].id;
   if(r.game&&!r.game.finished){const seat=r.game.players.find(p=>p.id===id);if(seat)seat.cpu=true;advance(r,now)}
   await tx.put('chapi-guild',r);return {response:json({ok:true})};
  }
  let changed=advance(r,now);
  if(verb==='state'){
   if(changed)await tx.put('chapi-guild',r);
   return {response:json({ok:true,room:roomView(r,id)})};
  }
  if(verb!=='action')return {response:reject('未対応の操作',404)};
  const a=b.action;
  let error=null,status=409;
  if(!a||typeof a!=='object'){error='操作情報が無効です';status=400}
  else if(a.type==='start'){
   if(r.host!==id)error='開始できるのはホストだけです';
   else if(r.game&&!r.game.finished)error='すでに対戦中です';
   else if(r.members.length<2||r.members.length>4)error='2〜4人で開始できます';
   else{r.game=createGame(r.members.map(m=>({id:m.id,name:m.name,avatar:m.avatar})),Math.random,now);changed=true}
  }else if(!r.game||r.game.finished)error='対戦中ではありません';
  else if(b.revision!==r.game.revision)error='盤面が更新されました。もう一度操作してね';
  else{
   const result=act(r.game,id,a,Math.random,now);
   if(!result.ok)error=result.error;
   else{changed=true;advance(r,now)}
  }
  if(changed)await tx.put('chapi-guild',r);
  return {response:json({ok:!error,...(error?{error}:{}),room:roomView(r,id)},error?status:200)};
 };
 // Transaction prevents simultaneous joins or repeated requests from duplicating an action.
 const result=await ctx.storage.transaction(execute);
 if(result.alarm)await ctx.storage.setAlarm(result.alarm);
 return result.response;
}
