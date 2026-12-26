import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,sep,extname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
import {createBodojan,bodojanAction,bodojanView} from '../worker/src/bodojan-engine.js';
import {createBodojanPlus,bodojanPlusAction,bodojanPlusView} from '../worker/src/bodojan-plus-engine.js';
const {chromium}=createRequire(import.meta.url)('playwright'),root=resolve(fileURLToPath(new URL('../',import.meta.url)));
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.webp':'image/webp','.mp3':'audio/mpeg','.m4a':'audio/mp4'};
let server,browser,base;
before(async()=>{
 server=createServer(async(req,res)=>{let p=decodeURIComponent(new URL(req.url,'http://localhost').pathname),file=resolve(root,'.'+p);if(!file.startsWith(root+sep)){res.writeHead(403).end();return}if(p.endsWith('/'))file=resolve(file,'index.html');try{const data=await readFile(file);res.writeHead(200,{'Content-Type':mime[extname(file)]||'application/octet-stream'}).end(data)}catch{if(!res.headersSent)res.writeHead(404);res.end()}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));base='http://127.0.0.1:'+server.address().port+'/games/bodojan/';
 browser=await chromium.launch({headless:true,args:['--no-sandbox'],...(process.env.BODO_CHROMIUM_PATH?{executablePath:process.env.BODO_CHROMIUM_PATH}:{})});
});
after(async()=>{await browser?.close();if(server)await new Promise(r=>server.close(r))});
function fixtures(plus,final=true){
 const members=Array.from({length:4},(_,i)=>({id:'p'+i,name:'参加者'+i,connected:true}));
 const [create,action,view]=plus?[createBodojanPlus,bodojanPlusAction,bodojanPlusView]:[createBodojan,bodojanAction,bodojanView];
 const g=create(members,'p0',Date.now());
 const room=()=>({type:'room',room:{code:'ABCD2345',gameId:plus?'bodojan-plus':'bodojan',phase:'bodojan',hostId:'p0',members,bodojan:view(g,'p0',Date.now())}});
 const setup=room();
 g.settings.length=1;if(plus)g.round=final?3:2;else g.moves=final?3:2;g.honba=2;
 assert(action(g,'p0',{stamp:g.stamp,action:'begin'},Date.now()));
 return {setup,opening:room()}
}
const verify=async(page,final)=>{
 await page.waitForFunction(()=>document.querySelector('#flash.startfx.show span'));
 const r=await page.evaluate(()=>{const f=document.querySelector('#flash'),e=f.querySelector('span'),b=e.getBoundingClientRect();return {text:e.textContent,final:f.classList.contains('finalroundfx'),within:b.left>=0&&b.right<=innerWidth&&b.top>=0&&b.bottom<=innerHeight,visible:getComputedStyle(f).display!=='none'}});
 assert.equal(r.text,final?'オーラス':'対局開始');assert.equal(r.final,final);assert(r.within&&r.visible,JSON.stringify(r));
};
test('final hand cut-in fits portrait and landscape in all three editions, offline and online',async()=>{
 for(const edition of ['classic','blacklist','plus'])for(const online of [false,true])for(const viewport of [{width:393,height:665},{width:640,height:245}]){
  const plus=edition==='plus',ctx=await browser.newContext({viewport,reducedMotion:'reduce'}),page=await ctx.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  try{
   if(online)await ctx.addInitScript(()=>{sessionStorage.setItem('houkago-online-session-v1',JSON.stringify({code:'ABCD2345',id:'p0',token:'a'.repeat(64)}));class WS{static OPEN=1;constructor(){this.readyState=1;window.auditSocket=this;setTimeout(()=>this.onopen?.(),0)}send(){}close(){}}window.WebSocket=WS});
   await page.goto(base+(plus?'plus/play.html':'')+(online?'?online=1&room=ABCD2345&edition='+edition:'?layoutTest=home&edition='+edition));
   if(online){
    await page.waitForFunction(()=>!!window.auditSocket?.onmessage);
    const fx=fixtures(plus);await page.evaluate(f=>{window.auditSocket.onmessage({data:JSON.stringify(f.setup)});window.auditSocket.onmessage({data:JSON.stringify(f.opening)})},fx);
    await verify(page,true);
   } else {
    if(plus){await page.waitForFunction(()=>typeof S!=='undefined'&&!!S);await page.evaluate(()=>{serial++;clearTimeout(restartTimer);closeDialog();document.body.classList.remove('plus-booting');S.phase='ready';S.length=1;S.round=S.n-1;S.honba=2;render();plusFlash('対局開始',null,false)})}
    else await page.evaluate(()=>{showLayoutPreview('clock',4);epoch++;stopClock();closePop();S.length=1;S.moves=S.n-1;S.honba=2;S.phase='sorting';showRoundReady(false,60000)});
    await verify(page,true);
    if(plus)await page.evaluate(()=>{S.round=0;plusFlash('対局開始',null,false)});
    else await page.evaluate(()=>{S.moves=0;S.phase='sorting';showRoundReady(false,60000)});
    await verify(page,false);
   }
   assert.deepEqual(errors,[]);console.log(edition,online?'online':'CPU',viewport.width+'x'+viewport.height,'OK');
  }finally{await ctx.close()}
 }
});
