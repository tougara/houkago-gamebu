import {chromium} from 'playwright';
import {createServer} from 'node:http';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {resolve,sep,extname} from 'node:path';
const root=process.cwd(),group=process.env.AUDIT_GROUP||'phonePortrait';
const sizes={
 phonePortrait:[[320,568],[360,640],[375,667],[390,844],[412,915],[428,926]],
 phoneLandscape:[[568,320],[640,360],[667,375],[815,348],[844,390],[915,412]],
 tablet:[[600,960],[768,1024],[820,1180],[1024,1366],[960,600],[1024,768],[1180,820],[1366,1024]],
 pc:[[1024,600],[1280,720],[1366,768],[1440,900],[1920,1080],[900,1440]]
}[group];
let server=createServer(async(req,res)=>{const pathname=decodeURIComponent(new URL(req.url,'http://local').pathname);let file=resolve(root,'.'+pathname);if(!file.startsWith(root+sep))return res.writeHead(403).end();if(pathname.endsWith('/'))file=resolve(file,'index.html');try{const bytes=await readFile(file);res.writeHead(200,{'Content-Type':{'.html':'text/html','.css':'text/css','.js':'text/javascript','.mjs':'text/javascript','.png':'image/png','.webp':'image/webp'}[extname(file)]||'application/octet-stream'}).end(bytes)}catch{res.writeHead(404).end()}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base='http://127.0.0.1:'+server.address().port,browser=await chromium.launch({headless:true,args:['--no-sandbox']});
const ctx=await browser.newContext({viewport:{width:sizes[0][0],height:sizes[0][1]},reducedMotion:'reduce',hasTouch:group!=='pc'}),p=await ctx.newPage();
const dir='responsive-results/'+group;await mkdir(dir,{recursive:true});
const reports=[],seen=new Set(),errors=[];p.on('pageerror',e=>errors.push(String(e)));
await p.route('**/bgm/**',r=>r.abort()); // layout-only audit; no need to request music bytes
await p.addInitScript(()=>{let n=0x4c4142;Math.random=()=>{n=(n*1664525+1013904223)>>>0;return n/2**32}});
await p.clock.install({time:new Date('2027-01-01T00:00:00.000Z')});await p.clock.pauseAt(new Date('2027-01-01T00:00:00.100Z'));
async function run(ms=100){await p.clock.runFor(ms)}
async function visible(sel){return await p.locator(sel).first().isVisible()}
async function until(sel,limit=72){for(let i=0;i<limit;i++){if(await visible(sel))return;await run(250)}throw Error('missing '+sel+' at '+await p.locator('#app').getAttribute('data-phase'))}
async function tap(sel){await until(sel);await p.locator(sel).first().click({force:true});await run(32)}
async function close(sel){await tap(sel)}
async function scan(stage){
 if(seen.has(stage))return;seen.add(stage);
 for(const [width,height] of sizes){
  await p.setViewportSize({width,height});await p.waitForTimeout(55);await run(48);await p.waitForTimeout(25);
  const row=await p.evaluate(({stage,width,height})=>{
   const rect=e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,right:r.right,bottom:r.bottom}};
   const active=e=>{let n=e;while(n&&n.nodeType===1){const c=getComputedStyle(n);if(c.display==='none'||c.visibility==='hidden'||Number(c.opacity)===0||n.hidden)return false;n=n.parentElement}const r=e.getBoundingClientRect();return r.width>0&&r.height>0};
   const short=e=>e.id?'#'+e.id:e.getAttribute('data-act')?'[data-act='+e.getAttribute('data-act')+']':e.classList.length?'.'+[...e.classList].slice(0,2).join('.'):(e.tagName.toLowerCase()+':'+(e.textContent||'').trim().slice(0,22));
   const overlaps=[],clipped=[],occluded=[],small=[],unsafe=[],alignment=[];
   const dialogs=[...document.querySelectorAll('dialog[open]')].filter(active),dialog=dialogs.at(-1),cutin=[...document.querySelectorAll('#battle-cutin:not([hidden]),#battle-start-cutin:not([hidden])')].filter(active).at(-1);
   const scope=dialog||cutin||document.body;
   const intersects=(a,b)=>Math.min(a.right,b.right)-Math.max(a.x,b.x)>2&&Math.min(a.bottom,b.bottom)-Math.max(a.y,b.y)>2;
   const grids='.topbar,.brand-mode-grid,.brand-guide-grid,.hero-cast-stage,.formation-options,.phase-head,.draft-pool-grid,.cardgrid.hand,.random-team-cards,.random-teams,.support-grid,.trump-catalog-grid,.battle-info-controls,.catalog-tabs,.catalog-grid,.duel,.victory-cards,.intro-roster,.end-actions,.dialog-head,.final-support-choice,.final-support-secondary,.home-confirm-actions,.battle-support-columns,.history-pair,.reveal-actions,.scorebar,.pointsbar,.cutin-team-rosters';
   const parents=[...scope.querySelectorAll(grids)].filter(active);
   for(const g of parents){
    const children=[...g.children].filter(e=>active(e)&&!e.matches('.vs,.cutin-hero-backdrop,.victory-backdrop,.victory-confetti,.point-line'));
    const rr=children.map(e=>[short(e),rect(e)]);
    for(let i=0;i<rr.length;i++)for(let j=i+1;j<rr.length;j++)if(intersects(rr[i][1],rr[j][1]))overlaps.push([short(g),rr[i][0],rr[j][0],rr[i][1],rr[j][1]]);
   }
   const textsel='.card-name,.card-skill,.card-desc,.trump-card b,.trump-card small,.duel-number,.calc,.bonus,.character,.player-name,.duel-player-label,.cutin-title,.cutin-kicker,.cutin-sub,.team-intro-card b,.phase-head h2,.battle-info-controls b,.battle-info-controls small,.victory-team-heading h3,.brand-guide b';
   for(const e of scope.querySelectorAll(textsel))if(active(e)&&e.textContent.trim()){
    const c=getComputedStyle(e),dx=e.scrollWidth-e.clientWidth,dy=e.scrollHeight-e.clientHeight;
    if((dx>2&&/hidden|clip/.test(c.overflowX))||(dy>2&&/hidden|clip/.test(c.overflowY)))clipped.push([short(e),e.textContent.trim().slice(0,70),dx,dy,c.textOverflow,c.webkitLineClamp]);
   }
   const buttons=[...scope.querySelectorAll('button:not([disabled])')].filter(active);
   for(const e of buttons){
    const r=rect(e);
    if(r.x<-2||r.right>innerWidth+2)unsafe.push([short(e),r,'horizontal']);
    if(r.w<26||r.h<24)small.push([short(e),e.textContent.trim().slice(0,28),Math.round(r.w),Math.round(r.h)]);
    if(r.x>=0&&r.right<=innerWidth&&r.y>=0&&r.bottom<=innerHeight&&r.w>5&&r.h>5){
     const t=document.elementFromPoint(r.x+r.w/2,r.y+r.h/2);
     if(t&&!e.contains(t)&&!t.contains(e)&&(!dialog||dialog.contains(t)))occluded.push([short(e),short(t),r]);
    }
   }
   if(dialog){const r=rect(dialog);if(r.x<-2||r.right>innerWidth+2||r.y<-2||r.bottom>innerHeight+2)unsafe.push([short(dialog),r,'modal outside viewport'])}
   for(const crop of scope.querySelectorAll('.portrait-crop'))if(active(crop)){const img=crop.querySelector('img');if(!img||!active(img))continue;const a=rect(img),b=rect(crop);if(a.x<b.x-2||a.right>b.right+2)unsafe.push([short(crop),a,b,'horizontal artwork'])}
   if(scope.querySelectorAll('.duel-side.open-card').length===2){
    const l=scope.querySelector('.duel-side.p0'),r=scope.querySelector('.duel-side.p1');
    for(const sel of ['.duel-number','.calc','.bonus']){const a=l?.querySelector(sel),b=r?.querySelector(sel);if(a&&b&&active(a)&&active(b)&&Math.abs(rect(a).y-rect(b).y)>2)alignment.push([sel,Math.round(rect(a).y),Math.round(rect(b).y)])}
   }
   const bounds=['.topbar','.brand-hero','.hero-cast-stage','.brand-play','.phase-head','.draft-pool-grid','.cardgrid.hand','.support-grid','.duel','.reveal-actions','.victory-cards','.end-actions','#se-settings-dialog'].map(s=>{const e=document.querySelector(s);if(!e||!active(e))return null;const a=rect(e);return [s,...[a.x,a.y,a.w,a.h].map(Math.round)]}).filter(Boolean);
   return {stage,width,height,phase:document.querySelector('#app')?.dataset.phase,dialog:dialog?.id||null,horizontal:Math.max(0,document.documentElement.scrollWidth-innerWidth),heightOverflow:Math.max(0,document.documentElement.scrollHeight-innerHeight),overlaps,clipped,occluded,small,unsafe,alignment,bounds};
  },{stage,width,height});
  reports.push(row);
  const issue=row.horizontal>2||row.overlaps.length||row.unsafe.length||row.alignment.length||row.occluded.length;
  if(issue&&reports.filter(r=>r.stage===stage&&(r.horizontal>2||r.overlaps.length||r.unsafe.length||r.alignment.length||r.occluded.length)).length<=2){await p.screenshot({path:dir+'/'+stage+'-'+width+'x'+height+'.png',animations:'disabled'}).catch(()=>{})}
 }
}
try{
 await p.goto(base+'/games/bodo-battle-v4/?v=38');await until('.brand-v21');if(await visible('#title-start')){await scan('title-start');await tap('#title-start')}await scan('home');
 await tap('#se-settings');await scan('sound-settings');await close('[data-close-se]');
 await tap('#rules');await scan('rules');await close('#rules-dialog .primary[data-close-rules]');
 await tap('[data-act=catalog]');await scan('char-list');await tap('[data-catalog-card]:visible');await scan('char-detail');await close('#card-detail-dialog [data-close-detail]');await close('[data-close-catalog]');
 await tap('[data-act=support-catalog]');await scan('trump-list');await tap('[data-trump-preview]');await scan('trump-detail');await close('[data-close-support-detail]');await close('[data-close-support-catalog]');
 await tap('[data-act=effects]');await scan('effects');await tap('[data-sample-card]');await scan('skill-stance');await run(760);await scan('skill-impact');await tap('#battle-cutin .cutin-skip');await tap('[data-sample-support]');await scan('trump-stance');await run(750);await scan('trump-impact');await tap('#battle-cutin .cutin-skip');await tap('[data-act=go-home]');
 await tap('[data-act=start-local]');await scan('match-plan');await run(8200);await until('.draft-phase');await scan('draft');await until('#app:not([inert]) [data-card]');await tap('#app [data-card]:not([disabled])');await scan('draft-pick-detail');await tap('#detail-confirm');await run(2200);await scan('draft-one-pick');await tap('#home');await scan('home-exit-confirm');await tap('[data-home-confirm]');
 await until('.brand-v21');await tap('[data-formation=random]');await tap('[data-act=start-cpu]');await scan('random-intro');await tap('[data-act=random-next]');await scan('trump-select');const rosterWasOpen=await p.locator('#support-rosters').evaluate(el=>el.open);await tap('#support-rosters summary');await scan(rosterWasOpen?'trump-rosters-folded':'trump-rosters-expanded');await tap('#support-rosters summary');await tap('[data-support=boost]');await tap('[data-act=confirm-support]');await run(2200);await until('.battle-cutin.battle-start:not([hidden])');await run(2100);await scan('team-intro');await until('#battle-start-cutin:not([hidden])',24);await scan('battle-start');await run(2400);await until('.battle-phase');
 for(let round=1;round<=5;round++){
  await run(2400);await until('.battle-phase');await scan('battle-select');
  if(round===2){for(const kind of ['history','opponent','support']){await tap('[data-battle-info='+kind+']');await scan('battle-'+kind);await close('[data-close-battle-info]')}}
  await tap('.hand [data-card]:not([disabled])');await scan('battle-selected');await tap('[data-act=confirm]');
  if(round===5&&await visible('#final-support-confirm-dialog')){await scan('last-trump-reminder');await tap('[data-final-support-detail]');await scan('last-trump-detail');await close('#support-detail-dialog [data-close-support-detail]');await tap('[data-final-support-skip]')}
  await until('.staged-reveal',100);
  for(let i=0;i<250;i++){
   const phase=await p.locator('.staged-reveal').getAttribute('data-reveal-phase');
   if(phase==='done'){await scan('reveal-done');break}
   if(['first','second','base-strike-first','base-strike-second','ability','skill-strike','support','final','decision','verdict'].includes(phase))await scan('reveal-'+phase);
   await run(250);
  }
  await until('.staged-reveal[data-reveal-phase=done]');await tap('[data-act=reveal-next]');
 }
 await run(3000);await until('.victory-page');await scan('victory');await tap('[data-act=end-detail]');await scan('result-history');await tap('#result-detail-dialog [data-view-card]');await scan('result-card');
}catch(e){errors.push(String(e));console.log('AUDIT FLOW ERROR',String(e))}
finally{
 await writeFile(dir+'/report.json',JSON.stringify({group,sizes,stages:[...seen],reports,errors},null,2));
 console.log('AUDIT_SUMMARY',JSON.stringify({group,stages:[...seen],screens:reports.length,errors,horizontal:reports.filter(x=>x.horizontal>2).length,overlaps:reports.filter(x=>x.overlaps.length).length,unsafe:reports.filter(x=>x.unsafe.length).length,alignment:reports.filter(x=>x.alignment.length).length,clipped:reports.filter(x=>x.clipped.length).length,small:reports.filter(x=>x.small.length).length}));
 for(const r of reports)if(['trump-select','reveal-done'].includes(r.stage))console.log('AUDIT_LAYOUT',JSON.stringify({stage:r.stage,size:r.width+'x'+r.height,overflow:r.heightOverflow,bounds:r.bounds,small:r.small})); 
 for(const r of reports)if(r.horizontal>2||r.overlaps.length||r.unsafe.length||r.alignment.length||r.clipped.length)console.log('AUDIT_FINDING',JSON.stringify({stage:r.stage,size:r.width+'x'+r.height,horizontal:r.horizontal,overlaps:r.overlaps.slice(0,3),unsafe:r.unsafe.slice(0,3),alignment:r.alignment,clipped:r.clipped.slice(0,3)}));
 await browser.close();await new Promise(r=>server.close(r));
}
