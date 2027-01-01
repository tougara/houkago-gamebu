import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {CARDS,SUPPORTS} from '../games/bodo-battle-v4/engine.mjs';
import {characterFx,supportFx} from '../games/bodo-battle-v4/effects.mjs';
import {SAMPLES} from '../games/bodo-battle-v4/se-samples.mjs';
const storage=new Map();
globalThis.localStorage={getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,String(v))};
const starts=[],stops=[],gains=[],decodes=[];
class MockContext {
 constructor(){this.state='running';this.currentTime=1;this.destination={}}
 createGain(){const gain={value:1,setTargetAtTime(v){this.value=v;gains.push(v)}};return {gain,connect(){}}}
 decodeAudioData(a){decodes.push(a.byteLength);return Promise.resolve({duration:1.5})}
 createBufferSource(){return {buffer:null,connect(){},disconnect(){},start(t){starts.push(t)},stop(){stops.push(1);this.onended?.()}}}
 resume(){this.state='running';return Promise.resolve()}
}
globalThis.AudioContext=MockContext;
const sound=await import('../games/bodo-battle-v4/sound.mjs');
test('all 46 approved audio samples and current character/trump signatures map to one cue',()=>{
 assert.equal(sound.SE_KEYS.length,46);assert.equal(new Set(sound.SE_KEYS).size,46);
 for(const k of sound.SE_KEYS){const data=Buffer.from(SAMPLES[k],'base64');assert.ok(data.length>500);assert.ok(data.subarray(0,3).toString()==='ID3'||data[0]===0xff)}
 const mapped=CARDS.map(c=>sound.signatureSound(characterFx(c.id)[0]));assert.equal(new Set(mapped).size,18);assert.ok(mapped.every(k=>k.startsWith('skill-')&&sound.SE_KEYS.includes(k)));
 const trump=SUPPORTS.slice(0,4).map(c=>sound.signatureSound(supportFx(c.id)[0]));assert.equal(new Set(trump).size,4);assert.ok(trump.every(k=>k.startsWith('trump-')))
});
test('silent until unlocked; volume/mute persist without affecting play logic; stop cancels queued audio',async()=>{
 assert.equal(sound.getSeVolume(),55);
 assert.equal(await sound.playGameSE('select'),false);
 assert.equal(await sound.unlockGameSE(),true);
 assert.equal(await sound.playGameSE('swing'),true);
 assert.equal(await sound.playGameSE('hit',.25),true);
 assert.deepEqual(starts,[1,1.25]);
 assert.equal(sound.setSeVolume(23),23);assert.equal(sound.getSeVolume(),23);assert.equal(gains.at(-1),.23);
 sound.setSeMuted(true);assert.equal(sound.isSeMuted(),true);assert.equal(gains.at(-1),0);assert.equal(stops.length,2);assert.equal(await sound.playGameSE('hit'),false);
 sound.setSeMuted(false);assert.equal(gains.at(-1),.23);
 const queued=sound.playGameSE('power-hit',.28);sound.stopGameSE();assert.equal(await queued,false);assert.equal(starts.length,2);
 assert.equal(await sound.playSignatureSE('revenge'),true);assert.equal(starts.length,3);
 assert.equal(await sound.playGameSE('invalid'),false);
 assert.equal(sound.setSeVolume(0),0);assert.equal(await sound.playGameSE('hit'),false)
});
test('all 46 cues are reachable from approved UI, scene and signature hooks; timing matches contact animation',()=>{
 const app=readFileSync(new URL('../games/bodo-battle-v4/app.mjs',import.meta.url),'utf8');
 for(const id of sound.SE_KEYS.filter(k=>!k.startsWith('skill-')&&!['trump-boost','trump-rally','trump-seal','trump-wall','trump-fail'].includes(k)))assert.ok(app.includes("'"+id+"'"),id);
 assert.match(app,/playGameSE\('hit',\.25\)/);assert.match(app,/playGameSE\('power-hit',\.28\)/);assert.match(app,/if\(skip\)stopGameSE\(\)/);assert.match(app,/if\(!endSoundPlayed\)/);
});

test('touch activation retries a stalled pointerdown and shares a single audio session with BGM',async()=>{
 let constructed=0,resumes=0,played=0;
 class TouchContext extends MockContext {
  constructor(){super();this.state='suspended';constructed++}
  resume(){resumes++;if(resumes===1)return new Promise(()=>{});this.state='running';return Promise.resolve()}
  createBufferSource(){const x=super.createBufferSource();const start=x.start;x.start=t=>{played++;start(t)};return x}
 }
 globalThis.AudioContext=TouchContext;storage.clear();
 const mobile=await import('../games/bodo-battle-v4/sound.mjs?v=touch-retry');
 void mobile.unlockGameSE(); // pointerdown: the platform does not grant activation
 const ctx=mobile.getGameSEContext();
 assert.equal(ctx.state,'suspended');assert.equal(constructed,1);
 assert.equal(await mobile.unlockGameSE(),true); // pointerup/click: valid activation
 assert.equal(resumes,2);assert.equal(ctx.state,'running');
 assert.equal(mobile.getGameSEContext(),ctx); // BGM contextFactory receives the same context
 assert.equal(await mobile.playGameSE('hit',0,{allowLate:true}),true);
 assert.equal(played,1);
 assert.equal(constructed,1);
});
