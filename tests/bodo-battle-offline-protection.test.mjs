import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=resolve(process.env.BODOBAT_QA_ROOT||fileURLToPath(new URL('../',import.meta.url)));
const protectedBlobs={
 'games/bodo-battle/engine.mjs':'43378cc8429c6107eebad7f4fb80fdfa897af60a',
 'games/bodo-battle/style.css':'0474c8fce07bdb14e25daf84dc9d0d62113111c0',
 'games/bodo-battle/online.mjs':'0742a4635c1e87ccaa707191b401e2b666510ecd',
 'worker/src/index.js':'df79224d9fbf50f2406c88ad15dbc804140e81fe',
 'online/lobby.js':'24baf710e0b0f5b1293f4fc2cc5f7ab0fff420df',
 'online/index.html':'5c67a0b774a59e54799e64cc018e22348fbd1cf4'
};
test('the six protected legacy online/engine files remain byte-for-byte identical to source main',()=>{
 for(const [path,wanted] of Object.entries(protectedBlobs)){
  const bytes=readFileSync(resolve(root,path));
  const actual=createHash('sha1').update(Buffer.from('blob '+bytes.length+'\0')).update(bytes).digest('hex');
  assert.equal(actual,wanted,path);
 }
});
test('new offline copied engine stays byte-identical to approved v3 engine',()=>{
 const bytes=readFileSync(resolve(root,'games/bodo-battle-offline/engine.mjs'));
 assert.equal(createHash('sha256').update(bytes).digest('hex'),'3e2e4ef1ca9652e5c2621f1e006a64c1fc302ac9d66e02b77cf3d1d5d1d334ee');
});
