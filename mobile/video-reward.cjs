const DAY_MS=24*60*60*1000;
const MAX_REWARD_MS=3*DAY_MS;

function videoReward(until,now){
  const remaining=Math.max(0,until-now);
  const wait=Math.max(0,remaining-(MAX_REWARD_MS-DAY_MS));
  return {remaining,wait,nextUntil:wait?null:Math.max(until,now)+DAY_MS};
}

function readVideoReward(saved,legacy){
  let reward;
  try{reward=JSON.parse(saved);}catch{}
  const until=reward?.until??Number(legacy);
  return {until:Number.isSafeInteger(until)&&until>0?until:0,progress:reward?.progress===1?1:0};
}

function completeVideo({until,progress},now){
  const {nextUntil}=videoReward(until,now);
  if(!nextUntil)return null;
  return progress===1?{until:nextUntil,progress:0}:{until,progress:1};
}

module.exports={videoReward,readVideoReward,completeVideo};
