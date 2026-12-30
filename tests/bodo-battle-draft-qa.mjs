import assert from 'node:assert/strict';
// Record actual presentation transitions without lengthening production draft timers.
// Observer is installed before navigation, including first server render and reconnects.
export async function installDraftQa(page){
 await page.addInitScript(()=>{
  const log=[];Object.defineProperty(window,'__draftQA',{value:log});
  let active=null;
  const observe=()=>{
   const cutin=document.querySelector('#battle-cutin'),app=document.querySelector('#app');
   const shown=cutin&&!cutin.hidden&&cutin.dataset.kind==='draft-turn';
   const index=shown?Number(cutin.dataset.draftIndex):null,seat=shown?Number(cutin.dataset.draftSeat):null;
   if(active&&(!shown||index!==active.index||seat!==active.seat)){
    active.end=performance.now();active.closedInert=app?.inert;active=null;
   }
   if(shown&&!active){
    active={index,seat,title:cutin.querySelector('.cutin-title')?.textContent.trim(),subtitle:cutin.querySelector('.cutin-sub')?.textContent.trim(),inert:app?.inert,start:performance.now(),screenIndex:Number(app.querySelector('.draft-phase')?.dataset.draftIndex),screenSeat:Number(app.querySelector('.draft-phase')?.dataset.draftSeat)};
    log.push(active);
    // A synthetic click bypasses native inert handling, so verify the application
    // itself refuses to open a card detail during the turn announcement.
    const button=app.querySelector('[data-card]:not([disabled])');
    active.hadSelectable=!!button;
    if(button){button.click();active.escaped=!!document.querySelector('#card-detail-dialog')?.open;}
    const row=active;
    setTimeout(()=>{
     if(active!==row)return;
     const band=cutin.querySelector('.cutin-band'),title=cutin.querySelector('.cutin-title');
     const rect=el=>{const r=el.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height}};
     row.geometry={band:rect(band),title:rect(title),overlay:rect(cutin),viewport:[innerWidth,innerHeight],background:getComputedStyle(cutin).backgroundColor,backdrop:getComputedStyle(cutin).backdropFilter,bandBg:getComputedStyle(band).backgroundColor,font:parseFloat(getComputedStyle(title).fontSize)};
    },220);
   }
  };
  new MutationObserver(observe).observe(document,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden','data-kind','data-draft-index','data-draft-seat','inert']});
 });
}
export async function draftRows(page){return page.evaluate(()=>window.__draftQA||[])}
export async function assertDraftRows(page,{mode,seat=0,start=0,count=12,first,requireClosed=true}={}){
 const rows=(await draftRows(page)).slice(start,start+count);
 assert.equal(rows.length,count,'one visible draft announcement per index');
 for(let i=0;i<count;i++){
  const r=rows[i];
  assert.equal(r.index,i,'index progresses once');assert.equal(r.screenIndex,i);
  assert.equal(r.seat,r.screenSeat);if(first!==undefined)assert.equal(r.seat,(first+i)%2);
  assert.equal(r.inert,true,'during band #app must be inert');
  assert.ok(!r.escaped,'synthetic card click must not open details');
  assert.equal(r.title,mode==='local'?'プレイヤー'+(r.seat+1)+'の番':r.seat===seat?'あなたの番':'相手の番');
  if(requireClosed){
   assert.ok(r.end-r.start>=1250&&r.end-r.start<4000,JSON.stringify(r));
   if(i<count-1)assert.ok(rows[i+1].start>=r.end,'next draft started only after closing the current one');
  }
  const g=r.geometry;
  assert.ok(g,'visible geometry measured after opening animation');
  assert.ok(g.band.w>=Math.min(g.viewport[0]*.9,760)-6&&g.band.h>20&&g.font>=20,JSON.stringify(g));
  assert.match(g.backdrop,/grayscale\(1\)/,'background must grey and darken during announcement');
  const label=mode==='local'?'プレイヤー'+(r.seat+1):mode==='cpu'?(r.seat===0?'あなた':'CPU'):(r.seat===0?'Host':'Guest');
  assert.ok(r.subtitle.includes(label),JSON.stringify(r));
  assert.ok(g.title.x>=-2&&g.title.y>=-2&&g.title.x+g.title.w<=g.viewport[0]+2&&g.title.y+g.title.h<=g.viewport[1]+2,JSON.stringify(g));
  assert.ok(g.overlay.w>=g.viewport[0]-2&&g.overlay.h>=g.viewport[1]-2,JSON.stringify(g));
 }
 return rows;
}
