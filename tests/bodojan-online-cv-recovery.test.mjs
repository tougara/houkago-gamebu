import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const source=readFileSync(new URL('../games/bodojan/online-mode.js',import.meta.url),'utf8');
const code=source.slice(source.indexOf('let onlineCpuVoices='),source.indexOf('function makeState('));
test('online CPU voices accept fresh authoritative assignments even if the opening snapshot was missed',()=>{
 const ctx=vm.createContext({CV_IDS:['ichika','kiho','yudai','momo','juri'],cv:'ichika',shuffle:a=>a});
 vm.runInContext(code,ctx);
 const resolve=players=>{ctx.players=players;return JSON.parse(vm.runInContext('resolveOnlineCpuVoices({players});JSON.stringify([...onlineCpuVoices])',ctx))};
 const human={id:'p0',cpu:false,cv:'ichika'};
 assert.deepEqual(resolve([human,{id:'c1',cpu:true,cv:'yudai'},{id:'c2',cpu:true,cv:'momo'}]),[['c1','yudai'],['c2','momo']]);
 assert.deepEqual(resolve([human,{id:'c1',cpu:true,cv:'momo'},{id:'c2',cpu:true,cv:'yudai'}]),[['c1','momo'],['c2','yudai']]);
 assert.deepEqual(resolve([human,{id:'p1',cpu:false,cv:'kiho'},{id:'c1',cpu:true,cv:'juri'},{id:'c2',cpu:true,cv:'momo'}]),[['c1','yudai'],['c2','momo']]);
 assert.deepEqual(resolve([human,{id:'c1',cpu:true,cv:'invalid'},{id:'c2',cpu:true,cv:'yudai'}]),[['c1','kiho'],['c2','yudai']]);
});
