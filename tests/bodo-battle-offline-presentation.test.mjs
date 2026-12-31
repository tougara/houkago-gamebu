import {test} from 'node:test';
import assert from 'node:assert/strict';
import {classifyHighlight,abilityEffect,supportEffect,verdictEffect} from '../games/bodo-battle-offline/presentation.mjs';
import {createGame,evaluateDuel} from '../games/bodo-battle-offline/engine.mjs';

const standard={round:0,point:1,base:[4,3],preSupportWinner:0,winner:0,ironWall:null,supportIds:[null,null],supportActive:[false,false]};
const defaults={abilityReverse:false,supportReverse:false,finalReverse:false,wallSave:false,anySupport:false,allSupportFailed:false,tier:'normal'};
function check(update,scores,expected){
 const h={...standard,...update};
 assert.deepEqual(classifyHighlight(h,scores),{...defaults,...expected});
}
test('normal result and no support: no failure badge',()=>check({},[0,0],{}));
test('ability reverse requires the pre-support winner to have strictly lower base',()=>{
 check({base:[4,5]},[0,0],{abilityReverse:true,tier:'ability'});
 check({base:[4,4]},[0,0],{});
 check({preSupportWinner:null,winner:null},[0,0],{});
 check({base:[5,2],preSupportWinner:1,winner:1},[0,0],{abilityReverse:true,tier:'ability'});
});
test('support reverses a prior winner, not a prior tie',()=>{
 check({supportIds:[null,'boost'],supportActive:[false,true],winner:1},[0,0],{supportReverse:true,anySupport:true,tier:'support'});
 check({preSupportWinner:null,supportIds:['boost',null],supportActive:[true,false],winner:0},[0,0],{anySupport:true});
 check({supportIds:[null,'wall'],supportActive:[false,true],winner:null,ironWall:1},[0,0],{wallSave:true,anySupport:true,tier:'wall'});
});
test('all attempted supports fail only when at least one was used and none activated',()=>{
 check({supportIds:['rally',null]},[0,0],{anySupport:true,allSupportFailed:true});
 check({supportIds:[null,'seal']},[0,0],{anySupport:true,allSupportFailed:true});
 check({supportIds:['rally','seal']},[0,0],{anySupport:true,allSupportFailed:true});
 check({supportIds:['rally','boost'],supportActive:[false,true]},[0,0],{anySupport:true});
 check({supportIds:['boost','seal'],supportActive:[true,true]},[0,0],{anySupport:true});
});
test('wall is separate from reversal and only actual ironWall is highlighted',()=>{
 check({supportIds:[null,'wall'],supportActive:[false,false],ironWall:null},[0,0],{anySupport:true,allSupportFailed:true});
 check({base:[5,2],preSupportWinner:1,winner:null,ironWall:0,supportIds:['wall',null],supportActive:[true,false]},[0,0],
 {abilityReverse:true,wallSave:true,anySupport:true,tier:'wall'});
});
test('final reversal requires round 5, actual match-win, trailing before and strictly ahead afterwards',()=>{
 check({round:4,point:3},[2,5],{}); // ties overall
 check({round:4,point:3},[1,5],{}); // deficit too large
 check({round:3,point:2},[1,2],{}); // earlier reversal
 check({round:4,point:3},[3,3],{}); // already tied
 check({round:4,point:3},[4,3],{}); // already leading
 check({round:4,point:3},[3,5],{finalReverse:true,tier:'final'});
 check({round:4,point:3,base:[3,4],preSupportWinner:1,winner:1},[5,3],{finalReverse:true,tier:'final'});
 check({round:4,point:3,winner:null},[3,5],{});
});
test('multiple flags remain independent while prioritizing final > support > wall > ability',()=>{
 const reversal={base:[5,4],preSupportWinner:1,winner:0,supportIds:['boost',null],supportActive:[true,false]};
 check(reversal,[0,0],{abilityReverse:true,supportReverse:true,anySupport:true,tier:'support'});
 check({...reversal,round:4,point:3},[3,5],{abilityReverse:true,supportReverse:true,finalReverse:true,anySupport:true,tier:'final'});
});
test('compatible with the actual engine, without mutating resolved history or input scores',()=>{
 const g=createGame({seed:1,first:0});
 const result=evaluateDuel(g,[10,5]); // りおな, けんすけ: lower base wins via ability
 assert.equal(result.preSupportWinner,0);
 Object.freeze(result);Object.freeze(result.base);Object.freeze(result.supportIds);Object.freeze(result.supportActive);
 const scores=Object.freeze([0,0]);const before=JSON.stringify(result);
 assert.deepEqual(classifyHighlight(result,scores),{...defaults,abilityReverse:true,tier:'ability'});
 assert.equal(JSON.stringify(result),before);
 const boosted=evaluateDuel(g,[10,5],[null,'boost']); // equal power, attack beats trick
 assert.equal(boosted.winner,1);
 assert.deepEqual(classifyHighlight(boosted,scores),{...defaults,abilityReverse:true,supportReverse:true,anySupport:true,tier:'support'});
});

import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
test('legacy v17 presentation does not alter the approved v17 engine bytes',()=>{
 const bytes=readFileSync(new URL('../games/bodo-battle-offline/engine.mjs',import.meta.url));
 assert.equal(createHash('sha256').update(bytes).digest('hex'),'7e58663333e666248506acf63b4af6f71516258e139ebf2d7cb608036bdcdaa0');
});

test('presentation categorizes effect types independently of game scoring',()=>{
 for(const [input,expected] of Object.entries({big:'stake',midPoint:'stake',late:'late',opAttack:'counter',opGuard:'counter',opTrick:'counter',opStrong:'counter',linkAttack:'link',linkGuard:'link',linkTrick:'link',behindTwo:'comeback',prevLoss:'comeback',even:'tie'}))assert.equal(abilityEffect(input),expected);
 for(const id of ['boost','rally','seal','wall'])assert.equal(supportEffect({supportIds:[id,null],supportActive:[true,false]}),id);
 assert.equal(supportEffect({supportIds:['boost','wall'],supportActive:[true,true]}),'mixed');
 assert.equal(supportEffect({supportIds:['boost','rally'],supportActive:[true,false]}),'boost');
 assert.equal(supportEffect({supportIds:['rally',null],supportActive:[false,false]}),'fail');
 assert.equal(verdictEffect({winner:null,tieBreak:null},{}),'draw');
 assert.equal(verdictEffect({winner:0,tieBreak:0},{}),'matchup');
 assert.equal(verdictEffect({winner:0,tieBreak:null},{abilityReverse:true}),'reverse');
 assert.equal(verdictEffect({winner:1,tieBreak:null},{finalReverse:true}),'final');
});

test('v18 presentation does not alter the approved brand2b trial engine bytes',()=>{
 const bytes=readFileSync(new URL('../games/bodo-battle-v3/engine.mjs',import.meta.url));
 assert.equal(createHash('sha1').update(Buffer.from('blob '+bytes.length+'\0')).update(bytes).digest('hex'),'848e2e46af3356f70160547193362283c2c47629');
});
