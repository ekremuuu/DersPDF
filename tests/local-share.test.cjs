const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const {tmpdir}=require('node:os');
const path=require('node:path');
const {randomUUID}=require('node:crypto');
const localShare=require('../server/local-share.cjs');
test('local relay cleans expired copies and abandoned uploads, preserving unrelated files', async t=>{
  const dir=await fs.mkdtemp(path.join(tmpdir(),'derspdf-qr-'));
  t.after(()=>fs.rm(dir,{recursive:true,force:true}));
  const keep=randomUUID()+'.pdf';
  for(const name of [keep,randomUUID()+'.pdf',randomUUID()+'.part','original.pdf']){
    const file=path.join(dir,name);
    await fs.writeFile(file,'%PDF-');
    if(name!==keep)await fs.utimes(file,1,1);
  }
  localShare(()=>{},dir);
  for(let i=0;i<100&&(await fs.readdir(dir)).length>2;i++)await new Promise(r=>setTimeout(r,10));
  assert.deepEqual((await fs.readdir(dir)).sort(),[keep,'original.pdf'].sort());
});
