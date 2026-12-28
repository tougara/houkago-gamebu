import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,sep,extname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
const root=resolve(fileURLToPath(new URL('../',import.meta.url)));
const {chromium}=createRequire(import.meta.url)('playwright');
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.m4a':'audio/mp4','.webp':'image/webp'};
test('DX dedicated title calls are decoded and played on direct entry, series switch and voice preview',async()=>{
 const server=createServer(async(req,res)=>{
  let p=decodeURIComponent(new URL(req.url,'http://localhost').pathname),f=resolve(root,'.'+p);if(!f.startsWith(root+sep))return res.writeHead(403).end();if(p.endsWith('/'))f=resolve(f,'index.html');
  try{res.writeHead(200,{'Content-Type':mime[extname(f)]||'application/octet-stream'}).end(await readFile(f))}catch{if(!res.headersSent)res.writeHead(404);res.end()}
 });await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const base='http://127.0.0.1:'+server.address().port+'/games/bodojan/';
 const browser=await chromium.launch({headless:true,args:['--no-sandbox'],...(process.env.BODO_CHROMIUM_PATH?{executablePath:process.env.BODO_CHROMIUM_PATH}:{})});
 async function client(cv,url){
  const ctx=await browser.newContext({viewport:{width:390,height:660},hasTouch:true,reducedMotion:'reduce'});
  await ctx.addInitScript(cv=>{localStorage.setItem('bodojan.audio',JSON.stringify({cv,bgmEnabled:false,enabled:true,master:55,voice:100}));},cv);
  // Test only the user-supplied DX recordings; don't stream unrelated audio.
  await ctx.route(/\.(mp3|m4a|wav)(\?|$)/,r=>r.request().url().includes('/voices/dx/')?r.continue():r.abort());
  const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(base+url);await page.waitForFunction(()=>window.BodojanSE?.getCVBank&&window.BodojanBGM);
  await page.evaluate(()=>{const a=window.BodojanSE,play=a.playVoice.bind(a);window.voiceLog=[];a.playVoice=(id,preview,who,done)=>{window.voiceLog.push({id,preview,who});return play(id,preview,who,done)}});
  return {ctx,page,errors}
 }
 async function assertDX(page,cv,preview=false){
  await page.waitForFunction(({cv,preview})=>voiceLog.some(x=>x.id==='title-dx'&&x.preview===preview&&x.who===cv),{cv,preview});
  const decoded=await page.evaluate(async cv=>{const bank=BodojanSE.getCVBank(cv);const b=await bank.load('title-dx',BodojanSE.player.context);return b&&b.duration},cv);
  assert(decoded>1&&decoded<3,cv+' decoded '+decoded);
  await page.waitForFunction(()=>!!BodojanSE.voiceSource,{},{timeout:5000});
 }
 try{
  for(const cv of ['ichika','kiho','yudai']){
   const {ctx,page,errors}=await client(cv,'dx/');
   try{await page.locator('[data-game-title]').tap();await assertDX(page,cv);await page.waitForFunction(()=>window.plusTitlePlayed===true);assert.deepEqual(errors,[])}finally{await ctx.close()}
  }
  const {ctx,page,errors}=await client('ichika','?edition=classic');
  try{
   await page.locator('[data-title-enter]').tap();
   await page.locator('#series-picker-button').tap();await page.locator('[data-series-choice="dx"]').tap();
   await page.waitForFunction(()=>document.querySelector('#bodojan-series-frame')?.contentDocument?.querySelector('[data-game-title]')?.textContent==='ボド雀DX');
   await assertDX(page,'ichika');
   assert.deepEqual(errors,[]);
  }finally{await ctx.close()}
  // Use the actual ♪ handler on all titles, advancing unrelated preview
  // items immediately so the real supplied DX recording is the only audio.
  for(const url of ['?edition=classic','?edition=blacklist','plus/','dx/']){
   const {ctx,page,errors}=await client('kiho',url);
   try{
    if(url.startsWith('?'))await page.locator('[data-title-enter]').tap();
    await page.evaluate(()=>{const a=BodojanSE,old=a.playVoice.bind(a);a.playVoice=(id,preview,who,done)=>{if(preview&&id!=='title-dx'){queueMicrotask(()=>done?.(true));return true}return old(id,preview,who,done)}});
    const button=page.locator('[data-cv-preview]').first();
    for(let i=0;i<15;i++){
     await button.tap();
     if(await page.evaluate(()=>voiceLog.some(x=>x.id==='title-dx'&&x.preview===true)))break;
     await page.waitForTimeout(30);
    }
    await assertDX(page,'kiho',true);assert.deepEqual(errors,[]);
   }finally{await ctx.close()}
  }
 }finally{await browser.close();await new Promise(r=>server.close(r))}
});
