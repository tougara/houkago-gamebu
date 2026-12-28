import {createRequire} from 'node:module';import {createServer} from 'node:http';import {readFile} from 'node:fs/promises';import path from 'node:path';import {fileURLToPath} from 'node:url';import assert from 'node:assert/strict';
import {createBodojan,bodojanView} from '../worker/src/bodojan-engine.js';
import {createBodojanPlus,bodojanPlusView} from '../worker/src/bodojan-plus-engine.js';
import {createBodojanDX,bodojanDXView} from '../worker/src/bodojan-dx-engine.js';
const {chromium}=createRequire(import.meta.url)('playwright');
const dirs=[fileURLToPath(new URL('../',import.meta.url))];
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.webp':'image/webp'};
const server=createServer(async(req,res)=>{let p=decodeURIComponent(new URL(req.url,'http://localhost').pathname);if(p.endsWith('/'))p+='index.html';for(const d of dirs)try{const b=await readFile(d+p);res.writeHead(200,{'content-type':mime[path.extname(p)]||'application/octet-stream'}).end(b);return}catch{}res.writeHead(404).end()});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port+'/games/bodojan/';
const browser=await chromium.launch({...(process.env.BODO_CHROMIUM_PATH?{executablePath:process.env.BODO_CHROMIUM_PATH}:{}),headless:true,args:['--no-sandbox','--disable-gpu']});
const sizes=[[326,550],[320,450],[360,640],[390,660],[440,850],[550,270],[640,245],[648,277],[844,390],[768,1024],[1024,768],[1366,768]];
const modes=['classic','blacklist','plus','dx'];let issues=[],count=0,cases=0;
const members=[{id:'p0',name:'ホスト',connected:true},{id:'p1',name:'ゲスト',connected:true}];
for(const mode of modes)for(const online of [false,true]){
 const page=await browser.newPage({viewport:{width:326,height:550}});page.on('pageerror',e=>console.log('PAGEERROR',mode,online,e.message));
 await page.route('**/*',r=>/\.(?:pack|mp3|m4a)(?:\?|$)/.test(r.request().url())?r.abort():r.continue());
 const plus=['plus','dx'].includes(mode);
 try{
 if(online)await page.addInitScript(()=>{sessionStorage.setItem('houkago-online-session-v1',JSON.stringify({code:'ABCD2345',id:'p0',token:'a'.repeat(64)}));class FakeSocket{static OPEN=1;constructor(){this.readyState=1;window.testSocket=this;window.sent=[];setTimeout(()=>this.onopen?.(),0)}send(m){window.sent.push(JSON.parse(m))}close(){}}window.WebSocket=FakeSocket});
 await page.goto(base+(plus?mode+'/'+(online?'play.html':''):'')+(online?'?online=1&room=ABCD2345&edition='+mode:''));
 if(online){
  await page.waitForFunction(()=>!!window.testSocket?.onmessage);const [create,view]=mode==='dx'?[createBodojanDX,bodojanDXView]:mode==='plus'?[createBodojanPlus,bodojanPlusView]:[createBodojan,bodojanView];const t=Date.now(),g=create(members,'p0',t),gameId=plus?'bodojan-'+mode:'bodojan';await page.evaluate(r=>window.testSocket.onmessage({data:JSON.stringify({type:'room',room:r})}),{code:'ABCD2345',gameId,phase:'bodojan',hostId:'p0',members,bodojan:view(g,'p0',t)});
  await page.locator(plus?'#plus-setup-settings':'#bodo-setup-settings').click();
 }else if(plus){await page.locator('#match-settings').click()}
 else{if(await page.locator('[data-title-enter]').count())await page.locator('[data-title-enter]').click();if(mode==='classic'){await page.locator('#series-picker-button').click();await page.locator('[data-series-choice=classic]').click();}await page.locator('#homeScreen button').filter({hasText:'対局設定'}).click()}
 const selector=online?(plus?'.plus-online-fields select':'.bodo-online-fields select'):(plus?'.plus-match-fields select':'.match-fields select');
 await page.locator(selector).first().waitFor();
 for(const [width,height] of sizes){await page.setViewportSize({width,height});await page.waitForTimeout(40);const result=await page.locator(selector).evaluateAll((els,baseline)=>els.flatMap(s=>{const c=getComputedStyle(s),r=s.getBoundingClientRect(),canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');ctx.font=c.fontStyle+' '+c.fontWeight+' '+c.fontSize+' '+c.fontFamily;const space=r.width-parseFloat(c.paddingLeft)-Math.max(parseFloat(c.paddingRight),baseline?21:0)-parseFloat(c.borderLeftWidth)-parseFloat(c.borderRightWidth);return [...s.options].map(o=>{const w=ctx.measureText(o.textContent).width;return {id:s.id,text:o.textContent,space:Math.round(space*10)/10,w:Math.round(w*10)/10,over:w>space+.5}})}),false);count+=result.length;cases++;const bad=result.filter(x=>x.over);if(bad.length)issues.push({mode,online,width,height,bad});}
 console.log(mode,online,'completed');
 }finally{await page.close()}
}
console.log(JSON.stringify({cases,count,issues},null,2));await browser.close();await new Promise(r=>server.close(r));assert.deepEqual(issues,[]);
