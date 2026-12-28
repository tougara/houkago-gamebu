import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const src=file=>fs.readFileSync(new URL('../games/bodojan/dx/'+file,import.meta.url),'utf8');
function bootHome(){
 const slots=new Map(),storage=new Map;
 const element=id=>{if(!slots.has(id))slots.set(id,{id,innerHTML:'',textContent:'',hidden:false,disabled:false,addEventListener(){},classList:{add(){},remove(){},toggle(){}},querySelectorAll(){return []}});return slots.get(id)};
 const ctx={document:{getElementById:element,addEventListener(){},documentElement:{dataset:{}},querySelectorAll(){return []},createElement:()=>element('new')},
  localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,String(v)),removeItem:k=>storage.delete(k)},sessionStorage:{removeItem(){}},
  location:{hash:'',pathname:'/games/bodojan/dx/'},history:{replaceState(){},back(){}},setTimeout(){},addEventListener(){},BodojanSeriesBridge:{prefetch(){},install(){return {}},installPicker(){},workUrl(){return ""}},
  PlusAudio:{available:()=>true,cvMarkup:()=>'<button data-cv-preview>♪</button>',update(){},gesture(){},reloadPrefs(){}}};ctx.window=ctx;
 vm.createContext(ctx);vm.runInContext(fs.readFileSync(new URL('../games/bodojan/mahjong-display.js',import.meta.url),'utf8'),ctx);for(const f of ['art.js','selection.js','../reference-ui.js','reference.js'])vm.runInContext(src(f),ctx,{filename:f});
 for(const m of src('index.html').matchAll(/<script(?:\s+[^>]*)?>([\s\S]*?)<\/script>/g))if(m[1].trim())vm.runInContext(m[1],ctx);
 return {ctx,element};
}
test('DX home retains the Plus home, CPU roster, settings, title audio host and pickers',()=>{
 const {ctx,element}=bootHome();const home=src('index.html'),plus=fs.readFileSync(new URL('../games/bodojan/plus/index.html',import.meta.url),'utf8');
 for(const id of ['home-cv','cpu-roster','match-settings','tile-settings','home-start','home-roles','home-inventory','home-help','home-audio','themes','setup-back'])assert(home.includes('id="'+id+'"')&&plus.includes('id="'+id+'"'),id);
 const picks=vm.runInContext('picks.slice()',ctx);assert.equal(picks.length,10);assert.equal(vm.runInContext('new Set(picks.map(x=>C[x])).size',ctx),10);
 assert.equal((element('tile-summary').innerHTML.match(/class="avatar/g)||[]).length,10);assert.equal(element('online-start').disabled,false);
 vm.runInContext('drawSetup()',ctx);assert.equal((element('slots').innerHTML.match(/data-slot=/g)||[]).length,10);
 assert.match(home,/attachPlusAudioHost/);assert.match(home,/play\.html\?v=\d+&cpu=1&hosted=1/);assert.match(home,/game=bodojan-dx/);
 assert.equal(vm.runInContext('matchSettings.requireYaku&&matchSettings.furiten',ctx),true)
});
test('all 136 physical DX tiles, 34 types, 3 red fives and 11-tile role examples match',()=>{
 const {ctx}=bootHome(),p=vm.runInContext('picks.slice()',ctx),r=ctx.PlusReference,html=r.inventory(p,'all'),catalog=r.inventory(p,'types');
 assert.equal((html.match(/data-tile=/g)||[]).length,136);
 assert.equal((catalog.match(/data-tile=/g)||[]).length,34);
 assert.equal((html.match(/class="pr-number pr-aka"/g)||[]).length,3);
 for(const t of [4,13,22])assert.equal((html.match(new RegExp('data-tile="'+t+'"','g'))||[]).length,3);
 for(const t of [34,35,36])assert.equal((html.match(new RegExp('data-tile="'+t+'"','g'))||[]).length,1);
 for(const role of r.roles)assert.equal(role[3].flat().length,11,role[0]);
 const list=r.roleList(p);assert.match(list,/30符固定/);assert.match(list,/赤ドラ/);assert.doesNotMatch(list,/覚える目安|まず覚える役|pr-role-level|pr-level-picker/);for (const type of ["1","2","3","6","yakuman","dora","base"])assert.match(r.roleList(p,type),/class="pr-card"/);assert.doesNotMatch(list,/スートイツ/);
 assert.match(r.rules(p,'play'),/11枚/);assert.match(r.rules(p,'roles'),/表示牌の次/);
});
