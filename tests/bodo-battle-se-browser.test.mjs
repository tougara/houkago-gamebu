import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';import {readFile} from 'node:fs/promises';import {resolve,sep,extname} from 'node:path';import {fileURLToPath} from 'node:url';import {chromium} from 'playwright';
const root=resolve(fileURLToPath(new URL('../',import.meta.url)));let server,browser,base;
before(async()=>{server=createServer(async(req,res)=>{const pathname=decodeURIComponent(new URL(req.url,'http://local').pathname);let f=resolve(root,'.'+pathname);if(!f.startsWith(root+sep))return res.writeHead(403).end();if(pathname.endsWith('/'))f=resolve(f,'index.html');try{res.writeHead(200,{'Content-Type':{'.html':'text/html','.css':'text/css','.js':'text/javascript','.mjs':'text/javascript','.png':'image/png','.webp':'image/webp'}[extname(f)]||'application/octet-stream'}).end(await readFile(f))}catch{res.writeHead(404).end()}});await new Promise(r=>server.listen(0,'127.0.0.1',r));base='http://127.0.0.1:'+server.address().port;browser=await chromium.launch({headless:true,args:['--no-sandbox']})});
after(async()=>{await browser?.close();await new Promise(r=>server?.close(r))});
async function setup(p){await p.addInitScript(()=>{window.__se=[];window.__decoded=0;window.__contexts=0;const NativeAudioContext=window.AudioContext;let firstContext=null;window.AudioContext=class extends NativeAudioContext{constructor(...args){super(...args);window.__contexts++;firstContext??=this}};const original=AudioBufferSourceNode.prototype.start,decode=AudioContext.prototype.decodeAudioData;AudioBufferSourceNode.prototype.start=function(t,...rest){if(this.context===firstContext&&this.buffer?.duration<=2.1)window.__se.push({t,now:this.context.currentTime,stage:document.querySelector('.staged-reveal')?.dataset.revealPhase,cut:document.querySelector('#battle-cutin')?.dataset.fxStage,duration:this.buffer?.duration});return original.call(this,t,...rest)};AudioContext.prototype.decodeAudioData=function(...xs){return decode.apply(this,xs).then(b=>{if(this===firstContext&&b.duration<=2.1)window.__decoded++;return b})}});await p.goto(base+'/games/bodo-battle-v4/?v=35');await p.locator('.brand-v21').waitFor();if(await p.evaluate(()=>navigator.maxTouchPoints>0))await p.locator('#title-start').tap();else await p.locator('#title-start').click();await p.locator('#title-start-dialog').waitFor({state:'hidden'})}
test('SE control fits phone/tablet/landscape; volume persists and mute suppresses native starts',async()=>{
 for(const [w,h] of [[320,568],[390,844],[815,348],[768,1024]]){
 const ctx=await browser.newContext({viewport:{width:w,height:h}}),p=await ctx.newPage();try{
 await setup(p);const button=p.locator('#se-settings');assert.ok(await button.isVisible());
 const r=await button.boundingBox();assert.ok(r.x>=0&&r.x+r.width<=w&&r.y>=0&&r.y+r.height<=h);
 await button.click();await p.locator('#se-settings-dialog').waitFor({state:'visible'});
 await p.waitForFunction(()=>window.__decoded===46,{timeout:15000});
 await p.locator('#se-volume').fill('35');assert.equal(await p.locator('#se-value').textContent(),'35%');
 await p.locator('[data-se-test]').click();await p.waitForFunction(()=>window.__se.length>0);
 await p.locator('#se-mute').check();const n=await p.evaluate(()=>window.__se.length);await p.locator('[data-se-test]').click();await p.waitForTimeout(350);assert.equal(await p.evaluate(()=>window.__se.length),n);
 await p.locator('[data-close-se]').click();assert.equal(await p.locator('#se-settings-dialog').isVisible(),false);
 await p.reload();await p.locator('#title-start').click();await p.locator('#se-settings').click();assert.equal(await p.locator('#se-volume').inputValue(),'35');assert.equal(await p.locator('#se-mute').isChecked(),true);
 }finally{await ctx.close()}
 }
});
test('CPU random battle plays two reveal cues and two timed strikes, then skip and progresses',async()=>{
 const ctx=await browser.newContext({viewport:{width:390,height:844}}),p=await ctx.newPage();try{
 await setup(p);await p.locator('[data-formation=random]').click();await p.locator('[data-act=start-cpu]').click();await p.locator('[data-act=random-next]').click();await p.locator('[data-support=boost]').click();await p.locator('[data-act=confirm-support]').click();
 await p.locator('.battle-phase').waitFor({timeout:25000});
 await p.locator('#battle-cutin').waitFor({state:'hidden',timeout:20000});
 await p.locator('#battle-start-cutin').waitFor({state:'hidden',timeout:20000});
 await p.locator('.hand [data-card]:not([disabled])').first().click();await p.locator('[data-act=confirm]').click();
 await p.locator('.staged-reveal[data-reveal-phase=base-strike-second]').waitFor({timeout:20000});
 await p.waitForFunction(()=>window.__se.filter(x=>x.stage==='base-strike-second').length>=2);
 const cues=await p.evaluate(()=>window.__se);
 for(const stage of ['first','second'])assert.equal(cues.filter(x=>x.stage===stage).length,1);
 for(const stage of ['base-strike-first','base-strike-second']){const a=cues.filter(x=>x.stage===stage);assert.equal(a.length,2);assert.ok(a[1].t-a[0].t>.16&&a[1].t-a[0].t<.4,JSON.stringify(a))}
 await p.locator('[data-act=skip-reveal]').click();await p.locator('.staged-reveal[data-reveal-phase=done]').waitFor();await p.locator('[data-act=reveal-next]').click();await p.locator('.battle-phase').waitFor({timeout:15000});
 }finally{await ctx.close()}
});

test('touchscreen click unlocks SE and BGM on the same native context; test shows playback result',async()=>{
 const ctx=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true}),p=await ctx.newPage();try{
 await setup(p);await p.locator('#se-settings').tap();
 await p.locator('[data-se-test]').tap();
 await p.getByText('攻撃音を再生しました。',{exact:true}).waitFor({timeout:15000});
 assert.equal(await p.evaluate(()=>window.__contexts),1);
 assert.ok(await p.evaluate(()=>window.__se.some(x=>x.duration>.45&&x.duration<.7)));
 await p.locator('#se-mute').check();await p.locator('[data-se-test]').tap();
 assert.match(await p.locator('#se-test-status').textContent(),/ミュート解除/);
 }finally{await ctx.close()}
});
