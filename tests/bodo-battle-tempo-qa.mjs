import assert from 'node:assert/strict';

// Independent real-time observer. It only watches DOM and computed CSS;
// it never changes production timers, keyframes, scores or game state.
export async function installTempoQa(page){
 await page.addInitScript(()=>{
  const log={phases:[],cutins:[]};Object.defineProperty(window,'__tempoQA',{value:log});
  let phase=null,cutin=null;
  const cssMs=v=>{const first=v.split(',')[0].trim();return parseFloat(first)*(first.endsWith('ms')?1:1000)};
  new MutationObserver(()=>{
   const now=performance.now(),r=document.querySelector('.staged-reveal');
   const phaseKey=r?JSON.stringify([r.dataset.revealRound,r.dataset.revealStage,r.dataset.revealPhase]):null;
   if(phase&&phase.key!==phaseKey){phase.end=now;phase=null;}
   if(phaseKey&&!phase){
    phase={key:phaseKey,start:now,round:Number(r.dataset.revealRound),phase:r.dataset.revealPhase,seat:r.dataset.strikeSeat,ability:r.dataset.abilitySeat};
    if(r.dataset.strike==='base'||r.dataset.strike==='skill'){
     phase.animations=[...r.querySelectorAll('.duel-side')].map(el=>{
      const s=getComputedStyle(el);return {impact:el.dataset.impact,name:s.animationName,ms:cssMs(s.animationDuration),delay:cssMs(s.animationDelay)};
     });
    }
    log.phases.push(phase);
   }
   const c=document.querySelector('#battle-cutin');
   const kind=c&&!c.hidden?c.dataset.kind:null;
   const cKey=kind?JSON.stringify([kind,c.dataset.chapter,c.dataset.draftIndex,c.querySelector('.cutin-kicker')?.textContent,c.querySelector('.cutin-title')?.textContent]):null;
   if(cutin&&cutin.key!==cKey){cutin.end=now;cutin=null;}
   if(cKey&&!cutin){
    cutin={key:cKey,start:now,kind,chapter:Number(c.dataset.chapter)||null,index:Number(c.dataset.draftIndex),phase:r?.dataset.revealPhase||null,round:r?Number(r.dataset.revealRound):null,declared:cssMs(getComputedStyle(c).animationDuration)};
    log.cutins.push(cutin);
   }
  }).observe(document,{subtree:true,childList:true,attributes:true,attributeFilter:['hidden','class','data-kind','data-chapter','data-draft-index','data-reveal-stage','data-reveal-phase']});
 });
}
const read=page=>page.evaluate(()=>window.__tempoQA);
const length=r=>r.end-r.start;
function duration(r,min,max,label){
 assert.ok(r&&Number.isFinite(r.end),label+' not observed closing');
 assert.ok(length(r)>=min-110&&length(r)<=max+2500,label+' '+JSON.stringify(r));
}
export async function assertTempoIntro(page,{draft=12,stage4=false}={}){
 const {cutins}=await read(page),chapters=cutins.filter(x=>x.chapter);
 assert.deepEqual(chapters.map(x=>x.chapter),stage4?[1,2,3,4]:[1,2,3]);
 duration(chapters[0],4300,4800,'point schedule with hold');
 for(const row of chapters.slice(1))duration(row,1700,2200,'chapter '+row.chapter);
 const turns=cutins.filter(x=>x.kind==='draft-turn');
 assert.equal(turns.length,draft);
 for(const r of turns)duration(r,1400,1700,'draft turn '+r.index);
 const rounds=cutins.filter(x=>x.kind==='round');
 assert.ok(rounds.length>=1);
 for(const r of rounds)duration(r,1700,2200,'round intro');
}
export async function assertTempoRound(page,{round=1,abilities,support}={}){
 const all=await read(page),rows=all.phases.filter(x=>x.round===round);
 const expected=['locked','first','second','base-strike-first','base-strike-second',...(abilities?Array(abilities).fill(['ability','skill-strike']).flat():['ability']),...(support?['support']:[]),'final','decision','verdict','done'];
 assert.deepEqual(rows.map(x=>x.phase),expected,'exact reveal stage order');
 const c=all.cutins.filter(x=>x.round===round);
 let ability=0;
 for(const r of rows.slice(0,-1)){
  switch(r.phase){
   case 'locked':duration(r,350,500,'locked');break;
   case 'first':duration(r,1000,1200,'first open');break;
   case 'second':duration(r,900,1100,'second open');break;
   case 'base-strike-first':case 'base-strike-second':case 'skill-strike':{
    const skill=r.phase==='skill-strike',floor=skill?1500:1400;
    duration(r,floor,floor+200,r.phase);
    const attack=r.animations.find(x=>x.impact==='attack'),hit=r.animations.find(x=>x.impact==='hit');
    assert.ok(attack&&hit&&attack.name==='duel-'+(skill?'skill':'base')+'-lunge',JSON.stringify(r));
    assert.ok(attack.ms>=900&&attack.ms<=1200&&hit.delay>0&&hit.ms>0,JSON.stringify(r));
    const complete=Math.max(attack.ms+attack.delay,hit.ms+hit.delay);
    assert.ok(length(r)-complete>=350,'at least 0.35s rest after both animations, nominal 0.5s: '+JSON.stringify(r));
    break;
   }
   case 'ability':if(abilities){
    const k=c.filter(x=>x.kind==='ability')[ability++];
    duration(k,1700,2100,'skill cut-in');duration(r,2200,2600,'skill phase with pause');
    assert.ok(r.end-k.end>=350,'after skill banner closes, distinct quiet beat '+JSON.stringify({r,k}));
   }else duration(r,450,600,'no ability beat');break;
   case 'support':{
    const k=c.find(x=>x.kind==='support');duration(k,1700,2100,'support cut-in');duration(r,2200,2600,'support phase with pause');
    assert.ok(r.end-k.end>=350,'support pause '+JSON.stringify({r,k}));break;
   }
   case 'final':duration(r,900,1300,'final strength');break;
   case 'decision':duration(r,800,1000,'verdict setup');break;
   case 'verdict':duration(r,2400,2900,'victory cut-in phase');duration(c.find(x=>x.kind==='verdict'),2400,2900,'victory cut-in visible');break;
  }
 }
 console.log('natural timing',JSON.stringify(rows.slice(0,-1).map(r=>[r.phase,Math.round(length(r))])));
}
