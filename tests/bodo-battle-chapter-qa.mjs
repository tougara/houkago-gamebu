import assert from 'node:assert/strict';
// Observe production timers and actual DOM; never extend, skip or inject UI content.
export async function installChapterQa(page){
 await page.addInitScript(()=>{
  const log=[];Object.defineProperty(window,'__chapterQA',{value:log});
  let active=null;
  const observe=()=>{
   const cutin=document.querySelector('#battle-cutin'),app=document.querySelector('#app');
   if(!cutin||!app)return;
   const visible=!cutin.hidden,kind=visible?cutin.dataset.kind:null;
   const chapter=visible?Number(cutin.dataset.chapter)||null:null;
   const tracked=chapter||kind==='draft-turn'||kind==='round';
   const key=tracked?kind+':'+(kind==='draft-turn'?cutin.dataset.draftIndex:kind==='round'?cutin.querySelector('.cutin-kicker')?.textContent:chapter):null;
   if(active&&active.key!==key){active.end=performance.now();active=null;}
   if(!key||active)return;
   const row={key,kind,chapter,start:performance.now(),title:cutin.querySelector('.cutin-title')?.textContent.trim(),kicker:cutin.querySelector('.cutin-kicker')?.textContent.trim(),sub:cutin.querySelector('.cutin-sub')?.textContent.trim(),inert:app.inert,phase:app.dataset.phase,index:kind==='draft-turn'?Number(cutin.dataset.draftIndex):null,points:[...cutin.querySelectorAll('.cutin-point')].map(el=>[Number(el.dataset.round),Number(el.dataset.point),el.textContent.trim(),parseFloat(getComputedStyle(el).animationDelay)*1000]),resultLeaked:!!app.querySelector('.victory-page,.victory-score'),escape:false};
   active=row;log.push(row);
   if(!chapter)return;
   // Synthetic clicks bypass the browser's native inert implementation.
   // They must still be refused by the app's input handlers.
   const candidate=app.querySelector('[data-card]:not([disabled]),[data-act=handover],[data-act=replay],[data-act=end-detail]');
   if(candidate){const before=app.innerHTML;candidate.click();row.escape=before!==app.innerHTML||!!document.querySelector('#card-detail-dialog')?.open||!!document.querySelector('#result-detail-dialog')?.open;}
   const geometry=()=>{
    const rect=el=>{if(!el)return null;const r=el.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height}};
    const skip=cutin.querySelector('.cutin-skip'),sr=rect(skip),hit=sr&&document.elementFromPoint(sr.x+sr.w/2,sr.y+sr.h/2);
    return {viewport:[innerWidth,innerHeight],band:rect(cutin.querySelector('.cutin-band')),title:rect(cutin.querySelector('.cutin-title')),skip:sr,skipHit:hit===skip||skip.contains(hit),titleFont:parseFloat(getComputedStyle(cutin.querySelector('.cutin-title')).fontSize),points:[...cutin.querySelectorAll('.cutin-point')].map(el=>({...rect(el),opacity:Number(getComputedStyle(el).opacity)})),overflow:document.documentElement.scrollWidth-innerWidth};
   };
   setTimeout(()=>{if(active===row)row.geometry=geometry()},chapter===1?850:300);
   if(chapter===1){
    setTimeout(()=>{if(active===row)row.early=geometry()},500);
    setTimeout(()=>{if(active===row)row.final=geometry()},3000);
   }
  };
  new MutationObserver(observe).observe(document,{subtree:true,childList:true,attributes:true,attributeFilter:['hidden','data-kind','data-chapter','data-draft-index','data-phase','inert','class']});
 });
}
export const chapterRows=page=>page.evaluate(()=>window.__chapterQA||[]);
export async function assertChapterRows(page,{start=0,rounds=true,completed=true,points=[1,2,2,2,3]}={}){
 const rows=(await chapterRows(page)).slice(start),chapters=rows.filter(r=>r.chapter),expected=completed?[1,2,3,4]:[1,2];
 assert.deepEqual(chapters.map(r=>r.chapter),expected,'each stage appears exactly once per match in order');
 assert.deepEqual(chapters.map(r=>r.title),completed?['均衡戦','ドラフト開始','対戦開始','結果発表']:['均衡戦','ドラフト開始']);
 for(const row of chapters){
  assert.equal(row.inert,true,'chapter overlay blocks underlying game input');
  assert.equal(row.escape,false,'synthetic input cannot bypass inert');
  assert.ok(row.geometry,'visible, steady geometry collected');
  const g=row.geometry,[w,h]=g.viewport;
  assert.ok(g.titleFont>=27,JSON.stringify(g));
  for(const x of [g.band,g.title,g.skip])assert.ok(x&&x.x>=-2&&x.y>=-2&&x.x+x.w<=w+2&&x.y+x.h<=h+2,JSON.stringify(g));
  assert.ok(g.skipHit&&g.overflow<=2,JSON.stringify(g));
 }
 const plan=chapters[0];
 assert.deepEqual(plan.points.map(p=>[p[0],p[1]]),points.map((p,i)=>[i+1,p]));
 assert.ok(plan.points.every((p,i)=>p[2].includes((i+1)+'戦目')&&p[2].includes(p[1]+'点')),JSON.stringify(plan.points));
 assert.ok(plan.points.every((p,i)=>i===0?p[3]>=500:p[3]>plan.points[i-1][3]+100),JSON.stringify(plan.points));
 assert.ok(plan.early?.points.every(p=>p.opacity<.1),'point values should not appear before title');
 assert.ok(plan.final?.points.every(p=>p.opacity>.95),'all points become visible in order before closing');
 const {viewport:[w,h]}=plan.final;
 for(const p of plan.final.points)assert.ok(p.w>0&&p.h>0&&p.x>=-2&&p.y>=-2&&p.x+p.w<=w+2&&p.y+p.h<=h+2,JSON.stringify(plan.final));
 const draft=rows.filter(r=>r.kind==='draft-turn');
 assert.equal(draft[0]?.index,0,'first draft turn follows chapter 2');
 assert.ok(draft[0].start>=chapters[1].end);
 if(completed){
  assert.equal(draft.length,12);assert.ok(chapters[2].start>=draft.at(-1).end);
  assert.equal(chapters[3].phase,'result-pending');assert.equal(chapters[3].resultLeaked,false,'result must be concealed until announcement completes');
  if(rounds){
   const round=rows.filter(r=>r.kind==='round');
   assert.equal(round.length,5,'per-round announcements retained');
   assert.ok(round[0].start>=chapters[2].end);
   assert.ok(chapters[3].start>round[4].end);
  }
 }
 return rows;
}
