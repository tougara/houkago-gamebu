import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright');
const root=fileURLToPath(new URL('../',import.meta.url)),types={'.html':'text/html','.css':'text/css','.js':'text/javascript','.mjs':'text/javascript','.webp':'image/webp','.png':'image/png'};
test('Plus and DX red-dora sheen paints the digit and portrait together without changing geometry',async()=>{
 const server=createServer(async(req,res)=>{try{let p=path.join(root,new URL(req.url,'http://localhost').pathname);if(p.endsWith('/'))p+='index.html';res.writeHead(200,{'Content-Type':types[path.extname(p)]||'application/octet-stream'}).end(await readFile(p));}catch{res.writeHead(404).end()}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 let browser;
 try{
  browser=await chromium.launch({headless:true,args:['--no-sandbox'],...(process.env.BODO_CHROMIUM_PATH?{executablePath:process.env.BODO_CHROMIUM_PATH}:{})});
  for(const mode of ['plus','dx']){
   const page=await browser.newPage({viewport:{width:390,height:660},reducedMotion:'no-preference'}),errors=[];
   page.on('pageerror',e=>errors.push(e.message));await page.route(/\.(mp3|m4a|wav)(\?|$)/,r=>r.abort());
   try{
    await page.goto('http://127.0.0.1:'+server.address().port+'/games/bodojan/'+mode+'/play.html?cpu=1');await page.waitForFunction(()=>!!S);
    const reds=mode==='plus'?[25,26,27]:[34,35,36];
    await page.evaluate(({mode,reds})=>{
     serial++;clearTimeout(restartTimer);stopClock();closeDialog();
     document.body.classList.remove('plus-booting');S.phase='turn';S.turn=1;S.pending=null;S.dealStep=mode==='plus'?8:11;S.dora=0;
     if(mode==='dx')S.doras=[0];
     S.players[0].hand=[...reds,1,2,6,7,...(mode==='dx'?[9,10,11]:[])];S.players[0].drawn=null;S.players[1].river=[{t:reds[1],called:false}];render();
    },{mode,reds});
    for(const [width,height] of [[390,660],[844,390]]){
     await page.setViewportSize({width,height});
     await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
     const before=await page.evaluate(reds=>[...document.querySelectorAll('#handrow .handtile')].filter(e=>reds.includes(+e.dataset.tile)).map(e=>{
      const art=e.querySelector('.art'),digit=art.querySelector('.plus-number'),glow=getComputedStyle(art,'::after'),r=e.getBoundingClientRect();
      return {id:+e.dataset.tile,z:+glow.zIndex,digit:+getComputedStyle(digit).zIndex,name:glow.animationName,duration:glow.animationDuration,pointer:glow.pointerEvents,x:r.x,y:r.y,w:r.width,h:r.height};
     }),reds);
     assert.equal(before.length,3);
     for(const info of before){assert(info.z>info.digit,JSON.stringify(info));assert.equal(info.name,'dora-glint');assert.equal(info.duration,'4s');assert.equal(info.pointer,'none')}
     assert.equal(await page.evaluate(()=>getComputedStyle(document.querySelector('#plane .river .dora-tile .art'),'::after').zIndex),'3');
     const art=page.locator('#handrow .handtile[data-tile="'+reds[0]+'"] .art');
     await art.locator('img').evaluate(img=>img.decode().catch(()=>{}));
     // Freeze precisely at the middle of the existing sheen's sweep to
     // compare actual pixels, not only CSS declarations.
     const freeze=await page.addStyleTag({content:'.dora-tile .art::after{animation:none!important;background-position:50% 0!important}'});
     const lit=await art.screenshot();
     const hide=await page.addStyleTag({content:'.dora-tile .art::after{opacity:0!important}'});
     const plain=await art.screenshot();
     const diff=await page.evaluate(async({lit,plain})=>{
      const load=async str=>{const img=new Image();img.src='data:image/png;base64,'+str;await img.decode();const canvas=document.createElement('canvas');canvas.width=img.width;canvas.height=img.height;const g=canvas.getContext('2d');g.drawImage(img,0,0);return {w:img.width,h:img.height,data:g.getImageData(0,0,img.width,img.height).data}};
      const a=await load(lit),b=await load(plain);let upper=0,lower=0;
      for(let y=0;y<a.h;y++)for(let x=0;x<a.w;x++){const i=(y*a.w+x)*4;if(Math.max(...[0,1,2].map(k=>Math.abs(a.data[i+k]-b.data[i+k])))>8){if(y<a.h/2)upper++;else lower++}}
      return {upper,lower,w:a.w,h:a.h}
     },{lit:lit.toString('base64'),plain:plain.toString('base64')});
     assert(diff.upper>0&&diff.lower>0,JSON.stringify({mode,width,height,...diff}));
     console.log(mode,width,height,diff);
     await hide.evaluate(e=>e.remove());await freeze.evaluate(e=>e.remove());
     const after=await page.evaluate(reds=>[...document.querySelectorAll('#handrow .handtile')].filter(e=>reds.includes(+e.dataset.tile)).map(e=>{const r=e.getBoundingClientRect();return [r.x,r.y,r.width,r.height]}),reds);
     assert.deepEqual(after,before.map(e=>[e.x,e.y,e.w,e.h]));
    }
    await page.emulateMedia({reducedMotion:'reduce'});assert.equal(await page.evaluate(()=>getComputedStyle(document.querySelector('#handrow .dora-tile .art'),'::after').animationName),'none');
    assert.deepEqual(errors,[]);
   }finally{await page.close()}
  }
 }finally{await browser?.close();await new Promise(r=>server.close(r))}
});
