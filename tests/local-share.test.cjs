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

const http=require('node:http');
async function fixture(t){
  const dir=await fs.mkdtemp(path.join(tmpdir(),'derspdf-qr-'));
  const server=http.createServer(localShare((req,res)=>res.writeHead(404).end(),dir));
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(async()=>{
    server.closeAllConnections();
    server.close();
    await fs.rm(dir,{recursive:true,force:true});
  });
  const base='http://127.0.0.1:'+server.address().port+'/derspdf/books';
  const start=await fetch(base,{method:'POST',headers:{'X-DersPDF-Session':'1'}});
  assert.equal(start.status,201);
  const {id,token}=await start.json();
  const url=base+'/'+id;
  const headers={'X-DersPDF-Token':token};
  const upload=body=>fetch(url,{method:'PUT',headers:{...headers,'Content-Type':'application/pdf'},body});
  return {url,dir,headers,upload};
}

test('only sender can renew or revoke, revocation removes copy and blocks ranges',async t=>{
  const {url,dir,headers,upload}=await fixture(t);
  assert.equal((await fetch(url)).status,404);
  assert.equal((await upload('%PDF-sample')).status,201);
  for(const method of ['POST','DELETE'])assert.equal((await fetch(url,{method})).status,404);
  assert.equal((await fetch(url,{method:'POST',headers})).status,204);
  const range=await fetch(url,{headers:{Range:'bytes=0-4'}});
  assert.equal(range.status,206);
  assert.equal(await range.text(),'%PDF-');
  assert.equal((await fetch(url,{method:'DELETE',headers})).status,204);
  assert.equal((await fetch(url)).status,404);
  assert.equal((await fetch(url,{method:'POST',headers})).status,404);
  assert.deepEqual(await fs.readdir(dir),[]);
});

test('invalid upload is never exposed or kept',async t=>{
  const {url,dir,upload}=await fixture(t);
  assert.equal((await upload('not a PDF')).status,415);
  await new Promise(r=>setTimeout(r,60));
  assert.equal((await fetch(url)).status,404);
  assert.deepEqual(await fs.readdir(dir),[]);
});

test('loss of sender expires the file, only heartbeat extends access',async t=>{
  const {url,dir,headers,upload}=await fixture(t);
  assert.equal((await upload('%PDF-test')).status,201);
  await new Promise(r=>setTimeout(r,5000));
  assert.equal((await fetch(url,{method:'POST',headers})).status,204);
  await new Promise(r=>setTimeout(r,11000));
  assert.equal(await (await fetch(url)).text(),'%PDF-test');
  await new Promise(r=>setTimeout(r,4500));
  assert.equal((await fetch(url)).status,404);
  assert.deepEqual(await fs.readdir(dir),[]);
});

test('QR screen releases the previous session on replacement, background, close and unmount', async()=>{
  const {code}=require('@babel/core').transformFileSync(require.resolve('../mobile/local-share.js'),{
    plugins:['@babel/plugin-transform-modules-commonjs'],
  });
  let change,unmount,shown;
  const removed=[],created=[];
  const dependencies={
    react:{
      useRef:current=>({current}),
      useState:()=>['',value=>{shown=value;}],
      useEffect:callback=>{unmount=callback();},
    },
    'react-native':{AppState:{currentState:'active',addEventListener:(_,cb)=>{change=cb;return {remove(){}};}}},
    'expo-constants':{expoConfig:{hostUri:'192.168.1.2:8081'}},
    'expo-file-system':{},
    'expo-linking':{createURL:(_,opts)=>'derspdf://kitap/'+(opts?.queryParams.id||'')},
    'expo/fetch':{fetch:async (url,opts)=>{
      if(opts.method==='DELETE'){removed.push(url.split('/').pop());return {status:204};}
      const id=randomUUID();
      created.push(id);
      return {status:201,json:async()=>({id,token:'private'})};
    }},
  };
  const context={exports:{},require:name=>dependencies[name],URL,AbortController,setInterval,clearInterval};
  require('node:vm').runInNewContext(code,context);
  const qr=context.exports.useQrShare();
  async function open(){
    const file={upload:async()=>({status:201})};
    await qr.publish(file,'Book',()=>{},qr.begin().signal);
    assert.equal(shown,'derspdf://kitap/'+created.at(-1));
  }
  await open();
  await open();
  assert.deepEqual(removed,created.slice(0,1));
  change('background');
  assert.equal(shown,'');
  await open();
  qr.stop();
  assert.equal(shown,'');
  await open();
  unmount();
  assert.deepEqual(removed,created);
});
