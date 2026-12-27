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
function dimensions(w,h,count,visualH=h){
 const play=Math.min(visualH,1.7*w);
 const top=Math.max(0,(visualH-play)/2);
 const extra=w<=599&&h>=501?Math.min(.06*w,30,top):0;
 const row=h<=500?51:clamp(.155*w,50,114);
 const oldHand=row+extra;
 const target=h<=500?row:Math.min(160,(w-44)/count/.72+16);
 return {play,top,extra,oldHand,game:play+extra,hand:Math.max(oldHand,target),target};
}
test('portrait hand height fits the full hand even without browser-toolbar spare space',()=>{
 assert.match(css,/--portrait-play-height:\s*min\(var\(--viewport-height, 100vh\), 170vw\)/);
 assert.match(css,/--viewport-vh:\s*calc\(var\(--portrait-play-height\) \/ 100\)/);
 assert.match(css,/--portrait-hand-extra: min\(6vw, 30px, max\(0px, calc\(\(var\(--viewport-height, 100vh\) - var\(--portrait-play-height\)\) \/ 2\)\)\)/);
 assert.match(css,/--portrait-hand-h: max\(calc\(clamp\(50px,15\.5vw,114px\) \+ var\(--portrait-hand-extra\)\), min\(160px, calc\(\(100vw - 44px\) \/ var\(--portrait-hand-count,9\) \/ \.72 \+ 16px\)\)\)/);
 for(let w=280;w<=1000;w+=8)for(let h=w+1;h<=2300;h+=13)for(const count of [8,9,11]){
  for(const visualH of [h,Math.max(210,h-112)]){
   const g=dimensions(w,h,count,visualH);
   assert.ok(g.top+g.game<=visualH+1e-6);
   assert.ok(g.extra<=30&&g.extra<=g.top);
   assert.ok(g.hand>=g.oldHand&&g.hand<=160);
   if(w>=600||h<=500||visualH<=1.7*w)assert.equal(g.extra,0);
   if(h<=500)assert.equal(g.hand,g.oldHand);
  }
 }
});
test('both real tile fitters preserve count and aspect ratio; short and tall typical phone viewports now reach equal width',()=>{
 for (const [w,h] of [[320,450],[320,568],[360,640],[390,540],[390,660],[390,776],[390,844],[412,800],[430,932],[540,900],[599,1250],[600,1250],[768,1024],[1024,1366]]){
  for (const [fit,count] of [[base,9],[plus,8]]) {
   const g=dimensions(w,h,count),width=w-14;
   const oldH=Math.floor(g.oldHand)-7,newH=Math.floor(g.hand)-7;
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
   if(h<=500) assert.deepEqual(next,prev);
   if(w===390&&(h===660||h===776)){
    assert.ok(Math.abs(next.tileWidth-(width-30)/count)<.1);
    console.log(count===8?'Plus':'Base',w+'x'+h,prev.tileWidth.toFixed(2)+'x'+prev.tileHeight.toFixed(2),'→',next.tileWidth.toFixed(2)+'x'+next.tileHeight.toFixed(2));
   }
  }
 }
});
