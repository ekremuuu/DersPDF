const test=require('node:test'),assert=require('node:assert/strict');
const {storePlusStatus}=require('../mobile/store-entitlement.cjs');
test('paid Plus requires a verified active DersPDF entitlement',()=>{
  const info=(verification,id='derspdf_plus')=>({entitlements:{active:{[id]:{verification}}}});
  for(const value of ['VERIFIED','VERIFIED_ON_DEVICE'])assert.equal(storePlusStatus(info(value)),'active');
  for(const value of ['FAILED','NOT_REQUESTED',undefined,'UNKNOWN'])assert.equal(storePlusStatus(info(value)),'unverified');
  assert.equal(storePlusStatus(info('VERIFIED','other')),'inactive');
  assert.equal(storePlusStatus({entitlements:{active:{},all:{derspdf_plus:{verification:'VERIFIED'}}}}),'inactive');
});
