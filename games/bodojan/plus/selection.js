/* Shared tile selection: six distinct tile colors; avoid participants whenever possible. */
const PlusSelection=(()=>{
 const avatars=Array.from({length:14},(_,i)=>i);
 const validAvatar=i=>Number.isInteger(i)&&i>=0&&i<14;
 const validPicks=(a,n=6)=>Array.isArray(a)&&a.length===n&&a.every(validAvatar)&&new Set(a.map(i=>C[i])).size===n;
 const shuffle=(a,rng)=>{for(let i=a.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
 function pool(roster){
  const occupied=new Set(roster),groups=new Map();
  for(const i of avatars){const color=C[i];if(!groups.has(color))groups.set(color,[]);groups.get(color).push(i)}
  const free=[],fallback=[];
  for(const group of groups.values()){const eligible=group.filter(i=>!occupied.has(i));(eligible.length?free:fallback).push(eligible.length?eligible:group)}
  return {free,fallback};
 }
 function randomPicks(roster,rng=Math.random){
  const {free,fallback}=pool(roster);
  const chosen=[...shuffle(free,rng),...shuffle(fallback,rng)].slice(0,6);
  return shuffle(chosen.map(group=>group[Math.floor(rng()*group.length)]),rng);
 }
 function isOptimal(picks,roster){
  if(!validPicks(picks))return false;
  const occupied=new Set(roster);
  return picks.filter(i=>occupied.has(i)).length===Math.max(0,6-pool(roster).free.length);
 }
 function readMode(){try{return localStorage.getItem('bodojan.plus.pickMode')==='manual'?'manual':'auto'}catch{return 'auto'}}
 return {validAvatar,validPicks,randomPicks,isOptimal,readMode};
})();
