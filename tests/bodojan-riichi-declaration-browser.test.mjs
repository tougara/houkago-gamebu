import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright'),root=fileURLToPath(new URL('../',import.meta.url));
const types={'.html':'text/html','.css':'text/css','.js':'text/javascript','.mjs':'text/javascript','.webp':'image/webp','.svg':'image/svg+xml'};
for(const mode of ['plus','dx'])test(mode+' offline declaration deposit waits for Ron and result does not deduct a second thousand',async()=>{
 const server=createServer(async(req,res)=>{try{let p=path.join(root,new URL(req.url,'http://localhost').pathname);if(p.endsWith('/'))p+='index.html';const data=await readFile(p);res.writeHead(200,{'Content-Type':types[path.extname(p)]||'application/octet-stream'});res.end(data)}catch{res.writeHead(404);res.end()}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;
 try{
  browser=await chromium.launch({executablePath:process.env.BODO_CHROMIUM_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
  const p=await browser.newPage({viewport:{width:390,height:720},reducedMotion:'reduce'});await p.route(/\.(mp3|m4a|wav)(\?|$)/,r=>r.abort());const errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.goto('http://127.0.0.1:'+server.address().port+'/games/bodojan/'+mode+'/');
  await p.locator('#home-start').click();await p.frameLocator('#plus-match-frame').locator('#game').waitFor({state:'attached'});
  const f=p.frames().find(x=>x.url().includes('play.html'));await f.waitForFunction(()=>typeof S!=='undefined'&&!!S);
  const setup=()=>f.evaluate(mode=>{
   serial++;(typeof cancelScheduledStep==='function'?cancelScheduledStep:cancelPlusStep)();stopClock();closeDialog();S.phase='turn';S.turn=0;S.dealer=0;S.round=0;S.pending=null;S.dealStep=99;S.declare=true;S.dora=mode==='dx'?33:24;S.uraDora=S.dora;S.doras=[S.dora];S.uraDoras=[S.dora];S.deck=[21,22,23,24,24];S.cpuDifficulty='normal';S.requireYaku=false;S.dealerBonus=false;S.honbaBonus=false;S.hadCall=true;S.pot=2000;
   const decl=mode==='dx'?[0,1,2,9,10,11,18,19,20,27,13]:[0,1,2,7,8,9,21,5],wait=mode==='dx'?[0,1,2,3,4,5,6,7,8,13]:[3,4,5,10,11,12,5];
   S.players.forEach(q=>Object.assign(q,{score:25000,hand:[],melds:[],meldKinds:[],meldSources:[],meldCalled:[],river:[],reach:false,ippatsu:false,doubleReach:false,drawn:null,rinshan:false,furitenPassed:false}));S.players[0].hand=decl;S.players[0].drawn=decl.at(-1);S.players[1].hand=wait;
   S.players[0].score=liveWinScore(S.players[1],[...wait,decl.at(-1)],false).total;S.before=S.players.map(q=>q.score);selected=-1;document.body.classList.remove('plus-booting');render();
   return {score:S.players[0].score,index:decl.length-1};
  },mode);
  const {score,index}=await setup();
  const result=await f.evaluate(index=>{humanDiscard(index);(typeof cancelScheduledStep==='function'?cancelScheduledStep:cancelPlusStep)();const pending={score:S.players[0].score,pot:S.pot,reach:S.players[0].reach};resolveReactions();(typeof cancelScheduledStep==='function'?cancelScheduledStep:cancelPlusStep)();return {pending,phase:S.phase,score:S.players[0].score,reach:S.players[0].reach,marker:S.last.item.reach,pot:S.results[0].pot}},index);
  assert.deepEqual(result,{pending:{score,pot:2000,reach:true},phase:'result',score:0,reach:false,marker:false,pot:2000});
  const second=await setup();
  const passed=await f.evaluate(index=>{S.players[1].hand=[];humanDiscard(index);(typeof cancelScheduledStep==='function'?cancelScheduledStep:cancelPlusStep)();resolveReactions();(typeof cancelScheduledStep==='function'?cancelScheduledStep:cancelPlusStep)();return {score:S.players[0].score,pot:S.pot,reach:S.players[0].reach,marker:S.last.item.reach}},second.index);
  assert.deepEqual(passed,{score:second.score-1000,pot:3000,reach:true,marker:true});
  assert.deepEqual(errors,[]);
 }finally{await browser?.close();await new Promise(r=>server.close(r))}
});
