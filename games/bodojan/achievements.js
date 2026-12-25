/* Local progress shared by all three Bodojan editions. No accounts/network writes. */
(function(global){
'use strict';
const KEY='bodojan.achievements.v1',fresh=()=>({version:1,tickets:3,medals:0,gacha:[],matches:0,wins:0,firsts:0,pons:0,roles:[],recorded:[],legacy:[]});
const defs=[
 ['first-match','はじめの一局','初めて対局を完走','matches',1],
 ['three-match','対局の仲間','対局を3回完走','matches',3],
 ['momo','対局の常連','対局を5回完走','matches',5,'cv:momo','CV もも'],
 ['ten-match','対局マスター','対局を10回完走','matches',10],
 ['twentyfive-match','卓の常連','対局を25回完走','matches',25],
 ['fifty-match','卓の達人','対局を50回完走','matches',50],
 ['first-win','初めての和了','初めて和了','wins',1],
 ['five-win','和了の楽しさ','5回和了','wins',5],
 ['ten-win','和了の達人','10回和了','wins',10],
 ['first-place','頂点へ','対局で1位になる（同率含む）','firsts',1],
 ['first-pon','初めてのポン','初めてポン','pons',1],
 ['five-pon','鳴きの名手','5回ポン','pons',5],
 ['ten-role','役コレクター','異なる役10種類で和了','roles',10]
];
const pool=[
 ['theme:tile:silver','銀の牌'],['theme:tile:gold','金の牌'],['theme:tile:dark','黒の牌'],
 ['theme:tilePattern:line','牌の斜線柄'],['theme:tilePattern:dots','牌のドット柄'],
 ['theme:board:blue','青の卓'],['theme:board:red','赤の卓'],['theme:board:black','黒の卓'],['theme:boardPattern:plain','卓の無地'],
 ['theme:boardPattern:grid','卓の格子柄'],['theme:boardPattern:dots','卓のドット柄'],
 ['cv:kiho','CV きほ','jackpot'],['cv:ichika','CV いちか','jackpot'],
 ['plus-char:15','＋ きほ（キャラ・牌セット）','jackpot'],['plus-char:16','＋ いちか（キャラ・牌セット）','jackpot']
,...['ichika','kiho','yudai','momo','juri'].flatMap((cv,i)=>{const name=['いちか','きほ','雄大','もも','じゅり'][i];return [...(cv==='juri'?[]:[['voice:win:'+cv,name+' 勝利ボイスセット']]),['voice:call:'+cv,name+' ポン・カン・チーセット']]})
].map(([key,label,rarity='normal'])=>({key,label,rarity:key.startsWith('voice:')?'hit':rarity,weight:rarity==='jackpot'?33:key.startsWith('voice:')?44:72}));
const rewardKeys=new Set([...defs.map(d=>d[5]).filter(Boolean),...pool.map(x=>x.key)]);
const pendingLegacy=new Set();
const legacyAllowed=k=>!k.startsWith('voice:')&&rewardKeys.has(k)&&!k.startsWith('theme:')&&!['plus-char:15','plus-char:16','cv:kiho','cv:ichika'].includes(k);
const number=n=>Number.isSafeInteger(n)&&n>=0;
function read(){
 try{const raw=global.localStorage.getItem(KEY);if(raw===null)return {state:fresh(),ok:true};const s=JSON.parse(raw);
 if(s.version!==1||!['matches','wins','firsts','pons'].every(k=>number(s[k]))||!['roles','recorded','legacy'].every(k=>Array.isArray(s[k])&&s[k].every(x=>typeof x==='string')))return {state:fresh(),ok:false};
 s.legacy=s.legacy.filter(legacyAllowed);
 if(s.medals===undefined)s.medals=0;if(!number(s.medals))return {state:fresh(),ok:false};
 if(s.tickets===undefined)s.tickets=0;if(s.gacha===undefined)s.gacha=[];
 if(!number(s.tickets)||!Array.isArray(s.gacha)||s.gacha.some(x=>typeof x!=='string'))return {state:fresh(),ok:false};
 return {state:s,ok:true}}catch{return {state:fresh(),ok:false}}
}
function notify(){try{global.dispatchEvent(new Event('bodojan-achievements-change'))}catch{}}
function write(change){const {state:s,ok}=read();if(!ok)return false;if(!change(s))return false;try{global.localStorage.setItem(KEY,JSON.stringify(s));notify();return true}catch{return false}}
function synchronized(change){
 const locks=global.navigator?.locks;
 if(locks?.request)return locks.request(KEY,()=>write(change)).catch(()=>false);
 return Promise.resolve(write(change));
}
const progress=(s,k)=>k==='roles'?s.roles.length:s[k];
function list(){const s=read().state;return defs.map(([id,title,description,k,target,key,label])=>({id,title,description,progress:progress(s,k),target,unlocked:progress(s,k)>=target,reward:key?{key,label}:null,legacy:key?s.legacy.includes(key):false}))}
function isUnlocked(key){if(!rewardKeys.has(key))return true;const s=read().state;return pendingLegacy.has(key)||s.legacy.includes(key)||s.gacha.includes(key)||list().some(x=>x.reward?.key===key&&x.unlocked)}
function grantLegacy(keys){const a=Array.from(new Set((Array.isArray(keys)?keys:[]).filter(legacyAllowed)));a.forEach(k=>pendingLegacy.add(k));return synchronized(s=>{const n=a.filter(k=>!s.legacy.includes(k));if(!n.length)return false;s.legacy.push(...n);return true})}
function newId(){try{return [...global.crypto.getRandomValues(new Uint32Array(4))].map(v=>v.toString(16).padStart(8,'0')).join('')}catch{return null}}
function validRole(r){return typeof r==='string'&&/^(classic|blacklist|plus):.{1,80}$/.test(r)}
function plusRoles(rows){return (Array.isArray(rows)?rows:[]).map(x=>String(x[0]).replace(/×\d+$/,'')).filter(n=>n!=='基本の和了'&&!/^(裏)?ドラ$/.test(n)).map(n=>'plus:'+n)}
function recordMatch(e){if(!e||typeof e.id!=='string'||!/^[a-z0-9:._-]{1,200}$/i.test(e.id)||e.finished!==true||!number(e.wins)||!number(e.pons)||typeof e.first!=='boolean'||!Array.isArray(e.roles)||!e.roles.every(validRole))return Promise.resolve(false);
 return synchronized(s=>{if(s.recorded.includes(e.id))return false;s.recorded.push(e.id);s.matches++;s.tickets+=e.edition==='plus'?3:1;s.wins+=e.wins;s.pons+=e.pons;s.firsts+=+e.first;s.roles=[...new Set([...s.roles,...e.roles])];return true})
}
function newMatch(edition='classic'){const id=newId();let wins=0,pons=0,roles=[],closed=false;const seen=new Set();return {round({serial,win,pon=0,roleIds=[],finished=false,first=false}){if(closed||!id||seen.has(serial))return Promise.resolve(false);seen.add(serial);wins+=+!!win;pons+=number(pon)?pon:0;roles.push(...roleIds.filter(validRole));if(!finished)return Promise.resolve(false);closed=true;return recordMatch({id:'local:'+id,finished:true,wins,pons,roles,first,edition})}}}
function recordOnline(e,edition){if(!e||!['classic','blacklist','plus'].includes(edition))return Promise.resolve(false);return recordMatch({...e,edition,roles:(e.roles||[]).map(r=>edition==='plus'?r:r.replace(/^base:/,edition+':'))})}
const COST=3;
function candidates(s){const eligible=pool,weight=eligible.reduce((n,x)=>n+x.weight,0);return {weight,eligible:eligible.map(x=>({...x,probability:x.weight/weight}))}}
function gachaInfo(){const {state:s,ok}=read();const {eligible}=candidates(s);return {tickets:s.tickets,cost:COST,medals:s.medals,exchangeCost:100,remaining:eligible.filter(x=>!isUnlocked(x.key)).length,total:pool.length,pool:eligible.map(x=>({...x,owned:isUnlocked(x.key)})),canDraw:ok&&!!global.navigator?.locks?.request&&s.tickets>=COST&&eligible.length>0}}
async function drawGacha(){if(!global.navigator?.locks?.request)return null;let chosen=null;const ok=await synchronized(s=>{
 const {eligible,weight}=candidates(s);if(s.tickets<COST||!eligible.length)return false;
 try{const a=new Uint32Array(1),max=2**32-2**32%weight;do{global.crypto.getRandomValues(a)}while(a[0]>=max);let roll=a[0]%weight;chosen=eligible.find(x=>(roll-=x.weight)<0)}catch{return false}
 s.tickets-=COST;const duplicate=isUnlocked(chosen.key);if(duplicate)s.medals+=10;else s.gacha.push(chosen.key);chosen={...chosen,duplicate,medals:duplicate?10:0};return true
 });return ok?chosen:null}
function exchange(key){return synchronized(s=>{if(s.medals<100||!pool.some(x=>x.key===key)||isUnlocked(key))return false;s.medals-=100;s.gacha.push(key);return true})}
function claimDaily(){const day=new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Tokyo'});return synchronized(s=>{let changed=false;if(!s.firstLoginBonusAdjusted){if(s.lastLoginDay)s.tickets+=2;s.firstLoginBonusAdjusted=true;changed=true}if(typeof s.lastLoginDay==='string'&&s.lastLoginDay>=day)return changed;s.tickets+=s.lastLoginDay?1:3;s.lastLoginDay=day;return true})}
function voiceAllowed(id,cv){const group=/^first-place/.test(id)?'win':['pon','kan','kan2','chi'].includes(id)?'call':null;return !group||isUnlocked('voice:'+group+':'+cv)}
global.BodojanAchievements=Object.freeze({KEY,list,isUnlocked,grantLegacy,recordMatch,newMatch,recordOnline,plusRoles,gachaInfo,drawGacha,exchange,voiceAllowed,claimDaily});
if(typeof window!=='undefined'){void claimDaily();window.addEventListener('pageshow',()=>void claimDaily());document.addEventListener('visibilitychange',()=>{if(!document.hidden)void claimDaily()});}
})(typeof window==='undefined'?globalThis:window);
