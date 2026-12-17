const DAY_MS=24*60*60*1000;
const MAX_REWARD_MS=3*DAY_MS;

function videoReward(until,now){
  const remaining=Math.max(0,until-now);
  const wait=Math.max(0,remaining-(MAX_REWARD_MS-DAY_MS));
  return {remaining,wait,nextUntil:wait?null:Math.max(until,now)+DAY_MS};
}

module.exports={MAX_REWARD_MS,videoReward};
