/* Shared tile selection: seven distinct tile colors; avoid participants whenever possible. */
const PlusSelection=(()=>{
 const avatars=PLUS_AVATARS;
 const availableAvatar=i=>globalThis.BodojanAchievementUI?.can('plus-char:'+i)!==false;
 const validAvatar=i=>Number.isInteger(i)&&avatars.includes(i);
 const PICK_COUNT=7;
 const validPicks=(a,n=PICK_COUNT)=>Array.isArray(a)&&a.length===n&&a.every(validAvatar)&&new Set(a.map(i=>C[i])).size===n;
 const shuffle=(a,rng)=>{for(let i=a.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
 function pool(roster){
  const occupied=new Set(roster),groups=new Map();
  for(const i of avatars.filter(availableAvatar)){const color=C[i];if(!groups.has(color))groups.set(color,[]);groups.get(color).push(i)}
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
  if(!validPicks(picks)||!picks.every(availableAvatar))return false;
  const occupied=new Set(roster);
  return picks.filter(i=>occupied.has(i)).length===Math.max(0,PICK_COUNT-pool(roster).free.length);
 }
 // Preserve every valid manual six-color choice from the previous version.
 function expandPicks(picks,roster=[],rng=Math.random){
  if(validPicks(picks)&&picks.every(availableAvatar))return picks.slice();
  if(!validPicks(picks,6)||!picks.every(availableAvatar))return null;
  const used=new Set(picks.map(i=>C[i])),occupied=new Set(roster),available=avatars.filter(i=>availableAvatar(i)&&!used.has(C[i]));
  const free=available.filter(i=>!occupied.has(i)),pool=free.length?free:available;
  return [...picks,pool[Math.floor(rng()*pool.length)]];
 }
 function readMode(){try{return localStorage.getItem('bodojan.plus.pickMode')==='manual'?'manual':'auto'}catch{return 'auto'}}
 function readOwnAvatar(){try{const raw=localStorage.getItem('bodojan.plus.avatar');if(raw!==null&&isPlusHead(Number(raw))&&availableAvatar(Number(raw)))return Number(raw);const base=Number(localStorage.getItem('bodojan.avatar'));if(validAvatar(base)&&!isPlusHead(base))return base}catch{}return 0}
 function saveOwnAvatar(n){if(!validAvatar(n)||!availableAvatar(n))return;try{if(isPlusHead(n)){localStorage.setItem('bodojan.plus.avatar',String(n))}else{localStorage.removeItem('bodojan.plus.avatar');localStorage.setItem('bodojan.avatar',String(n))}}catch{}}
 return {PICK_COUNT,avatars,validAvatar,availableAvatar,readOwnAvatar,saveOwnAvatar,validPicks,randomPicks,isOptimal,expandPicks,readMode};
})();
