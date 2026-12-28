import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,sep,extname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
import {createBodojan,bodojanView} from '../worker/src/bodojan-engine.js';
import {createBodojanPlus,bodojanPlusView} from '../worker/src/bodojan-plus-engine.js';
const {chromium}=createRequire(import.meta.url)('playwright');
const root=resolve(fileURLToPath(new URL('../',import.meta.url)));
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.webp':'image/webp','.mp3':'audio/mpeg','.m4a':'audio/mp4'};
const sizes=[[320,450],[390,660],[640,245],[844,390],[1024,768],[768,1024]];
let browser,server,base;
before(async()=>{
 server=createServer(async(req,res)=>{
  const path=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
  let file=resolve(root,'.'+path);
  if(!file.startsWith(root+sep)){res.writeHead(403).end();return}
  if(path.endsWith('/'))file=resolve(file,'index.html');
  try{const bytes=await readFile(file);res.writeHead(200,{'Content-Type':mime[extname(file)]||'application/octet-stream'}).end(bytes)}
  catch{res.writeHead(404).end()}
 });
 await new Promise(done=>server.listen(0,'127.0.0.1',done));
 base='http://127.0.0.1:'+server.address().port+'/games/bodojan/';
 browser=await chromium.launch({headless:true,args:['--no-sandbox'],...(process.env.BODO_CHROMIUM_PATH?{executablePath:process.env.BODO_CHROMIUM_PATH}:{})});
});
after(async()=>{await browser?.close();if(server)await new Promise(done=>server.close(done))});
async function setup(page,edition,online=false){
 await page.addInitScript(({edition,online})=>{
  if(edition==='classic')sessionStorage.setItem('bodojan.displayEdition','classic');
  localStorage.setItem('bodojan.audio',JSON.stringify({cv:'kiho',enabled:true,master:55,voice:100}));
  if(online){
   sessionStorage.setItem('houkago-online-session-v1',JSON.stringify({code:'ABCD2345',id:'p0',token:'a'.repeat(64)}));
   class FakeSocket{static OPEN=1;constructor(){this.readyState=1;window.testSocket=this;window.sent=[];setTimeout(()=>this.onopen?.(),0)}send(m){window.sent.push(JSON.parse(m))}close(){}}
   window.WebSocket=FakeSocket;
  }
 },{edition,online});
 const plus=edition==='plus';
 await page.goto(base+(plus?(online?'plus/play.html':'plus/'):'')+(online?'?online=1&room=ABCD2345':''));
 let room=null;
 if(online){
  await page.waitForFunction(()=>!!window.testSocket?.onmessage);
  const members=[{id:'p0',name:'対戦プレイヤー',connected:true},{id:'p1',name:'参加者',connected:true}];
  const now=Date.now(),g=(plus?createBodojanPlus:createBodojan)(members,'p0',now);
  room={type:'room',room:{code:'ABCD2345',gameId:plus?'bodojan-plus':'bodojan',phase:'bodojan',hostId:'p0',members,bodojan:(plus?bodojanPlusView:bodojanView)(g,'p0',now)}};
  await page.evaluate(m=>window.testSocket.onmessage({data:JSON.stringify(m)}),room);
 }else if(!plus&&await page.locator('[data-title-enter]').count()){
  await page.locator('[data-title-enter]').click();
  if(edition==='classic'){await page.locator('#series-picker-button').click();await page.locator('[data-series-choice=classic]').click();}
 }
 await page.locator('.bodo-cv-open:visible').first().waitFor();
 assert.equal(await page.locator('[data-game-title]').first().textContent(),edition==='classic'?'ボド雀':edition==='plus'?'ボド雀＋':'ブラックリスト雀');
 return room;
}
async function open(page,selector='.bodo-cv-open:visible'){
 await page.locator(selector).first().click();
 await page.locator('.bodo-cv-dialog[open]').waitFor();
}
async function inspect(page){
 const rect=await page.locator('.bodo-cv-dialog').boundingBox(),viewport=page.viewportSize();
 assert.ok(rect.x>=0&&rect.y>=0&&rect.x+rect.width<=viewport.width+.1&&rect.y+rect.height<=viewport.height+.1,JSON.stringify(rect));
 assert.ok(await page.locator('.bodo-cv-dialog').evaluate(el=>el.scrollWidth<=el.clientWidth+1&&el.scrollHeight<=el.clientHeight+1));
 await page.waitForFunction(()=>Array.from(document.querySelectorAll('.bodo-cv-option img')).every(e=>e.complete&&e.naturalWidth));
 assert.deepEqual(await page.locator('.bodo-cv-option img').evaluateAll(els=>els.map(e=>e.src.split('/').pop())),['16.webp','15.webp','00.webp','02.webp','03.webp']);
 assert.equal(await page.locator('.bodo-cv-option[aria-pressed=true]').count(),1);
 for(const b of await page.locator('.bodo-cv-option').all()){
  const r=await b.boundingBox();assert.ok(r.width>=44&&r.height>=44,JSON.stringify(r));
 }
}

test('all CV names fit the actual short landscape audio settings in all editions and modes',async()=>{
 const issues=[];
 for(const edition of ['classic','blacklist','plus'])for(const online of [false,true]){
  const page=await browser.newPage({viewport:{width:648,height:277}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',r=>r.request().resourceType()==='media'||/\\.pack(?:\\?|$)/.test(r.request().url())?r.abort():r.continue());
  try{
   await setup(page,edition,online);
   const selectors=edition==='plus'?(online?'#plus-setup-audio':'#home-audio'):online?'button:has-text("音量")':'button:has-text("音量設定")';
   await page.locator(selectors).first().click();
   const scope=edition==='plus'?(online?'#panel[data-view="plus-audio"]':'#dialog.plus-audio-dialog'):'#panel[data-view="audio"]';
   await page.locator(scope).waitFor();
   for(const [width,height] of [[648,277],[550,270],[640,245],[690,300],[780,330],[844,390],[390,660],[320,450],[1024,768]]){
    await page.setViewportSize({width,height});await page.waitForTimeout(40);
    const names=await page.locator(scope+' .bodo-cv-open').evaluate(b=>{
     const s=b.parentElement.querySelector('select'),original=s.value,a=[];
     for(const opt of s.options){s.value=opt.value;window.BodojanCVPicker.refresh();const r=b.getBoundingClientRect(),i=b.querySelector('img').getBoundingClientRect(),n=b.querySelector('.bodo-cv-name'),nr=n.getBoundingClientRect(),range=document.createRange();range.selectNodeContents(n);const tr=range.getBoundingClientRect();a.push({name:n.textContent,w:r.width,iw:i.width,nw:nr.width,tw:tr.width,clip:tr.width>nr.width+.5||tr.left<r.left-.5||tr.right>r.right+.5,overlap:Math.min(i.right,tr.right)-Math.max(i.left,tr.left)>.5&&Math.min(i.bottom,tr.bottom)-Math.max(i.top,tr.top)>.5})}
     s.value=original;window.BodojanCVPicker.refresh();return a
    });
    if(names.some(x=>x.clip||x.overlap))issues.push({edition,online,width,height,names});
    assert.equal(names.length,5);
    const dims=await page.locator(scope).evaluate(e=>{const r=e.getBoundingClientRect(),scroll=e.querySelector('.audio-scroll,.plus-audio-scroll');return {clip:r.left<0||r.top<0||r.right>innerWidth+1||r.bottom>innerHeight+1,scroll:scroll.scrollWidth-scroll.clientWidth,range:[...e.querySelectorAll('input[type=range]')].map(x=>x.getBoundingClientRect().width)}});
    assert(!dims.clip&&dims.scroll<=1&&dims.range.every(x=>x>0),JSON.stringify({edition,online,width,height,dims}));
   }
   assert.deepEqual(errors,[]);
  }finally{await page.close()}
 }
 console.log(JSON.stringify(issues));assert.equal(issues.length,0);
});
test('title and online setup CVs keep every name at the same effective mobile sizes',async()=>{
 const issues=[];
 for(const edition of ['classic','blacklist','plus'])for(const online of [false,true]){
  const page=await browser.newPage({viewport:{width:648,height:277}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',r=>r.request().resourceType()==='media'||/\.pack(?:\?|$)/.test(r.request().url())?r.abort():r.continue());
  try{
   await setup(page,edition,online);
   for(const [width,height] of [[648,277],[550,270],[640,245],[690,300],[780,330],[844,390],[390,660],[320,450],[1024,768]]){
    await page.setViewportSize({width,height});await page.waitForTimeout(40);
    const names=await page.locator('.bodo-cv-open:visible').first().evaluate(b=>{
     const s=b.parentElement.querySelector('select'),original=s.value,a=[];
     for(const opt of s.options){s.value=opt.value;window.BodojanCVPicker.refresh();const r=b.getBoundingClientRect(),i=b.querySelector('img').getBoundingClientRect(),n=b.querySelector('.bodo-cv-name'),nr=n.getBoundingClientRect(),range=document.createRange();range.selectNodeContents(n);const tr=range.getBoundingClientRect();a.push({name:n.textContent,w:r.width,iw:i.width,nw:nr.width,tw:tr.width,clip:tr.width>nr.width+.5||tr.left<r.left-.5||tr.right>r.right+.5,overlap:Math.min(i.right,tr.right)-Math.max(i.left,tr.left)>.5&&Math.min(i.bottom,tr.bottom)-Math.max(i.top,tr.top)>.5})}
     s.value=original;window.BodojanCVPicker.refresh();return a
    });
    if(names.some(x=>x.clip||x.overlap))issues.push({edition,online,width,height,names});
    assert.equal(names.length,5);
   }
   assert.deepEqual(errors,[]);
  }finally{await page.close()}
 }
 console.log(JSON.stringify(issues));assert.equal(issues.length,0);
});
