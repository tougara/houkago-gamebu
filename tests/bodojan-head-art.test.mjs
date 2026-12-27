import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import vm from 'node:vm';
const dir=new URL('../games/bodojan/',import.meta.url);
const read=p=>readFileSync(new URL(p,dir),'utf8');
for(const edition of ['plus','dx']){
 if(!existsSync(new URL(edition+'/play.html',dir)))continue;
 test(edition+': full head art fitted above the label band, including honor faces',()=>{
  const html=read(edition+'/play.html'), css=read(edition+'/reference.css');
  const rule=html.match(/\.plus-artwork\.head-only,\s*\.tile\.plus-face[^{}]+\{([^}]+)\}/);
  assert(rule);assert.match(rule[1],/height:48%/);assert.match(rule[1],/max-height:48%/);assert.match(rule[1],/object-fit:contain/);
  const honors=[...html.matchAll(/\.plus-honor \.plus-artwork\.head-only,\s*\.tile\.plus-face\.plus-honor[^{}]+\{([^}]+)\}/g)];
  assert.equal(honors.length,1);
  assert.match(honors[0][1],edition==='dx'?/height:48%/:/height:94%/);
  assert.match(css,/\.pr-tile\.pr-head-art \.pr-art\{[^}]*height:48%/);
  assert.match(html,/isPlusHead\(n\)\?' head-only'/);
  const ctx=vm.createContext({window:{}});vm.runInContext(read(edition+'/art.js')+read(edition+'/reference.js'),ctx);
  const picks=edition==='dx'?[15,16,17,18,0,1,2,3,4,5]:[15,16,17,18,0,1,2];
  const inventory=ctx.window.PlusReference.inventory(picks,'all');
  assert.match(inventory,/class="pr-tile[^"]*pr-head-art/);
  assert.doesNotMatch(inventory,/class="pr-tile[^"]* pr-head(?: |")/);
 });
}
