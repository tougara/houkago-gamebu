import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,sep,extname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
import {createBodojanPlus,bodojanPlusView} from '../worker/src/bodojan-plus-engine.js';
const {chromium}=createRequire(import.meta.url)('playwright');
const root=resolve(fileURLToPath(new URL('../',import.meta.url)));
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.webp':'image/webp','.mp3':'audio/mpeg'};
let browser,server,base;
before(async()=>{
 server=createServer(async(req,res)=>{
  let path=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
  let file=resolve(root,'.'+path);
  if(!file.startsWith(root+sep)){res.writeHead(403).end();return}
  if(path.endsWith('/'))file=resolve(file,'index.html');
  try{const bytes=await readFile(file);res.writeHead(200,{'Content-Type':mime[extname(file)]||'application/octet-stream'}).end(bytes)}
  catch{res.writeHead(404).end()}
 });
 await new Promise(done=>server.listen(0,'127.0.0.1',done));
 base='http://127.0.0.1:'+server.address().port+'/games/bodojan/plus/';
 browser=await chromium.launch({headless:true,args:['--no-sandbox'],...(process.env.BODO_CHROMIUM_PATH?{executablePath:process.env.BODO_CHROMIUM_PATH}:{})});
});
after(async()=>{await browser?.close();if(server)await new Promise(done=>server.close(done))});
const sizes=[[320,450],[390,660],[640,245],[844,390]];
async function visibleAction(page,selector){
 const b=await page.locator(selector).boundingBox();assert.ok(b);
 assert.ok(b.x>=-.5&&b.y>=-.5&&b.x+b.width<=page.viewportSize().width+.5&&b.y+b.height<=page.viewportSize().height+.5,JSON.stringify(b));
 assert.ok(b.height>=35,'completion must be touchable');
 assert.ok(await page.locator(selector).evaluate(el=>{const r=el.getBoundingClientRect();return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))}));
}
test('Plus offline picker keeps completion visible while all 16 characters remain reachable',async()=>{
 const page=await browser.newPage({viewport:{width:390,height:660}});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 try{
  await page.goto(base);
  for(const [width,height] of sizes){
   await page.setViewportSize({width,height});
   await page.locator('#tile-settings').click();
   await visibleAction(page,'#setup #start');
   const chars=page.locator('#chars .char');
   assert.equal(await chars.count(),16);
   assert.ok((await chars.first().boundingBox()).width>=40);
   if(width>=640&&height<=460)assert.ok((await chars.first().boundingBox()).y<height/2);
   await chars.last().click();
   await visibleAction(page,'#setup #start');
   await page.locator('#setup #start').click();
   assert.ok(await page.locator('#home').isVisible());
  }
  assert.deepEqual(errors,[]);
 }finally{await page.close()}
});
test('Plus online setup keeps actions outside the scroll area and the character picker usable on short landscape',async()=>{
 const page=await browser.newPage({viewport:{width:390,height:660}});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 try{
  await page.addInitScript(()=>{
   sessionStorage.setItem('houkago-online-session-v1',JSON.stringify({code:'ABCD2345',id:'p0',token:'a'.repeat(64)}));
   class FakeSocket{static OPEN=1;constructor(){this.readyState=1;window.testSocket=this;setTimeout(()=>this.onopen?.(),0)}send(){}close(){}}
   window.WebSocket=FakeSocket;
  });
  await page.goto(base+'play.html?online=1&room=ABCD2345');
  await page.waitForFunction(()=>!!window.testSocket?.onmessage);
  const members=[{id:'p0',name:'対戦プレイヤー',connected:true},{id:'p1',name:'参加者',connected:true}];
  const g=createBodojanPlus(members,'p0',Date.now());
  const box={type:'room',room:{code:'ABCD2345',gameId:'bodojan-plus',phase:'bodojan',hostId:'p0',members,bodojan:bodojanPlusView(g,'p0',Date.now())}};
  await page.evaluate(m=>window.testSocket.onmessage({data:JSON.stringify(m)}),box);
  for(const [width,height] of sizes){
   await page.setViewportSize({width,height});
   assert.ok(await page.locator('.plus-online-footer').isVisible());
   const body=await page.locator('.plus-online-setup').boundingBox(),footer=await page.locator('.plus-online-footer').boundingBox();
   assert.ok(body.y+body.height<=footer.y+.5,'scrollable settings must not be overlapped by the footer');
   await page.locator('[data-plus-pick]').first().click();
   await visibleAction(page,'#plus-picker-done');
   const chars=page.locator('.plus-picker-char');
   assert.equal(await chars.count(),16);
   assert.ok((await chars.first().boundingBox()).width>=40);
   if(width>=640&&height<=460){
    assert.ok((await chars.first().boundingBox()).y<height/2);
    const p=await page.locator('#panel').evaluate(el=>el.scrollHeight-el.clientHeight);
    assert.ok(p<=3,'short landscape picker should fit without scrolling');
   }
   await chars.last().click();
   await visibleAction(page,'#plus-picker-done');
   await page.locator('#plus-picker-done').click();
   await page.locator('.plus-online-footer').waitFor({state:'visible'});
  }
  assert.deepEqual(errors,[]);
 }finally{await page.close()}
});
