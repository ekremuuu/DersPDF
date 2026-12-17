const {test}=require('node:test');
const assert=require('node:assert/strict');
const {randomUUID,createHash}=require('node:crypto');
const {change,clean,formatInviteInput}=require('../mobile/invite.cjs');
const crypto={randomUUID,digestStringAsync:async(_,s)=>createHash('sha256').update(s).digest('hex')};
const t=1800000000000,day=86400000;
const apply=(s,k,v='',now=t,device=k==='receive'?'friend':'sender')=>change(s,k,v,now,crypto,'1.1.0',device);
test('typed and pasted replies retain all seven groups through redemption',async()=>{
  const sender=await apply({},'issue');
  const friend=await apply({},'receive',sender.sent.seed);
  const code=friend.received.code;
  const typed=[...code.replaceAll('-','')].reduce((value,c)=>formatInviteInput(value+c,false),'');
  assert.equal(typed,code);
  for(const sep of ['',' ','-','‑','\n']){
    const pasted=formatInviteInput('DersPDF doğrulama kodum '+code.replaceAll('-',sep)+'\nhttps://example.org',false);
    assert.equal((await apply(sender,'redeem',pasted)).count,1);
  }
  const legacy=code.slice(0,24);
  assert.equal(formatInviteInput('DersPDF doğrulama kodum '+legacy,false),legacy);
});
test('each installed update rotates the reply once without extending or duplicating credit',async()=>{
  const sender=await apply({},'issue');
  const friend=await apply({},'receive',sender.sent.seed);
  const refresh=(data,id)=>change(data,'refresh','',t+1000,crypto,null,null,id);
  const second=await refresh(friend,'ota2');
  const third=await refresh(second,'ota3');
  assert.equal(new Set([friend,second,third].map(s=>s.received.code)).size,3);
  assert.deepEqual(await refresh(third,'ota3'),third);
  assert.equal(third.received.end,friend.received.end);
  const credited=await apply(sender,'redeem',third.received.code);
  assert.equal(credited.count,1);
  await assert.rejects(apply(credited,'redeem',second.received.code));
});
test('clearing recipient data does not allow another credit from the same device',async()=>{
  let sender=await apply({},'issue');
  const friend=await apply({},'receive',sender.sent.seed);
  sender=await apply(sender,'redeem',friend.received.code);
  sender=await apply(sender,'issue');
  const reset=await apply({},'receive',sender.sent.seed);
  await assert.rejects(apply(sender,'redeem',reset.received.code),/daha önce/);
  await assert.rejects(apply({},'receive',sender.sent.seed,t,'sender'),/Kendi/);
});
test('sender version changes both codes, compatible updates retain progress',async()=>{
  const fixed={...crypto,randomUUID:()=> '12345678'};
  const issue=v=>change({},'issue','',t,fixed,v,'sender');
  const a=await issue('1.1.0'),b=await issue('1.1.1');
  assert.equal(a.sent.seed.length,34);
  assert.notEqual(a.sent.seed,b.sent.seed);
  const first=await apply({},'receive',a.sent.seed);
  const second=await apply({},'receive',b.sent.seed);
  assert.notEqual(first.received.code,second.received.code);
  await assert.rejects(apply(b,'redeem',first.received.code));
  assert.equal((await change(a,'redeem',first.received.code,t,crypto,'1.2.0','sender')).count,1);
  await assert.rejects(issue('1.0.9'));
  await assert.rejects(apply({},'receive',a.sent.seed.slice(5)));
  const old={count:2,until:t+day,sent:{seed:'old',end:t+day}};
  assert.deepEqual(clean(old,t),{count:2,until:t+day});
});
test('three unique returns unlock 14 days only on the sender device',async()=>{
  let sender={},last;
  for(let i=1;i<=3;i++){
    sender=await apply(sender,'issue');
    assert.deepEqual(await apply(sender,'issue'),sender);
    const seed=sender.sent.seed;
    await assert.rejects(apply(sender,'receive',seed,t,'sender'));
    const friend=await apply({},'receive',seed.toLowerCase(),t,'friend'+i);
    assert.equal(friend.until,0);
    await assert.rejects(apply(friend,'receive',seed));
    if(last)await assert.rejects(apply(sender,'redeem',last));
    last=friend.received.code;
    sender=await apply(sender,'redeem',last);
    assert.equal(sender.count,i%3);
    assert.equal(sender.until,i===3?t+14*day:0);
    await assert.rejects(apply(sender,'redeem',last));
  }
  assert.equal(clean(sender,t+14*day).until,0);
});
test('both codes expire together and cannot be submitted after 24 hours',async()=>{
  const sender=await apply({},'issue');
  const seed=sender.sent.seed;
  const friend=await apply({},'receive',seed);
  await assert.rejects(apply({},'receive','invalid'));
  await assert.rejects(apply({},'receive',seed,t+day));
  await assert.rejects(apply(sender,'redeem',friend.received.code,t+day));
  assert.equal(clean(friend,t+day).received,undefined);
  assert.equal(clean(sender,t+day).sent,undefined);
});
