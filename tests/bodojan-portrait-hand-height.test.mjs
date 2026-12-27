import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const css=readFileSync(new URL('../games/bodojan/table-viewport.css',import.meta.url),'utf8');
function loadFit(file){
 const source=readFileSync(new URL(file,import.meta.url),'utf8');
 const context=vm.createContext({});
 vm.runInContext(source.slice(source.indexOf('function fitHandLayout('),source.indexOf('function desktopTileLayout(')),context);
 return context.fitHandLayout;
}
const base=loadFit('../games/bodojan/index.html'),plus=loadFit('../games/bodojan/plus/play.html');
const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
function dimensions(w,h,visualH=h){
 // Same lengths as shared portrait CSS; below-old-play-area spare only.
 const play=Math.min(visualH,1.7*w);
 const top=Math.max(0,(visualH-play)/2);
 const extra=w<=599&&h>=501?Math.min(.06*w,30,top):0;
 const row=h<=500?51:clamp(.155*w,50,114);
 return {play,top,extra,row,game:play+extra,hand:row+extra};
}
test('portrait expansion has a bounded budget, keeps perspective scale independent, and applies only on phone portrait',()=>{
 assert.match(css,/--portrait-play-height:\s*min\(var\(--viewport-height, 100vh\), 170vw\)/);
 assert.match(css,/--viewport-vh:\s*calc\(var\(--portrait-play-height\) \/ 100\)/);
 assert.match(css,/height:\s*calc\(var\(--portrait-play-height\) \+ var\(--portrait-hand-extra\)\)/);
 assert.match(css,/@media \(orientation: portrait\) and \(max-width: 599px\) and \(min-height: 501px\)/);
 assert.match(css,/--portrait-hand-extra: min\(6vw, 30px, max\(0px, calc\(\(var\(--viewport-height, 100vh\) - var\(--portrait-play-height\)\) \/ 2\)\)\)/);
 assert.match(css,/--portrait-hand-h: calc\(clamp\(50px,15\.5vw,114px\) \+ var\(--portrait-hand-extra\)\)/);
 for(let w=280;w<=1000;w+=8)for(let h=w+1;h<=2300;h+=13){
  for(const visualH of [h,Math.max(210,h-112)]){
   const g=dimensions(w,h,visualH);
   assert.ok(g.top+g.game<=visualH+1e-6);
   assert.ok(Math.abs(g.game-g.hand-(g.play-g.row))<1e-6,'the table and every other row keep their old height');
   assert.ok(g.extra<=30&&g.extra<=g.top);
   if(w>=600||h<=500||visualH<=1.7*w)assert.equal(g.extra,0);
  }
 }
});
test('both real tile fitters enlarge when spare height is available, but stay within all width and lift budgets',()=>{
 for (const [w,h] of [[320,450],[320,568],[360,640],[390,660],[390,776],[390,844],[412,800],[430,932],[540,900],[599,1250],[600,1250],[768,1024],[1024,1366]]){
  const g=dimensions(w,h),width=w-14; // game padding 6 each side, hand padding 1 each side
  const oldH=g.row-7,newH=g.hand-7;
  for (const [fit,count] of [[base,9],[plus,8]]) {
   const prev=fit(width,oldH,w,false),next=fit(width,newH,w,false);
   assert.ok(next.tileWidth>=prev.tileWidth);
   assert.ok(next.tileWidth*count+30<=width+1e-6);
   assert.ok(next.tileHeight+8<=newH+1e-6);
   if(count===8) {
    const pon=2+1/.72;
    assert.ok(5*next.tileWidth+pon*next.ponWidth+30<=width+1e-6);
    assert.ok(2*next.tileWidth+2*pon*next.ponWidth+30<=width+1e-6);
    assert.ok(next.ponHeight+8<=newH+1e-6);
   }
   if(g.extra===0) assert.deepEqual(next,prev);
   if(w===390&&h===776){
    assert.ok(next.tileWidth>prev.tileWidth*1.15);
    console.log(count===8?'Plus':'Base', '390x776',prev.tileWidth.toFixed(2)+'x'+prev.tileHeight.toFixed(2),'→',next.tileWidth.toFixed(2)+'x'+next.tileHeight.toFixed(2));
   }
  }
 }
});
