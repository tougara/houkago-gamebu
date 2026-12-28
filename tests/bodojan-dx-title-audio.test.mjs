import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {VoiceBank,DX_TITLE_CVS} from '../games/bodojan/game-audio.mjs';
test('DX title uses dedicated takes for three CVs and generic Bodojan only for the rest',()=>{
 const source=readFileSync(new URL('../games/bodojan/dx/audio.js',import.meta.url),'utf8');
 for(const cv of ['ichika','kiho','yudai','momo','juri']){
  const calls=[],window={BodojanJuriVoiceIds:['title-classic','pon','kan','chi'],BodojanSE:{gesture(){},playVoice(id,preview,who){calls.push([id,preview,who]);return true}},BodojanBGM:{gesture(){},duck(){}}};
  runInNewContext(source,{window,localStorage:{getItem(){return JSON.stringify({cv})}}});
  assert.equal(window.PlusAudio.titleVoice(),true,cv);
  assert.deepEqual(calls,[[['ichika','kiho','yudai'].includes(cv)?'title-dx':'title-classic',false,cv]]);
  assert.equal(window.bodojanBGMState().plus,true);
 }
});

test('only the supplied three DX files are registered for gameplay and all-series preview',()=>{
 assert.deepEqual(new Set(DX_TITLE_CVS),new Set(['ichika','kiho','yudai']));
 for(const cv of ['ichika','kiho','yudai','momo','juri']){
  for(const lazy of [true,false]){
   const bank=new VoiceBank(async()=>({ok:true,arrayBuffer:async()=>new ArrayBuffer(12)}),cv,lazy,true);
   assert.equal(bank.urls.has('title-dx'),DX_TITLE_CVS.includes(cv),cv);
   if(bank.urls.has('title-dx')){
    const data=readFileSync(bank.urls.get('title-dx'));
    assert.equal(data.subarray(4,8).toString(),'ftyp');assert(data.length>1000);
   }
  }
 }
 for(const page of ['plus','dx']){
  const code=readFileSync(new URL('../games/bodojan/'+page+'/audio.js',import.meta.url),'utf8');
  assert.match(code,/\['title-dx','ボド雀DX'\]/);
 }
 const base=readFileSync(new URL('../games/bodojan/index.html',import.meta.url),'utf8');
 assert.match(base,/\['title-dx','ボド雀DX'\]/);
 const bridge=readFileSync(new URL('../games/bodojan/series-bridge.js',import.meta.url),'utf8');
 assert.match(bridge,/dx:\{name:'ボド雀DX',voice:'title-dx'/);
});
