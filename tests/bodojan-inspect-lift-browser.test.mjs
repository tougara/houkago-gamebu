import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,sep,extname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
import {createBodojan,bodojanAction,bodojanView,advanceBodojan} from '../worker/src/bodojan-engine.js';
import {createBodojanPlus,bodojanPlusAction,bodojanPlusView,advanceBodojanPlus} from '../worker/src/bodojan-plus-engine.js';
const {chromium}=createRequire(import.meta.url)('playwright'),root=resolve(fileURLToPath(new URL('../',import.meta.url)));
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.webp':'image/webp','.mp3':'audio/mpeg','.m4a':'audio/mp4'};
let server,browser,base;
before(async()=>{
 server=createServer(async(req,res)=>{let p=decodeURIComponent(new URL(req.url,'http://localhost').pathname),file=resolve(root,'.'+p);if(!file.startsWith(root+sep)){res.writeHead(403).end();return}if(p.endsWith('/'))file=resolve(file,'index.html');try{const data=await readFile(file);res.writeHead(200,{'Content-Type':mime[extname(file)]||'application/octet-stream'});res.end(data)}catch{res.writeHead(404).end()}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));base='http://127.0.0.1:'+server.address().port+'/games/bodojan/';
 browser=await chromium.launch({headless:true,args:['--no-sandbox'],...(process.env.BODO_CHROMIUM_PATH?{executablePath:process.env.BODO_CHROMIUM_PATH}:{})});
});
after(async()=>{await browser?.close();if(server)await new Promise(r=>server.close(r))});
const HAND=plus=>plus?[0,0,1,2,3,4,5]:[0,0,1,2,3,4,5,6];
const snapshot=(plus,edition)=>{
 const members=Array.from({length:4},(_,i)=>({id:'p'+i,name:'参加者'+i,connected:true}));
 const [create,action,advance,view]=plus?[createBodojanPlus,bodojanPlusAction,advanceBodojanPlus,bodojanPlusView]:[createBodojan,bodojanAction,advanceBodojan,bodojanView];
 const g=create(members,'p0',1000);assert(action(g,'p0',{stamp:g.stamp,action:'begin'},1100));assert(advance(g,g.deadline));
 g.phase='turn';g.turn=1;g.stamp++;g.phaseStart=Date.now();g.deadline=g.phaseStart+30000;
 if(plus){g.players[0].hand=HAND(true);g.players[0].drawn=null;g.players[1].river=[{t:0,reach:false,called:false}]}
 else{g.players[0].h=HAND(false);g.players[0].drawn=false;g.players[1].d=[{t:0,riichi:false}]}
 const room=()=>({type:'room',room:{code:'ABCD2345',gameId:plus?'bodojan-plus':'bodojan',phase:'bodojan',hostId:'p0',members,bodojan:view(g,'p0',Date.now())}});
 const first=room();g.turn=2;g.stamp++;const next=room();
 g.turn=0;g.stamp++;if(plus){g.players[0].hand.push(6);g.players[0].drawn=6}else{g.players[0].h.push(7);g.players[0].drawn=true}
 return {first,next,own:room()};
};
const lift=page=>page.evaluate(()=>({selected,idx:inspectIndex,lift:[...document.querySelectorAll('#handrow .inspect-lift')].map(el=>({i:+el.dataset.i,dy:Math.round(new DOMMatrixReadOnly(getComputedStyle(el).transform).m42)})),other:document.querySelectorAll('#handrow .handtile.selected').length,river:document.querySelectorAll('#plane .river .match-discard,#plane .river .plus-match').length}));
test('the exact inspected tile lifts during opponent updates without becoming a discard selection, in all editions and modes',async()=>{
 for(const edition of ['classic','blacklist','plus'])for(const online of [false,true])for(const viewport of [{width:393,height:665},{width:780,height:330}]){
  const plus=edition==='plus',context=await browser.newContext({viewport,hasTouch:true,reducedMotion:'reduce'}),page=await context.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  try{
   if(online)await context.addInitScript(()=>{sessionStorage.setItem('houkago-online-session-v1',JSON.stringify({code:'ABCD2345',id:'p0',token:'a'.repeat(64)}));window.sent=[];class WS{static OPEN=1;constructor(){this.readyState=1;window.auditSocket=this;setTimeout(()=>this.onopen?.(),0)}send(m){window.sent.push(JSON.parse(m))}close(){}}window.WebSocket=WS});
   await page.goto(base+(plus?'plus/play.html':'')+(online?'?online=1&room=ABCD2345&edition='+edition:'?layoutTest=home&edition='+edition));
   const fixture=snapshot(plus,edition);
   if(online){await page.waitForFunction(()=>!!window.auditSocket?.onmessage);await page.evaluate(m=>window.auditSocket.onmessage({data:JSON.stringify(m)}),fixture.first)}
   else if(plus){await page.waitForFunction(()=>typeof S!=='undefined'&&!!S);await page.evaluate(h=>{serial++;clearTimeout(restartTimer);stopClock();closeDialog();document.body.classList.remove('plus-booting');S.phase='turn';S.turn=1;S.pending=null;S.players[0].hand=h;S.players[0].drawn=null;S.players[0].melds=[];S.players[1].river=[{t:0,reach:false,called:false}];render()},HAND(true))}
   else await page.evaluate(h=>{showLayoutPreview('clock',4);epoch++;stopClock();closePop();S.phase='turn';S.turn=1;S.players[0].h=h;S.players[0].drawn=false;S.players[1].d=[{t:0,riichi:false}];render()},HAND(false));
   if(!plus){const reuse=await page.evaluate(()=>{const hand=[...document.querySelectorAll('#handrow .handtile img')],rail=[...document.querySelectorAll('#plane .handbacks i')],river=[...document.querySelectorAll('#plane .river .tile img')],score=$('self-seat').querySelector('img');const obs=new MutationObserver(()=>{});obs.observe($('handrow'),{childList:true,subtree:true});obs.observe($('plane'),{childList:true,subtree:true});const t=performance.now();render();const ms=performance.now()-t,changes=obs.takeRecords().length;obs.disconnect();window.baseRenderRefs={hand,rail,river};return {hand:hand.every((x,i)=>x===document.querySelectorAll('#handrow .handtile img')[i]),rail:rail.every((x,i)=>x===document.querySelectorAll('#plane .handbacks i')[i]),river:river.every((x,i)=>x===document.querySelectorAll('#plane .river .tile img')[i]),score:score===$('self-seat').querySelector('img'),ms,changes}});assert(reuse.hand&&reuse.rail&&reuse.river&&reuse.score,JSON.stringify(reuse));console.log('stable images',edition,online,viewport,reuse.ms,reuse.changes)}
   const tile=i=>page.locator('#handrow .handtile[data-i="'+i+'"]');
   const tapOutside=async()=>{const box=await page.locator('#center').boundingBox();assert(box);await page.touchscreen.tap(box.x+box.width/2,box.y+box.height/2)};
   const waitLift=()=>page.waitForFunction(()=>{const el=document.querySelector('#handrow .inspect-lift');return el&&Math.abs(new DOMMatrixReadOnly(getComputedStyle(el).transform).m42+6)<.1});
   const handColors=()=>page.evaluate(()=>[...document.querySelectorAll('#handrow .handtile[data-i] .art')].map(e=>[getComputedStyle(e).filter,getComputedStyle(e).backgroundColor]));
   const originalColors=await handColors();
   await tile(0).tap();await waitLift();assert.deepEqual(await handColors(),originalColors);
   let state=await lift(page);assert.deepEqual(state.lift,[{i:0,dy:-6}],JSON.stringify({edition,online,viewport,state}));assert.equal(state.selected,-1);assert.equal(state.other,0);assert(state.river>0);
   // Two matching tiles, only the tapped physical tile lifts; repeating the tap deselects, never discards.
   await tile(1).tap();await waitLift();assert.deepEqual((await lift(page)).lift,[{i:1,dy:-6}]);
   await tile(1).tap();state=await lift(page);assert.equal(state.idx,-1);assert.deepEqual(state.lift,[]);assert.equal(state.river,0);assert.equal(state.selected,-1);
   await tile(0).tap();await waitLift();
   await tapOutside();state=await lift(page);assert.equal(state.idx,-1);assert.deepEqual(state.lift,[]);assert.equal(state.river,0);
   await tile(1).tap();await waitLift();state=await lift(page);assert.deepEqual(await handColors(),originalColors);assert.deepEqual(state.lift,[{i:1,dy:-6}]);assert.equal(state.selected,-1);
   if(online){assert.equal(await page.evaluate(()=>window.sent.filter(x=>x.action==='discard').length),0);await page.evaluate(m=>window.auditSocket.onmessage({data:JSON.stringify(m)}),fixture.next)}
   else await page.evaluate(()=>{S.turn=2;render()});
   await waitLift();assert.deepEqual((await lift(page)).lift,[{i:1,dy:-6}]);
   if(online)await page.evaluate(m=>window.auditSocket.onmessage({data:JSON.stringify(m)}),fixture.own);
   else await page.evaluate(plus=>{S.turn=0;if(plus){S.players[0].hand.push(6);S.players[0].drawn=6}else{S.players[0].h.push(7);S.players[0].drawn=true;handOptions=choices(S.players[0].h)}render()},plus);
   if(!plus){assert(await page.evaluate(()=>window.baseRenderRefs.hand.every((img,i)=>img===document.querySelectorAll('#handrow .handtile img')[i])&&window.baseRenderRefs.river.every((img,i)=>img===document.querySelectorAll('#plane .river .tile img')[i])))}
   await page.evaluate(()=>{reachSkipped=true;tsumoSkipped=true;render()});
   assert.equal((await lift(page)).lift.length,0);assert.equal((await lift(page)).selected,-1);
   await tile(1).tap();await page.waitForFunction(()=>{const el=document.querySelector("#handrow .handtile.selected");return el&&Math.abs(new DOMMatrixReadOnly(getComputedStyle(el).transform).m42+6)<.1});
   state=await lift(page);assert.equal(state.selected,1);assert.equal(state.other,1);assert.equal(state.lift.length,0);
   assert.equal(await tile(1).evaluate(el=>Math.round(new DOMMatrixReadOnly(getComputedStyle(el).transform).m42)),-6);
   if(online)assert.equal(await page.evaluate(()=>window.sent.filter(x=>x.action==='discard').length),0);
   // Outside taps also undo an uncommitted own-turn selection; a second tap still discards on that turn.
   await tapOutside();state=await lift(page);assert.equal(state.selected,-1);assert.equal(state.other,0);assert.equal(state.river,0);
   await tile(1).tap();assert.equal((await lift(page)).selected,1);
   await tile(1).tap();
   if(online)assert.equal(await page.evaluate(()=>window.sent.filter(x=>x.action==='discard').length),1);
   else assert.equal(await page.evaluate(plus=>plus?S.players[0].hand.length:S.players[0].h.length,plus),HAND(plus).length);
   assert.deepEqual(errors,[]);console.log(edition,online?"online":"CPU",viewport.width+"x"+viewport.height,"OK");
  }finally{await context.close()}
 }
});
