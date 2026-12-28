import {createRequire} from 'node:module';import {fileURLToPath} from 'node:url';import assert from 'node:assert/strict';import {createServer} from 'node:http';import {readFile} from 'node:fs/promises';import path from 'node:path';
const {chromium}=createRequire(import.meta.url)('playwright');const root=fileURLToPath(new URL('../',import.meta.url));
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.webp':'image/webp'};
const server=createServer(async(req,res)=>{let p=decodeURIComponent(new URL(req.url,'http://localhost').pathname);if(p.endsWith('/'))p+='index.html';try{const b=await readFile(path.resolve(root,'.'+p));res.writeHead(200,{'content-type':mime[path.extname(p)]||'application/octet-stream'}).end(b);return}catch{}res.writeHead(404).end()});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port+'/games/bodojan/';
const browser=await chromium.launch({...(process.env.BODO_CHROMIUM_PATH?{executablePath:process.env.BODO_CHROMIUM_PATH}:{}),headless:true,args:['--no-sandbox','--disable-gpu']});
const page=await browser.newPage({viewport:{width:390,height:660},hasTouch:true,reducedMotion:'reduce'}),errors=[];
page.on('pageerror',e=>errors.push(e.message));await page.route('**/*',r=> /\.(?:pack|mp3|m4a)(?:\?|$)/.test(r.request().url())?r.abort():r.continue());
const sizes=[[648,277],[550,270],[640,245],[690,300],[780,330],[844,390],[390,660],[393,660],[360,640],[412,720],[320,450],[1024,768]];
const names={classic:'ボド雀',blacklist:'ブラックリスト雀',plus:'ボド雀＋',dx:process.env.BODO_DX_BRAND_PENDING?'ボド雀＋':'ボド雀DX'};
const isBase=k=>k==='blacklist'||k==='classic';
async function active(key){
 for(let tries=0;tries<120;tries++){
  const f=page.frames().find(x=>x.parentFrame()===page.mainFrame()&&!x.url().includes('play.html'))||page.mainFrame();
  try{if(await f.locator('#series-picker-button').isVisible()&&await f.locator('#series-picker-button').isEnabled()&&await f.locator('.series-picker-row [data-game-title]').textContent()===names[key]&&(isBase(key)?!f.url().includes('/plus/')&&!f.url().includes('/dx/'):f.url().includes('/'+key+'/')))return f}catch{}
  await page.waitForTimeout(60)
 }
 throw Error('No active '+key+' page: '+page.frames().map(x=>x.url()).join(' '))
}
async function inspect(key){
 let f=await active(key);
 for(const [width,height] of sizes){
  await page.setViewportSize({width,height});await page.waitForTimeout(40);
  const rects=await f.evaluate(()=>{const pick=document.querySelector('#series-picker-button'),title=document.querySelector('.series-picker-row [data-game-title]'),home=document.querySelector('#homeScreen,#home'),b=pick.getBoundingClientRect(),t=title.getBoundingClientRect(),h=home.getBoundingClientRect();return {b:b.toJSON(),t:t.toJSON(),h:h.toJSON(),summary:document.querySelectorAll('#tile-summary>span').length}});
  const {b,t,h,summary}=rects;
  assert(b.left>=-1&&b.right<=width+1&&b.top>=-1&&b.bottom<=height+1&&t.right<=b.left+1&&h.bottom<=height+2,JSON.stringify({key,width,height,rects}));
  const center=(t.left+t.right)/2;
  assert(Math.abs(center-width/2)<=1.5,JSON.stringify({key,width,height,center,expected:width/2,delta:center-width/2,rects}));
  if(!isBase(key))assert.equal(summary,key==='plus'?7:10);
  await f.locator('#series-picker-button').click();
  await f.locator('.series-picker-dialog[open]').waitFor();
  assert.equal(await f.locator('[data-series-choice]').count(),4);
  assert.equal(await f.locator('[aria-current=true][data-series-choice]').getAttribute('data-series-choice'),key);
  const d=await f.locator('.series-picker-dialog').boundingBox();assert(d&&d.x>=-1&&d.y>=-1&&d.x+d.width<=width+1&&d.y+d.height<=height+1,JSON.stringify({key,width,height,d}));
  await f.locator('[data-series-close]').click();await f.locator('.series-picker-dialog[open]').waitFor({state:'hidden'})
 }
 await f.locator('.series-picker-row [data-game-title]').click();
 await page.waitForTimeout(500);assert.equal((await active(key)).url(),f.url(),'single tap must not switch');
}
async function select(from,to){
 const f=await active(from);
 await f.locator('#series-picker-button').click();
 await f.locator('[data-series-choice='+to+']').click();
 const next=await active(to);
 if(next.parentFrame())assert.equal(await next.evaluate(()=>window.BodojanSE===window.parent.BodojanSE&&window.BodojanBGM===window.parent.BodojanBGM),true,'preserve original audio host');
 assert.equal(page.frames().filter(x=>x.url().includes('seriesHosted=1')).length,next.parentFrame()?1:0);
 return next
}
async function double(from,to,touch=false){
 const f=await active(from),title=f.locator('.series-picker-row [data-game-title]');
 if(touch){await title.tap();await title.tap()}else{await title.dblclick()}
 const next=await active(to);await page.waitForTimeout(500);assert.equal((await active(to)).url(),next.url(),'double tap switches exactly once');
 if(next.parentFrame())assert.equal(await next.evaluate(()=>window.BodojanSE===window.parent.BodojanSE),true);
}
try{
 await page.goto(base);await page.locator('[data-title-enter]').click();
 const order=['blacklist','classic','plus','dx','blacklist'];
 for(const touch of [false,true])for(let i=0;i<4;i++)await double(order[i],order[i+1],touch);

 await inspect('blacklist');
 await select('blacklist','classic');await inspect('classic');
 await select('classic','plus');await inspect('plus');
 await select('plus','dx');await inspect('dx');
 await select('dx','blacklist');await select('blacklist','dx');await select('dx','classic');await select('classic','dx');await select('dx','classic');
 await select('classic','plus');await page.goBack();await active('classic');
 await page.goto(base+'plus/?mode=8');await page.waitForFunction(()=>window.BodojanSE&&window.BodojanBGM);
 let f=await select('plus','dx');
 await f.locator('#home-inventory').click();await f.locator('#dialog button').filter({hasText:'戻る'}).first().click();
 await f.locator('#tile-settings').click();assert.equal(await f.locator('#slots .slot').count(),10);await f.locator('#setup-back').click();
 await select('dx','classic');await select('classic','blacklist');await select('blacklist','plus');
 await select('plus','blacklist');await select('blacklist','dx');await select('dx','plus');
 await page.goto(base+'dx/?mode=11');await page.waitForFunction(()=>window.BodojanSE&&window.BodojanBGM);
 await select('dx','plus');await select('plus','classic');await select('classic','dx');
 await select('dx','blacklist');await select('blacklist','plus');
 // Reload lands on the edition visible immediately before reloading.
 await page.reload();await active('plus');
 assert.match(page.url(),/\/plus\//);
 // Legacy mode links continue to redirect to DX.
 await page.goto(base+'plus/?mode=11');await page.waitForURL('**/dx/?mode=11');await active('dx');
 await select('dx','plus');f=await select('plus','dx');
 await f.locator('#home-start').click();await f.locator('#plus-match-frame').waitFor();assert.match(await f.locator('#plus-match-frame').getAttribute('src'),/cpu=1&hosted=1/);
 const play=page.frames().find(x=>x.url().includes('/dx/play.html'))||await new Promise(r=>{const t=setInterval(()=>{const p=page.frames().find(x=>x.url().includes('/dx/play.html'));if(p){clearInterval(t);r(p)}},40)});
 assert.equal(await play.locator('#series-picker-button').count(),0,'no chooser during match');
 console.log('4 titles × 12 sizes; button, mouse/touch double tap, iframe, back, reload, legacy links, and CPU start verified');
 assert.deepEqual(errors,[]);
}finally{await browser.close();await new Promise(r=>server.close(r))}
