const test=require('node:test'),assert=require('node:assert/strict');
const {videoReward}=require('../mobile/video-reward.cjs');
const HOUR=3600000,now=Date.UTC(2026,0,1);

test('three completed videos can stack immediately, but a fourth must wait',()=>{
  let until=0;
  for(let hours=24;hours<=72;hours+=24){
    until=videoReward(until,now).nextUntil;
    assert.equal(until,now+hours*HOUR);
  }
  assert.deepEqual(videoReward(until,now),{remaining:72*HOUR,wait:24*HOUR,nextUntil:null});
  assert.equal(videoReward(until,now+24*HOUR-1).nextUntil,null);
  assert.equal(videoReward(until,now+24*HOUR).nextUntil,now+96*HOUR);
});

test('a fresh video starts from now after expiry or adds to an unexpired balance',()=>{
  assert.equal(videoReward(now-HOUR,now).nextUntil,now+24*HOUR);
  assert.equal(videoReward(now+32*HOUR,now).nextUntil,now+56*HOUR);
});
