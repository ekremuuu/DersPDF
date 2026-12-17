const test=require('node:test'),assert=require('node:assert/strict');
const {videoReward,readVideoReward,completeVideo}=require('../mobile/video-reward.cjs');
const HOUR=3600000,now=Date.UTC(2026,0,1);

test('six completed videos can stack three days, but a seventh must wait',()=>{
  let state={until:0,progress:0};
  for(let hours=24;hours<=72;hours+=24){
    const first=completeVideo(state,now);
    assert.deepEqual(first,{until:state.until,progress:1});
    state=completeVideo(first,now);
    assert.deepEqual(state,{until:now+hours*HOUR,progress:0});
  }
  const {until}=state;
  assert.equal(completeVideo(state,now),null);
  assert.deepEqual(videoReward(until,now),{remaining:72*HOUR,wait:24*HOUR,nextUntil:null});
  assert.equal(videoReward(until,now+24*HOUR-1).nextUntil,null);
  assert.equal(videoReward(until,now+24*HOUR).nextUntil,now+96*HOUR);
});

test('the second video can finish in a later session and prior earned time is preserved',()=>{
  const legacy=String(now+24*HOUR);
  const first=completeVideo(readVideoReward(null,legacy),now);
  assert.deepEqual(first,{until:Number(legacy),progress:1});
  const restored=readVideoReward(JSON.stringify(first),null);
  assert.deepEqual(completeVideo(restored,now+48*HOUR),{until:now+72*HOUR,progress:0});
});

test('a fresh video starts from now after expiry or adds to an unexpired balance',()=>{
  assert.equal(videoReward(now-HOUR,now).nextUntil,now+24*HOUR);
  assert.equal(videoReward(now+32*HOUR,now).nextUntil,now+56*HOUR);
});
