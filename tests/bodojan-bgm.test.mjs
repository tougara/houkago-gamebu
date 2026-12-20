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
