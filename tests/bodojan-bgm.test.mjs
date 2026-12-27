import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Music,selectTrack,TRACKS} from '../games/bodojan/bgm.mjs';
test('BGM follows title, actual turn, first riichi and round result',()=>{
 assert.equal(selectTrack({classic:true}),'title-classic');
 assert.equal(selectTrack({classic:false}),'title-blacklist');
 for(const phase of ['intro','dealing','sorting','ready','result','end'])assert.equal(selectTrack({phase}),null);
 for(const phase of ['turn','resolve','ron']){assert.equal(selectTrack({phase}),'match');assert.equal(selectTrack({phase,reach:true}),'reach')}
 assert.equal(selectTrack({phase:'turn',connected:false}),null);
 assert.equal(selectTrack({preview:true}),null);
});
test('one music stream, gesture required, mute independent and next round restores normal',async()=>{
 let plays=0,visible=true;
 const media={paused:true,play(){this.paused=false;plays++;return Promise.resolve()},pause(){this.paused=true},removeAttribute(){this.src=''}};
 const m=new Music({media,visible:()=>visible});
 m.setTrack('title-classic');assert.equal(plays,0);
 m.gesture();assert.equal(plays,1);assert.equal(media.loop,true);
 await Promise.resolve();await Promise.resolve();
 m.setTrack('match');assert.equal(plays,2);
 m.setTrack('reach');assert.equal(plays,3);
 m.setTrack('reach');assert.equal(plays,3);
 m.setSettings({master:50,bgm:20,bgmEnabled:false});assert.equal(media.volume,.1);assert.equal(media.paused,true);
 m.setTrack(null);assert.equal(media.src,'');
 m.setSettings({bgmEnabled:true});m.setTrack('match');assert.equal(plays,4);
 visible=false;m.sync();assert.equal(media.paused,true);
});

test('Plus chooses its own title, match and reach across phases, without changing classic tracks',()=>{
 assert.equal(selectTrack({plus:true,classic:true}),'title-plus');
 assert.equal(selectTrack({plus:true,phase:'setup'}),'title-plus');
 for(const phase of ['turn','resolve','ron','draw']){
  assert.equal(selectTrack({plus:true,phase}),'match-plus');
  assert.equal(selectTrack({plus:true,phase,reach:true}),'reach-plus');
 }
 for(const phase of ['intro','dealing','result','end'])assert.equal(selectTrack({plus:true,phase,reach:true}),null);
 assert.equal(selectTrack({plus:true,phase:'turn',connected:false}),null);
 assert.equal(selectTrack({classic:true,phase:'turn',reach:true}),'reach');
});
test('packed music waits for the gesture and completed load; stale loads never restart old music',async()=>{
 let plays=0;const deferred=new Map();
 const media={paused:true,src:'',play(){this.paused=false;plays++;return Promise.resolve()},pause(){this.paused=true},removeAttribute(){this.src=''}};
 const m=new Music({media,resolveTrack:url=>new Promise(resolve=>deferred.set(url.match(/\/([^/]+)\.pack/)[1],resolve))});
 const tick=()=>new Promise(resolve=>setImmediate(resolve));
 m.setTrack('title-plus');await tick();deferred.get('title')('blob:title');await tick();
 assert.equal(media.src,'blob:title');assert.equal(plays,0);
 m.gesture();await tick();assert.equal(plays,1);
 m.setTrack('match-plus');await tick();
 m.setTrack('reach-plus');await tick();
 deferred.get('match')('blob:match');await tick();assert.equal(media.src,'');assert.equal(plays,1);
 m.setSettings({bgmEnabled:false});deferred.get('reach')('blob:reach');await tick();
 assert.equal(media.src,'blob:reach');assert.equal(plays,1);
 m.setSettings({bgmEnabled:true});await tick();assert.equal(plays,2);
 m.setTrack('match-plus');await tick();assert.equal(media.src,'blob:match');assert.equal(plays,3);
 m.setTrack('title-classic');assert.equal(plays,4);assert.match(media.src,/title-blacklist\.mp3$/);
});

test('a trusted tap primes the same element before slow Plus music finishes loading',async()=>{
 let trusted=false,permission=false,resolveLoad;const played=[];
 const media={paused:true,src:'',play(){if(trusted)permission=true;if(!permission)return Promise.reject(Object.assign(Error(),{name:'NotAllowedError'}));this.paused=false;played.push(this.src);return Promise.resolve()},pause(){this.paused=true},removeAttribute(){this.src=''}};
 const m=new Music({media,resolveTrack:()=>new Promise(resolve=>resolveLoad=resolve)});
 const tick=()=>new Promise(resolve=>setImmediate(resolve));
 m.setTrack('title-plus');await tick();assert.equal(played.length,0);
 trusted=true;m.gesture();trusted=false;await tick();assert.match(played[0],/^data:audio\/wav/);
 resolveLoad('blob:title');await tick();
 assert.deepEqual(played.slice(1),['blob:title']);assert.equal(media.src,'blob:title');assert.equal(media.paused,false)
});
test('music context is resumed after interruption even when the HTML media element reports playing',async()=>{
 let resumes=0;
 const ctx={state:'suspended',createMediaElementSource(){return{connect(){}}},createGain(){return{gain:{value:0},connect(){}}},destination:{},resume(){resumes++;this.state='running';return Promise.resolve()}};
 const media={paused:true,play(){this.paused=false;return Promise.resolve()},pause(){this.paused=true},removeAttribute(){}};
 const m=new Music({media,contextFactory:()=>ctx});let time=0;m.now=()=>time;
 m.setTrack('match');m.gesture();await Promise.resolve();assert.equal(resumes,1);
 time=2000;ctx.state='interrupted';assert.equal(media.paused,false);m.recover();
 assert.equal(resumes,2);assert.equal(ctx.state,'running')
});
test('autoplay rejection waits for a new trusted tap and does not keep retrying every render',async()=>{
 let attempts=0,allow=false;
 const media={paused:true,play(){attempts++;if(!allow)return Promise.reject(Object.assign(Error(),{name:'NotAllowedError'}));this.paused=false;return Promise.resolve()},pause(){this.paused=true},removeAttribute(){}};
 const m=new Music({media});const tick=()=>new Promise(resolve=>setImmediate(resolve));
 m.setTrack('match');m.gesture();await tick();assert.equal(m.blocked,true);
 for(let i=0;i<10;i++)m.sync();assert.equal(attempts,1);
 allow=true;m.gesture();await tick();assert.equal(attempts,2);assert.equal(m.blocked,false)
});
test('stale silent primer cannot clear the real music after a rapid title transition',async()=>{
 let finishPrime;
 const media={paused:true,src:'',play(){this.paused=false;return this.src.startsWith('data:')?new Promise(r=>finishPrime=r):Promise.resolve()},pause(){this.paused=true},removeAttribute(){this.src=''}};
 const m=new Music({media,resolveTrack:()=>new Promise(()=>{})});m.setTrack('title-plus');m.gesture();
 m.setTrack('match');finishPrime();await new Promise(resolve=>setImmediate(resolve));
 assert.match(media.src,/match\.mp3$/);assert.equal(media.paused,false);
});
test('visibility recovery pauses audio when hidden and restarts current track on return',async()=>{
 let visible=true,plays=0;
 const media={paused:true,play(){this.paused=false;plays++;return Promise.resolve()},pause(){this.paused=true},removeAttribute(){}};
 const m=new Music({media,visible:()=>visible});m.setTrack('match');m.gesture();await new Promise(r=>setImmediate(r));
 visible=false;m.recover();assert.equal(media.paused,true);
 visible=true;m.recover();assert.equal(plays,2);assert.equal(media.paused,false)
});
test('network retries stop after the bounded attempts and a fresh tap reopens them',async()=>{
 let attempts=0,allow=false;
 const media={paused:true,play(){attempts++;if(!allow)return Promise.reject(Error('media failed'));this.paused=false;return Promise.resolve()},pause(){this.paused=true},removeAttribute(){}};
 const m=new Music({media});const tick=()=>new Promise(r=>setImmediate(r));
 m.setTrack('match');m.gesture();await tick();clearTimeout(m.retryTimer);m.retryTimer=null;
 m.retries=3;m.retryLoad();assert.equal(m.retryBlocked,true);
 for(let i=0;i<20;i++)m.sync();assert.equal(attempts,1);
 allow=true;m.gesture();await tick();assert.equal(attempts,2);assert.equal(m.retryBlocked,false)
});
