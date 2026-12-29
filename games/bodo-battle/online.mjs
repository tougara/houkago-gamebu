import '../../online/config.js';
const STORE='houkago-online-session-v1';
const CODE=/^(?:[0-9]{4}|[A-Z2-9]{8})$/;
const TOKEN=/^[a-f0-9]{64}$/;
export function connectOnline({onState=()=>{},onStatus=()=>{}}={}){
 const base=String(window.HOUKAGO_ONLINE_API_URL||'').replace(/\/$/,'');
 const requested=(new URLSearchParams(location.search).get('room')||'').toUpperCase();
 let session=null;
 try{session=JSON.parse(sessionStorage.getItem(STORE)||'null')}catch{}
 let ws=null,timer=null,attempt=0,stopped=false,leaving=false,latest=null,pending=false;
 const status=message=>onStatus({message,connected:!!(!stopped&&!leaving&&latest&&ws?.readyState===WebSocket.OPEN)});
 const lobby=(keep=false)=>{
  if(stopped)return;stopped=true;clearTimeout(timer);
  if(ws){ws.onclose=null;try{ws.close()}catch{}ws=null}
  if(!keep){try{const s=JSON.parse(sessionStorage.getItem(STORE)||'null');if(s?.token===session?.token)sessionStorage.removeItem(STORE)}catch{}}
  const q=new URLSearchParams({game:'bodo-battle',v:'202-bodo-battle'});
  const code=keep?session?.code:requested;
  if(keep&&CODE.test(code||''))q.set('room',code);
  location.replace('../../online/?'+q.toString());
 };
 const sendPacket=packet=>{
  if(stopped||leaving||!ws||ws.readyState!==WebSocket.OPEN){status('通信の再接続を待ってね');return false}
  try{ws.send(JSON.stringify(packet));return true}catch{status('接続が不安定です。もう一度試してね');return false}
 };
 const api={
  send(action){
   if(!latest||pending||!action||typeof action!=='object')return false;
   const {game,matchId,seat}=latest;
   if(!['draft','battle'].includes(game.phase)||action.type!==(game.phase==='draft'?'draft':'play')||!Number.isInteger(action.card))return false;
   if(game.phase==='draft'&&game.draftTurn!==seat||game.phase==='battle'&&game.committed?.[seat])return false;
   if(!sendPacket({type:'bodo-battle-action',matchId,phase:game.phase,turn:game.phase==='draft'?game.draftIndex:game.round,action:{type:action.type,card:action.card}}))return false;
   pending=true;return true;
  },
  rematch(){
   if(!latest||pending||latest.game.phase!=='end'||latest.rematchReady?.[latest.seat])return false;
   const ok=sendPacket({type:'bodo-battle-rematch',matchId:latest.matchId});
   if(ok){pending=true;status('相手の再戦を待っています')}return ok;
  },
  async leave(){
   if(!session||stopped||leaving)return false;
   leaving=true;status('退出中…');
   try{
    const res=await fetch(base+'/api/rooms/'+encodeURIComponent(session.code)+'/exit',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({token:session.token,mode:'leave'}),cache:'no-store'});
    if(!res.ok&&![401,404].includes(res.status))throw Error('exit');
    lobby(false);return true;
   }catch{leaving=false;status('通信できませんでした。接続を確認してもう一度退出してね');if(!ws&&!stopped)timer=setTimeout(connect,1500);return false}
  }
 };
 function connect(){
  if(stopped||leaving)return;
  pending=false;latest=null;status(attempt?'再接続中…':'オンライン接続中…');
  const endpoint=base.replace(/^http/,'ws')+'/api/rooms/'+encodeURIComponent(session.code)+'/ws?token='+encodeURIComponent(session.token);
  const current=new WebSocket(endpoint);ws=current;
  current.onopen=()=>{if(ws!==current)return;status('対戦情報を取得中…')};
  current.onmessage=ev=>{
   if(stopped||ws!==current)return;
   let msg;try{msg=JSON.parse(ev.data)}catch{return}
   if(msg.type==='left'){lobby(false);return}
   if(msg.type==='error'){pending=false;status(msg.error||'通信エラー');return}
   if(msg.type!=='room'&&msg.type!=='welcome')return;
   const room=msg.room;
   if(!room||room.gameId!=='bodo-battle'||room.phase!=='bodo-battle'){lobby(true);return}
   const next=room.bodoBattle;
   if(!next||![0,1].includes(next.seat)||room.members?.[next.seat]?.id!==session.id||!next.game||typeof next.matchId!=='string'){lobby(false);return}
   const g=next.game,p=latest?.game;
   if(!p||latest.matchId!==next.matchId||g.phase!==p.phase||g.draftIndex!==p.draftIndex||g.round!==p.round||g.committed?.[next.seat]||next.rematchReady?.[next.seat])pending=false;
   latest=next;attempt=0;
   status(room.members[1-next.seat]?.connected===false?'相手の再接続を待っています':next.rematchReady?.[next.seat]?'相手の再戦を待っています':'オンライン接続済み');
   onState({...next,connected:room.members.map(m=>!!m.connected),host:room.hostId===session.id});
  };
  current.onclose=ev=>{
   if(stopped||ws!==current)return;ws=null;pending=false;latest=null;
   if(leaving)return
   if([4000,4002,4003].includes(ev.code)){lobby(false);return}
   if(ev.code===4001){status('別の画面で接続しています。再読み込みで再接続できます');return}
   status('通信が切れました。再接続中…');
   attempt=Math.min(6,attempt+1);timer=setTimeout(connect,Math.min(1500*2**(attempt-1),15000));
  };
  current.onerror=()=>{};
 }
 if(!session||!CODE.test(session.code||'')||!TOKEN.test(session.token||'')||typeof session.id!=='string'||(requested&&requested!==session.code)||!/^https?:\/\/[^/]+$/.test(base)){
  // Direct access without a valid seat is always redirected to the lobby.
  const q=new URLSearchParams({game:'bodo-battle',v:'202-bodo-battle'});if(CODE.test(requested))q.set('room',requested);
  status('オンラインロビーへ移動中…');location.replace('../../online/?'+q.toString());return api;
 }
 connect();return api;
}
