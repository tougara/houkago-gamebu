import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const html=readFileSync(new URL('../games/bodojan/index.html',import.meta.url),'utf8');
const layout=html.slice(html.indexOf('function fitHandLayout('),html.indexOf('let riverColumns='));
const clamp=(x,min,max)=>Math.max(min,Math.min(max,x));
const vars=new Map(),rootVars=new Map();
let riverResizes=0;
const row={clientWidth:0,clientHeight:0,style:{setProperty(k,v){vars.set(k,parseFloat(v))}}};
const context={innerWidth:688,innerHeight:294,window:{},document:{documentElement:{style:{setProperty(k,v){rootVars.set(k,v)}}}},$(id){return id==='self-seat'?null:row},getComputedStyle:()=>({paddingLeft:'1px',paddingRight:'1px',paddingTop:'1px',paddingBottom:'4px'}),sizeRivers(){riverResizes++}};
vm.createContext(context);vm.runInContext(layout,context);

function geometry(w,h){
 const landscape=w>h,game=Math.min(w,1800)-12;
 if(landscape){
  const narrow=w<=560;
  const left=narrow?clamp(w*.16,65,90):clamp(w*.165,94,225);
  const right=narrow?clamp(w*.21,85,119):clamp(w*.20,119,280);
  const hud=h<=380?clamp(h*.10,27,38):clamp(h*.09,32,58);
  return {width:game-left-right-(narrow?6:8),height:clamp(h*.26,72,170),paddingTop:Math.max(1,hud-7-4)};
 }
 return {width:game,height:h<=500?51:clamp(w*.155,50,114)};
}

test('nine physical tiles and own panel fit narrow, landscape-phone, portrait, tablet and desktop hand rows',()=>{
 for(const [w,h] of [[320,450],[360,640],[390,844],[412,800],[540,720],[768,1024],[640,245],[688,294],[800,360],[500,260],[1024,768],[1180,820],[1366,768],[1920,1080],[2732,2048]]){
  const g=geometry(w,h);
  row.clientWidth=Math.floor(g.width);row.clientHeight=Math.floor(g.height);
  context.getComputedStyle=()=>({paddingLeft:'1px',paddingRight:'1px',paddingTop:String(g.paddingTop??1)+'px',paddingBottom:'4px'});
  context.innerWidth=w;context.innerHeight=h;
  context.window.visualViewport={width:w,height:h,scale:1};
  vm.runInContext('resizeGame()',context);
  const mine=vars.get('--fit-mine'),tw=vars.get('--fit-tile'),th=vars.get('--fit-tile-height');
  assert.ok(tw>0&&th>0,`${w}x${h}: tile has a physical size`);
  if(! (w>h))assert.equal(mine,0);
  assert.ok(mine+tw*9+30<=row.clientWidth-2+.001,`${w}x${h}: nine tiles plus draw gap fit`);
  assert.ok(th+8<=row.clientHeight-(g.paddingTop??1)-4+.001,`${w}x${h}: tile height plus lift fits`);
  assert.ok(Math.abs(tw/th-.72)<.00001);
  assert.equal(rootVars.get('--viewport-height'),h+'px');
 }
});
test('visible viewport changes update geometry, independently of game state or modern CSS units',()=>{
 const start=riverResizes;
 context.innerWidth=1024;context.innerHeight=768;context.window.visualViewport={width:1024,height:690,scale:1};
 row.clientWidth=610;row.clientHeight=160;
 vm.runInContext('resizeGame()',context);
 const before=vars.get('--fit-tile');
 assert.equal(rootVars.get('--viewport-height'),'690px');
 context.innerWidth=390;context.innerHeight=844;context.window.visualViewport={width:390,height:720,scale:1};
 row.clientWidth=378;row.clientHeight=85;
 vm.runInContext('resizeGame()',context);
 assert.ok(vars.get('--fit-tile')<before);
 assert.equal(rootVars.get('--viewport-height'),'720px');
 assert.equal(riverResizes,start+2);
 context.window.visualViewport=undefined;
 vm.runInContext('resizeGame()',context);
 assert.equal(rootVars.get('--viewport-height'),'844px');
});

test('viewport preview scales the entire simulated screen, including its border, into the real host',()=>{
 const preview=readFileSync(new URL('./bodojan-viewport.html',import.meta.url),'utf8');
 const ctx=vm.createContext({});
 vm.runInContext(preview.slice(preview.indexOf('function previewFit('),preview.indexOf('function fit()')),ctx);
 const fit=vm.runInContext('previewFit',ctx);
 for(const [w,h] of [[390,720],[320,450],[688,294],[640,245],[1024,768],[768,900]]){
  for(const [aw,ah] of [[304,365],[374,530],[640,230],[1008,690],[1300,850]]){
   const f=fit(w,h,aw,ah);
   assert.ok(f.scale>0&&f.scale<=1);
   assert.ok(f.width<=aw+.00001&&f.height<=ah+.00001);
   assert.ok(Math.abs(f.width/f.height-(w+2)/(h+2))<.000001);
  }
 }
 assert.equal(fit(390,720,1000,900).scale,1);
});

test('portrait side windows use one fixed nine-tile projection, independent of hand and river',()=>{
 const style=new Map();
 const nodes={table:{getBoundingClientRect:()=>({top:50}),style:{setProperty(k,v){style.set(k,parseFloat(v))}}},'side-seat-probe':{getBoundingClientRect:()=>({top:240})}};
 for(const side of ['left','right'])nodes[side]={offsetHeight:45};
 let portrait=true;
 let doraPositions=0;const ctx=vm.createContext({matchMedia:()=>({matches:portrait}),$:id=>nodes[id],positionPortraitDora:()=>doraPositions++});
 vm.runInContext(html.slice(html.indexOf('function positionPortraitSeats('),html.indexOf('function fitCenterPanel(')),ctx);
 vm.runInContext('positionPortraitSeats()',ctx);
 assert.equal(style.get('--portrait-side-top'),135);
 for(const side of ['left','right']){
  nodes['backs-'+side]={getBoundingClientRect:()=>({top:160})};
  nodes['river-'+side]={getBoundingClientRect:()=>({top:100})};
 }
 vm.runInContext('positionPortraitSeats()',ctx);
 assert.equal(style.get('--portrait-side-top'),135);
 nodes['side-seat-probe'].getBoundingClientRect=()=>({top:180});
 vm.runInContext('positionPortraitSeats()',ctx);
 assert.equal(style.get('--portrait-side-top'),75);
 portrait=false;style.clear();vm.runInContext('positionPortraitSeats()',ctx);
 assert.equal(style.size,0);
 assert.doesNotMatch(html,/#backs-left:has\(i:nth-child\(9\)\)/);
 assert.match(html,/#plane #backs-left\{left:var\(--side-rail-inset\);top:50%\}/);
 assert.match(html,/#plane #backs-right\{left:calc\(100% - var\(--side-rail-inset\)\);top:50%\}/);
 assert.match(html,/let sideEdge=sideHandClearance\(stand\)/);
 for(const stand of [10,15,25,42]){
  assert.ok(vm.runInContext('sideHandClearance('+stand+')',ctx)>=3+stand+8+Math.min(9,stand*.35)-1e-9);
 }
});

test('home buttons can wrap instead of clipping and riichi tiles face the opposite direction',()=>{
 assert.match(html,/\.home-screen \.home-actions button\{white-space:normal;overflow-wrap:anywhere/);
 assert.match(html,/\.home-screen \.home-actions button\.gold\{font-size:clamp\(10px,3\.9vw,19px\)/);
 assert.match(html,/#plane \.tile\.riichi\{transform:rotate\(-90deg\)/);
});

test('table HUD tracks front edge without phase-dependent geometry and preserves short-screen gutters',()=>{
 const fit=vm.runInContext('fitTableHud',context);
 const samples=[
  {table:{width:378,height:450,left:6,bottom:520},plane:{width:370,bottom:515},game:{left:0,top:0},height:35},
  {table:{width:308,height:240,left:6,bottom:290},plane:{width:304,bottom:280},game:{left:0,top:0},height:34},
  {table:{width:628,height:110,left:6,bottom:156},plane:{width:390,bottom:157},game:{left:0,top:0},height:29},
  {table:{width:1012,height:512,left:6,bottom:615},plane:{width:642,bottom:612},game:{left:0,top:0},height:42},
  {table:{width:378,height:580,left:6,bottom:650},plane:{width:370,bottom:584},game:{left:0,top:0},height:35}
 ];
 for(const {table,plane,game,height} of samples){
  const f=fit(table,plane,game,height);
  assert.ok(f.width<=table.width);
  assert.ok(f.shift<=0);
  assert.ok(table.bottom+f.shift+1>=Math.min(table.bottom,plane.bottom+9));
  assert.ok(f.top+height<=table.bottom-game.top);
  assert.ok(f.width+2*f.gutter<=table.width);
  assert.deepEqual(f,fit(table,plane,game,height)); // no decision flag or clock state
 }
 assert.match(html,/<\/main><div id="table-hud"><div id="boardclock"/);
 assert.match(html,/#table-hud #decision \.decision-buttons\{[^}]*grid-template-columns:minmax\(0,1\.55fr\) minmax\(0,1fr\)/);
 assert.match(html,/#table-hud #decision \.decision-buttons \.decision-skip\{height:78%/);
 assert.match(html,/#table-hud #decision\{grid-column:2;justify-self:center/);
 assert.match(html,/#table-hud #boardclock\{grid-column:3;justify-self:end/);
 assert.match(html,/body\[data-edition="classic"\]\{background:radial-gradient/);
 assert.match(html,/#flash>span\{[^}]*white-space:nowrap/);
 assert.match(html,/f\.style\.setProperty\('--flash-length',Math\.max\(2,Array\.from\(t\)\.length\)\)/);
});

test('role filters wrap without cropping, and central status has no duplicate player score nodes',()=>{
 const center=html.match(/<div id="center">([\s\S]*?)<\/div><\/div><div id="left"/)?.[1];
 assert.ok(center);
 assert.doesNotMatch(center,/class="cs"|id="cs-/);
 assert.match(center,/id="wall"/);
 assert.match(center,/id="pot"/);
 assert.match(center,/id="status"/);
 assert.doesNotMatch(html,/\$\('cs-'\+key\)/);
 assert.match(html,/\.role-tabs\{grid-template-columns:repeat\(4,minmax\(0,1fr\)\)\}/);
 assert.match(html,/\.roles-head>button\{[^}]*white-space:nowrap/);
});

test('landscape reclaims the full HUD height except a 7px gap without moving controls into the hand',()=>{
 const override=html.slice(html.indexOf('/* v0.43: use the space'),html.indexOf('</style></head>'));
 assert.match(override,/--hud-slot:7px;grid-template-rows:calc\(var\(--seat-h\) \+ 2px\) minmax\(0,1fr\) var\(--hud-slot\)/);
 assert.match(override,/#table-hud #decision\{pointer-events:auto;align-self:start/);
 assert.match(override,/#table-hud #boardclock\{position:absolute;grid-column:3;grid-row:1/);
 assert.match(override,/#handrow\{padding-top:max\(1px,calc\(var\(--hud-h\) - var\(--hud-slot\) - 4px\)\)/);
});

test('portrait own and CPU seats share the same card geometry, with a dedicated hand row',()=>{
 assert.match(html,/#game header>#top,#game #table>\.side,#game #handrow \.mine\{height:var\(--portrait-seat-h\);width:var\(--portrait-seat-w\)/);
 assert.match(html,/#game #handrow \.mine\{position:absolute;left:0;bottom:calc\(100% \+ 4px\)/);
 assert.match(html,/#handrow\{grid-area:3\/1\/4\/3\}/);
 assert.match(html,/seat\.className='mine seat';row\.prepend\(seat\)/);assert.match(html,/basePatchHTML\(seat,seatInfo\(p,0\)\)/);
 assert.match(html,/basePatchHTML\(el,seatInfo\(p,i\)\)/);
 assert.match(html,/#handrow \.handtile \.name\{[^}]*line-height:1\.25/);
});
test('tile inventory shows every physical tile in its color row, with edition-specific names',()=>{
 const code=html.slice(html.indexOf('function tileInventoryContent('),html.indexOf('function showTileInventory('));
 const copies=[9,9,9,9,9,9,3,3,3,3,3,3,3,3,1];
 const colors=[0,1,2,3,4,5,6,6,6,7,7,7,8,8,9];
 let classic=false;
 const ctx=vm.createContext({copies,TYPES:copies.map((_,i)=>({n:i,c:colors[i]})),COLORS:Array.from({length:10},(_,i)=>'#'+i),tile:(t,cl)=>'<i class="'+cl+'" data-tile="'+t+'">'+(classic?'classic':'public')+t+'</i>'});
 vm.runInContext(code,ctx);
 for(const edition of [false,true]){
  classic=edition;const markup=vm.runInContext('tileInventoryContent()',ctx);
  assert.match(markup,/全 15種類・79枚/);
  const rows=[...markup.matchAll(/<section class="inventory-group" data-color="(\d+)"[^>]*>(.*?)<\/section>/g)];
  assert.equal(rows.length,10);
  assert.deepEqual(rows.map(r=>[...r[2].matchAll(/data-tile="(\d+)"/g)].length),[9,9,9,9,9,9,9,9,6,1]);
  for(const [,c,row] of rows)assert.ok([...row.matchAll(/data-tile="(\d+)"/g)].every(t=>colors[+t[1]]===+c));
  assert.deepEqual([...rows[7][2].matchAll(/data-tile="(\d+)"/g)].map(t=>+t[1]),[9,9,9,11,11,11,10,10,10]);
  assert.deepEqual(copies.map((_,i)=>[...markup.matchAll(new RegExp('data-tile="'+i+'"','g'))].length),copies);
  assert.match(markup,edition?/classic14/:/public14/);
  const overview=vm.runInContext("tileInventoryContent('types')",ctx);
  assert.equal((overview.match(/data-tile=/g)||[]).length,15);
  assert.equal((overview.match(/class="inventory-count">9枚/g)||[]).length,6);
  assert.equal((overview.match(/class="inventory-count">3枚/g)||[]).length,8);
  assert.equal((overview.match(/class="inventory-count">1枚/g)||[]).length,1);
 }
 assert.match(html,/\.inventory-grid\{display:grid;grid-template-columns:repeat\(9,minmax\(0,1fr\)\)/);
});

test('center status is in a flat foreground layer outside the isolated 3D scene',()=>{
 assert.match(html,/<div id="center-anchor" aria-hidden="true"><\/div>(?:<i id="edge-[lr][tb]" class="plane-edge-probe" aria-hidden="true"><\/i>){4}<\/div><\/div><div id="center">/);
 assert.match(html,/let cy=\$\('center-anchor'\)\.offsetHeight\/2\+\(landscape\?[^;]+:5\);let cw=\$\('center-anchor'\)\.offsetWidth\/2\+\(landscape\?7\.5:6\)/);
 assert.match(html,/#table #center\{position:absolute;[^}]*transform:translateZ\(0\);transform-style:flat;isolation:isolate;z-index:4/);
 assert.match(html,/#table-scene\{position:absolute;inset:0;z-index:0;isolation:isolate;transform-style:flat;[^}]*transform:translateZ\(0\)/);
 assert.match(html,/<main id="table"><div id="table-scene"><div id="plane"/);
 assert.doesNotMatch(html,/#center::before|#center::after/);
 assert.match(html,/clip-path:polygon\(var\(--center-slant-l,0px\) 0,calc\(100% - var\(--center-slant-r,0px\)\) 0,100% 100%,0 100%\)/);
 const ctx=vm.createContext({});
 vm.runInContext(html.slice(html.indexOf('function fitCenterPanel('),html.indexOf('function sizeCenterPanel(')),ctx);
 assert.deepEqual(JSON.parse(JSON.stringify(vm.runInContext('fitCenterPanel({left:300,top:240,width:172,height:48},{left:10,top:80})',ctx))),{x:290,y:160,w:172,h:48});
 const slants=vm.runInContext("fitCenterSlants({w:172,h:48},{left:40,top:10},{left:10,top:110},{left:150,top:10},{left:180,top:110})",ctx);
 assert.ok(Math.abs(slants.l-4.3)<1e-9&&Math.abs(slants.r-4.3)<1e-9);
 assert.ok(Math.abs(slants.il-4.3*(48-2.8)/48)<1e-9);
 // Gentle trapezoid, even in a very compressed landscape viewport or on a tablet.
 for(const [w,h,slope] of [[100,34,.1],[132,29,.75],[172,52,.3],[80,28,1.4],[172,45,0]]){
  const sl=vm.runInContext(`fitCenterSlants({w:${w},h:${h}},{left:100,top:0},{left:${100-100*slope},top:100},{left:200,top:0},{left:${200+100*slope},top:100})`,ctx);
  assert.ok(sl.l>=0&&sl.r>=0&&sl.l+sl.r<=w*.05+1e-9);
  assert.ok(Math.abs(sl.l-sl.r)<1e-9);
  assert.ok(sl.l/h<=slope*.55+1e-9);
 }
});
test('role reference keeps the return and score tabs outside the only scroll region and permits swipes starting on tiles',()=>{
 assert.match(html,/class="role-tabs"[^\n]*<div class="reference-scroll"><div class="role-sheets">/);
 assert.match(html,/\.panel\[data-view="roles"\]\{height:calc\(var\(--viewport-height,100vh\) - 16px\)\}/);
 assert.match(html,/\.panel\[data-view="roles"\] \.role-tabs\{position:static;flex:none\}/);
 assert.match(html,/\.reference-scroll\{[^}]*min-height:0;[^}]*overflow-y:auto/);
 assert.match(html,/\.reference-scroll \.tile,\.reference-scroll \.tile img\{touch-action:pan-y/);
 assert.match(html,/\.introtitle\{position:relative;[^}]*width:min\(94%,460px\)/);
});
test('offline listing includes a single-player CPU card and a real cover image',()=>{
 const catalog=readFileSync(new URL('../games/index.html',import.meta.url),'utf8');
 const favorites=readFileSync(new URL('../games/favorites.js',import.meta.url),'utf8');
 assert.match(catalog,/href="bodojan\/" data-player-min="1" data-player-max="1"[^>]*data-game-card/);
 assert.match(catalog,/<span id="gameCount">10<\/span>/);
 assert.match(catalog,/src="bodojan\/cover\.webp"/);
 assert.match(favorites,/'bodojan':/);
 assert.equal(readFileSync(new URL('../games/bodojan/cover.webp',import.meta.url)).subarray(8,12).toString(),'WEBP');
});

test('compact home keeps the two play actions and four reference/settings links together, with advanced match fields separate',()=>{
 const home=html.slice(html.indexOf('function home('),html.indexOf('const matchKeys='));
 const main=home.slice(home.indexOf('id="homeScreen"'),home.indexOf('id="matchSettingsScreen"'));
 for(const label of ['CPU対戦スタート','オンライン対戦','役一覧','ルール','牌・卓','音量設定','対局設定','使用キャラクター'])assert.ok(main.includes(label),label);
 for(const key of ['count','length','multi','limit','furiten']){assert.ok(!main.includes('id="'+key+'"'));assert.ok(home.includes('id="'+key+'"'))}
 assert.match(html,/\.compact-home\.hide,\.compact-sub\.hide\{display:none\}/);
 assert.match(html,/\.audio-levels\{grid-template-columns:repeat\(2,minmax\(0,1fr\)\)\}/);
});

test('SE and auto-win have fixed grid slots rather than label-dependent wrapping',()=>{
 assert.match(html,/#actions \.game-controls\{display:grid;grid-template-columns:minmax\(0,1.58fr\) minmax\(0,1fr\);(?:align-items:stretch;)?gap:3px;width:100%/);
 assert.match(html,/#actions \.game-controls button\{grid-column:auto;margin:0;width:100%;min-width:0;[^}]*white-space:nowrap;overflow:hidden;text-overflow:ellipsis/);
 assert.match(html,/\.audio-switch \[data-se-toggle\],\.online-head-actions \[data-se-toggle\]\{width:6.5em;flex:0 0 6.5em/);
});

test('online lobby has a roster-first home, a detail sheet and fixed action footer',()=>{
 const online=readFileSync(new URL('../games/bodojan/online-mode.js',import.meta.url),'utf8');
 const css=readFileSync(new URL('../games/bodojan/online-setup.css',import.meta.url),'utf8');
 assert.match(online,/function renderOnlineLobby\(g,room,session,isConnected,notice/);
 assert.match(online,/<h2>'\+gameTitleSpan\(\)\+'<small>オンライン<\/small><\/h2>/);
 assert.match(online,/renderOnlineLobby\(g,room,session,connected\(\),notice,busy\)/);
 assert.match(online,/class="bodo-lobby-players"/);
 assert.match(online,/id="bodo-setup-settings"/);
 assert.match(online,/class="bodo-lobby-readonly"/);
 assert.match(html,/href="\.\/online-setup\.css\?v=\d+"/);
 assert.match(css,/#panel\[data-view="online-setup"\]\.online-lobby-panel,.*online-detail/s);
 assert.match(css,/max-height:calc\(100dvh - 14px\)/);
 assert.match(css,/\.bodo-lobby-players\{display:grid;grid-template-columns:repeat\(4,minmax\(0,1fr\)\)/);
 assert.match(css,/\.bodo-lobby-players,.*grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
 assert.match(css,/\.bodo-lobby-footer\{flex:none;display:flex/);
 assert.match(css,/\.bodo-lobby-detail-body\{[^}]*overflow:auto/);
 assert.match(css,/\.bodo-lobby-detail-footer\{[^}]*flex:none/);
});

test('end rankings budget card and hero dimensions against the visible viewport, independent of score transfer',()=>{
 const css=html.slice(html.indexOf('/* v0.53: independent lobby header'));
 assert.match(css,/\.panel\[data-view="end"\]\{[^}]*max-height:calc\(var\(--viewport-height,100vh\) - 16px\)/);
 assert.match(css,/\.panel\[data-view="end"\] \.rankbar\{display:grid;grid-template-columns:auto auto minmax\(0,1fr\) auto auto/);
 assert.match(css,/\.panel\[data-view="end"\] \.final-placements\{grid-template-columns:minmax\(0,1fr\)\}/);
 assert.match(css,/\.panel\[data-view="end"\] #final-home\{justify-self:center/);
 const preview=readFileSync(new URL('./bodojan-viewport.html',import.meta.url),'utf8');
 assert.match(preview,/<option value="online-lobby">オンライン待機画面<\/option>/);
 assert.match(preview,/<option value="final">終局・最終順位<\/option>/);
});

test('final replay and exit share one responsive footer row, with replay emphasized',()=>{
 assert.match(html,/\.panel\[data-view="end"\] \.final-actions\{display:grid;grid-template-columns:minmax\(0,1.4fr\) minmax\(0,1fr\)/);
 assert.match(html,/<button id="final-rematch" class="gold" onclick="rematch\(\)"/);
 assert.match(html,/<button id="final-home" onclick="returnHome\(\)"/);
 assert.match(html,/BodojanResults\.finalMarkup\([^;]+actions:finalActions/);
 const resultFlow=readFileSync(new URL('../games/bodojan/result-flow.js',import.meta.url),'utf8');assert.match(resultFlow,/actions\(150\+list.length\*620\)/);
});


test('round banner is deliberately above the flat felt center, has a distinct last-round treatment, and can be previewed',()=>{
 assert.match(html,/#round-banner\{position:absolute;z-index:9;left:50%;top:var\(--round-banner-y,50%\)/);
 assert.match(html,/#round-banner\[data-final="true"\]::before/);
 assert.match(html,/showRoundBanner\(\);later\(dealNext,ROUND_BANNER_MS\)/);
 const preview=readFileSync(new URL('./bodojan-viewport.html',import.meta.url),'utf8');
 assert.match(preview,/<option value="round-banner">局名テロップ<\/option>/);
 assert.match(preview,/<option value="all-last">オーラス演出<\/option>/);
});

test('river volumes share the hand ivory material and perpendicular physical sides, independent of seat rotation',()=>{
 assert.match(html,/--tile-side-light:#b7a88c;--tile-side-dark:#86785e/);
 assert.match(html,/box-shadow:0 2px 0 var\(--tile-side-light,#b7a88c\),0 4px 0 var\(--tile-side-dark,#86785e\)/);
 const css=html.slice(html.indexOf('/* v0.58: actual rectangular tile volumes'),html.indexOf('</style>'));
 assert.match(css,/--river-depth:calc\(var\(--rt,18px\)\*\.43\)/);
 assert.match(css,/#plane \.river,#plane \.river-row,#plane \.river-cell\{transform-style:preserve-3d\}/);
 assert.match(css,/\.river-face\{[^}]*transform:translateZ\(var\(--river-depth\)\)/);
 assert.match(css,/\.river-side\.front\{top:100%;transform:translateZ\(var\(--river-depth\)\) rotateX\(-90deg\)/);
 assert.match(css,/\.river-side\.rear\{top:0;transform:rotateX\(90deg\)/);
 assert.match(css,/\.river-side\.left\{left:0;transform:rotateY\(-90deg\)/);
 assert.match(css,/\.river-side\.right\{left:100%;transform:translateZ\(var\(--river-depth\)\) rotateY\(90deg\)/);
 assert.match(css,/\.tile\.riichi\{--river-angle:-90deg;transform:translate\(var\(--river-shift-x\),var\(--river-shift-y\)\) rotate\(var\(--river-angle\)\)/);
 assert.doesNotMatch(html,/--river-depth-step|--depth-shadow|--river-row-layer|--river-layer/);
 assert.match(css,/\.tile\.last \.river-face\{outline:1.5px solid/);
 assert.match(css,/\.tile\.win-tile \.river-face\{outline:2px solid/);
 assert.match(html,/source\.querySelector\('\.river-face'\)\|\|source/);
 assert.match(html,/riverTile\(x\.t,/);
 const ctx=vm.createContext({TYPES:[{n:'boss',c:0}],COLORS:['red'],ART:{boss:'tile.webp'},TILE_ART_WIDTHS:{boss:218},displayName:()=> 'ボス'});
 vm.runInContext(html.slice(html.indexOf('function tile(t,'),html.indexOf('function pop(html,type)')),ctx);
 const normal=vm.runInContext("tile(0,'handtile')",ctx), river=vm.runInContext("riverTile(0,'riichi last')",ctx);
 assert.ok(!normal.includes('river-face')&&!normal.includes('river-side'));
 assert.match(river,/class="tile riichi last"[^>]*data-tile="0"/);
 assert.equal((river.match(/class="river-face"/g)||[]).length,1);
 assert.equal((river.match(/class="river-side /g)||[]).length,4);
 assert.match(river,/<div class="river-face"><div class="art">/);
 for(const rt of [5,10,15,30,55])assert.ok(Math.abs(rt*.43/rt-.43)<1e-9);
});
