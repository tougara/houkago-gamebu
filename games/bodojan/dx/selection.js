/* Shared tile selection: ten distinct tile colors; avoid participants whenever possible. */
const PlusSelection=(()=>{
 const avatars=PLUS_AVATARS;
 const validAvatar=i=>Number.isInteger(i)&&avatars.includes(i);
 const PICK_COUNT=10;
 const validPicks=(a,n=PICK_COUNT)=>Array.isArray(a)&&a.length===n&&a.every(validAvatar)&&new Set(a.map(i=>C[i])).size===n;
 const shuffle=(a,rng)=>{for(let i=a.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
 function pool(roster){
  const occupied=new Set(roster),groups=new Map();
  for(const i of avatars){const color=C[i];if(!groups.has(color))groups.set(color,[]);groups.get(color).push(i)}
  const free=[],fallback=[];
  for(const group of groups.values()){const eligible=group.filter(i=>!occupied.has(i));(eligible.length?free:fallback).push(eligible.length?eligible:group)}
  return {free,fallback};
 }
 function randomPicks(roster,rng=Math.random,n=PICK_COUNT){
  const {free,fallback}=pool(roster);
  const chosen=[...shuffle(free,rng),...shuffle(fallback,rng)].slice(0,n);
  return shuffle(chosen.map(group=>group[Math.floor(rng()*group.length)]),rng);
 }
 function isOptimal(picks,roster){
  if(!validPicks(picks))return false;
  const occupied=new Set(roster);
  return picks.filter(i=>occupied.has(i)).length===Math.max(0,PICK_COUNT-pool(roster).free.length);
 }
 // Preserve every valid manual six-color choice from the previous version.
 function expandPicks(picks,roster=[],rng=Math.random){
  if(validPicks(picks))return picks.slice();
  if(!validPicks(picks,7)&&!validPicks(picks,6))return null;
  const used=new Set(picks.map(i=>C[i])),occupied=new Set(roster),available=avatars.filter(i=>!used.has(C[i]));
  const free=available.filter(i=>!occupied.has(i)),pool=free.length?free:available;
  return [...picks,...randomPicks(roster,rng).filter(i=>!used.has(C[i])).slice(0,PICK_COUNT-picks.length)];
 }
 // A manual choice wins the selected slot. If its background color was
 // already used, randomly fill the displaced slot from remaining colors.
 function replacePick(picks,slot,avatar,rng=Math.random){
  if(!validPicks(picks)||!Number.isInteger(slot)||slot<0||slot>=picks.length||!validAvatar(avatar))return null;
  const next=picks.slice(),other=next.findIndex((id,i)=>i!==slot&&C[id]===C[avatar]);
  next[slot]=avatar;
  if(other!==-1){
   const used=new Set(next.filter((_,i)=>i!==other).map(i=>C[i]));
   const available=avatars.filter(i=>!used.has(C[i]));
   if(!available.length)return null;
   next[other]=available[Math.floor(rng()*available.length)];
  }
  return next;
 }
 function readMode(){try{return localStorage.getItem('bodojan.dx.pickMode')==='manual'?'manual':'auto'}catch{return 'auto'}}
 function readOwnAvatar(){try{const raw=localStorage.getItem('bodojan.dx.avatar');if(raw!==null&&isPlusOnlyAvatar(Number(raw)))return Number(raw);const base=Number(localStorage.getItem('bodojan.avatar'));if(validAvatar(base)&&!isPlusOnlyAvatar(base))return base}catch{}return 0}
 function saveOwnAvatar(n){if(!validAvatar(n))return;try{if(isPlusOnlyAvatar(n)){localStorage.setItem('bodojan.dx.avatar',String(n))}else{localStorage.removeItem('bodojan.dx.avatar');localStorage.setItem('bodojan.avatar',String(n))}}catch{}}
 return {PICK_COUNT,avatars,validAvatar,readOwnAvatar,saveOwnAvatar,validPicks,randomPicks,isOptimal,expandPicks,replacePick,readMode};
})();
