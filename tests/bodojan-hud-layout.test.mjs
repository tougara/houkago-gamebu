import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../games/bodojan/'+p,import.meta.url),'utf8');
test('both online lobby footers explicitly own their two groups and reset legacy tracks',()=>{
 for(const [prefix,path,view,count] of [['bodo','online-setup.css','online-setup',5],['plus','plus/online-setup.css','plus-online-setup',4]]){
  const css=read(path),footer='#panel[data-view="'+view+'"]>.'+prefix+'-lobby-footer';
  assert.ok(css.includes(footer+' {\n flex:none;display:grid;grid-template-columns:minmax(0,1.25fr) minmax(0,1fr)'));
  assert.ok(css.includes(footer+' {grid-template-columns:minmax(0,1fr);gap:4px}'));
  assert.ok(css.includes('grid-template-columns:repeat('+count+',minmax(0,1fr));width:100%'));
  assert.match(css,/min-height:36px;margin:0;padding:5px 2px/);
  assert.match(css,/white-space:nowrap;word-break:keep-all/);
 }
});
test('shared clock and candidates sizing is loaded after legacy responsive rules in both engines',()=>{
 const css=read('hud-layout.css');
 for(const f of ['index.html','plus/play.html']){
  const html=read(f);
  assert.ok(html.lastIndexOf('hud-layout.css')>html.lastIndexOf('online-setup.css'));
 }
 assert.match(css,/container-type:inline-size/);
 assert.match(css,/flex:none;min-width:0;white-space:nowrap;\s*font-size:min\(calc\(var\(--hud-h\)\*\.83\),7vw\);\s*font-size:min\(calc\(var\(--hud-h\)\*\.83\),24cqi\)/);
 assert.match(css,/grid-auto-rows:max-content/);
 assert.match(css,/overflow-y:auto;overflow-x:hidden/);
});
