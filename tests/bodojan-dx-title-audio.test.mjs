import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
test('DX title uses the existing generic Bodojan recording, not Plus, while maintaining CV and BGM modes',()=>{
 const source=readFileSync(new URL('../games/bodojan/dx/audio.js',import.meta.url),'utf8');
 for(const cv of ['ichika','kiho','yudai','momo','juri']){
  const calls=[],window={BodojanJuriVoiceIds:['title-classic','pon','kan','chi'],BodojanSE:{gesture(){},playVoice(id,preview,who){calls.push([id,preview,who]);return true}},BodojanBGM:{gesture(){},duck(){}}};
  runInNewContext(source,{window,localStorage:{getItem(){return JSON.stringify({cv})}}});
  assert.equal(window.PlusAudio.titleVoice(),true,cv);
  assert.deepEqual(calls,[['title-classic',false,cv]]);
  assert.equal(window.bodojanBGMState().plus,true);
 }
});
