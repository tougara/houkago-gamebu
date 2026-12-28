import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright');
const root=fileURLToPath(new URL('../',import.meta.url));
const types={'.html':'text/html','.css':'text/css','.js':'text/javascript','.mjs':'text/javascript','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.svg':'image/svg+xml','.mp3':'audio/mpeg','.wav':'audio/wav'};
const server=createServer(async(req,res)=>{try{let p=path.join(root,new URL(req.url,'http://localhost').pathname);if(p.endsWith('/'))p+='index.html';const data=await readFile(p);res.writeHead(200,{'Content-Type':types[path.extname(p)]||'application/octet-stream'});res.end(data)}catch{res.writeHead(404);res.end('Not Found')}});
const raf=p=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
async function cvNames(p,selector){
 return p.evaluate(async selector=>{
  const root=document.querySelector(selector),select=root.querySelector('select'),out=[];
  for(const value of [...select.options].map(o=>o.value)){
   select.value=value;select.dispatchEvent(new Event('change',{bubbles:true}));await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
   const n=root.querySelector('.bodo-cv-name'),b=root.querySelector('.bodo-cv-open'),r=n.getBoundingClientRect(),br=b.getBoundingClientRect();
   out.push({name:n.textContent,clear:n.clientWidth>=n.scrollWidth&&r.right<=br.right+1&&r.left>=br.left-1});
  }return out;
 },selector);
}
test('DX title and audio CV names stay whole, and eighteen character cards fit a normal portrait',async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;
 try{
  browser=await chromium.launch({executablePath:process.env.BODO_CHROMIUM_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
  const p=await browser.newPage({viewport:{width:390,height:660}});await p.goto('http://127.0.0.1:'+server.address().port+'/games/bodojan/dx/?v=132');
  await p.locator('#home-cv .bodo-cv-open').waitFor();
  for(const [width,height] of [[320,450],[390,660],[640,245],[780,333],[844,390],[1024,768],[1366,768]]){
   await p.setViewportSize({width,height});await raf(p);
   const names=await cvNames(p,'#home-cv');assert(names.length===5&&names.every(x=>x.clear),JSON.stringify({width,height,names}));
   await p.locator('#home-audio').click();await p.locator('#dialog .bodo-cv-open').waitFor();const audio=await cvNames(p,'#dialog .plus-cv-setting');assert(audio.length===5&&audio.every(x=>x.clear),JSON.stringify({width,height,audio}));
   await p.locator('#dialog .plus-audio-head button').click();
  }
  await p.locator('#home-notation').click();assert.deepEqual(await p.locator('#home-notation').evaluate(b=>[getComputedStyle(b).color,getComputedStyle(b).backgroundColor]),['rgb(255, 242, 207)','rgb(101, 81, 44)']);
  await p.locator('#tile-settings').click();
  for(const [width,height] of [[320,450],[360,640],[390,660],[390,715],[390,844],[414,896],[640,245],[844,390],[768,1024]]){
   await p.setViewportSize({width,height});await raf(p);
   const check=await p.evaluate(()=>{
    const g=$('chars'),r=g.getBoundingClientRect(),cards=[...g.querySelectorAll('.char')],footer=$('start').getBoundingClientRect();
    const visible=cards.filter(e=>{const x=e.getBoundingClientRect();return x.top>=r.top-1&&x.bottom<=Math.min(r.bottom,footer.top,innerHeight)+1}).length;
    const noOverlap=cards.every(e=>{const a=e.querySelector('.avatar').getBoundingClientRect(),b=e.querySelector('.char-label').getBoundingClientRect();return a.bottom<=b.top+1});
    return {n:cards.length,visible,noOverlap,footer:footer.bottom<=innerHeight+1,gridClear:r.bottom<=footer.top+1,slots:document.querySelectorAll('#slots .slot').length};
   });
   assert(check.n===18&&check.slots===10&&check.noOverlap&&check.footer&&check.gridClear,JSON.stringify({width,height,check}));
   if(height>=600&&width<height||width>height)assert.equal(check.visible,18,JSON.stringify({width,height,check}));
  }
 }finally{await browser?.close();await new Promise(r=>server.close(r))}
});
