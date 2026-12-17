// RevenueCat can also verify purchases locally during a service outage.
function storePlusStatus(info){
  const entitlement=info?.entitlements?.active?.derspdf_plus;
  if(!entitlement)return 'inactive';
  return ['VERIFIED','VERIFIED_ON_DEVICE'].includes(entitlement.verification)?'active':'unverified';
}
module.exports={storePlusStatus};
