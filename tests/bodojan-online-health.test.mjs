import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const lobby=readFileSync(new URL('../online/lobby.js',import.meta.url),'utf8');
const source=lobby.match(/function supportsBoardServer\(health,gameId\)\{[\s\S]*?\n\}/)[0];
const works=vm.runInNewContext(source+';supportsBoardServer');
test('room creation and start both accept the actual red-dora Worker42 protocol',()=>{
 const h={ok:true,version:42,bodojanTempo:800,bodojanNegativeBust:true,bodojanRoleRules:3,bodojanPlus:true,bodojanPlusRules:13};
 assert(works(h,'bodojan-plus'));assert(works(h,'bodojan'));
 for(const version of [10,11,12])assert(works({...h,bodojanPlusRules:version},'bodojan-plus'));
 for(const version of [9,14,undefined])assert(!works({...h,bodojanPlusRules:version},'bodojan-plus'));
 assert(!works({...h,version:40},'bodojan-plus'));
 assert(!works({...h,bodojanPlus:false},'bodojan-plus'));
 assert(!works({...h,bodojanTempo:700},'bodojan'));
 assert.match(lobby,/supportsBoardServer\(health,\$\('game'\)\.value\)/);
 assert.match(lobby,/supportsBoardServer\(health,room\.gameId\)/);
});
