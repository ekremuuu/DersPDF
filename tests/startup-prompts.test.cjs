const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm');
const {transformFileSync}=require('@babel/core');
const {code}=transformFileSync(require.resolve('../mobile/startup-prompts'),{plugins:['@babel/plugin-transform-modules-commonjs']});
function launch({crash,accept,available=true,mail=true,dev=false,missingUpdates=false,manual=false,fail=false}){
  const calls=[];
  const deps={
    expo:{requireOptionalNativeModule(name){assert.equal(name,'ExpoUpdates');return missingUpdates?null:{};}},
    'react-native':{AppState:{currentState:'active'}},
    'expo-updates':{isEnabled:true,async checkForUpdateAsync(){calls.push('check');return {isAvailable:available};},async fetchUpdateAsync(){calls.push('download');if(fail)throw Error();return {isNew:true};}},
    './diagnostics':{previousCrash:()=>crash&&{body:'technical summary',clear:()=>calls.push('clear')}},
    './support':{async composeSupport(){calls.push('mail');return mail;}},
  };
  const ctx={exports:{},require(id){
    if(id==='expo-updates'&&missingUpdates){
      calls.push('load updates');
      throw Error("Cannot find native module 'ExpoUpdates'");
    }
    return deps[id];
  },__DEV__:dev};
  vm.runInNewContext(code,ctx);
  const ask=async dialog=>{calls.push(dialog.kind==='download'?'confirm':dialog.kind||'info');return accept;};
  return (manual?ctx.exports.checkUpdates(ask,()=>{}):ctx.exports.runStartupPrompts(ask)).then(()=>calls);
}
test('OTA downloads only on affirmative consent and an available update',async()=>{
  assert.deepEqual(await launch({accept:false}),['check','confirm']);assert.deepEqual(await launch({accept:true,available:false}),['check']);
  assert.deepEqual(await launch({accept:true}),['check','confirm','download','success']);
  assert.deepEqual(await launch({manual:true,available:false}),['check','info']);
  assert.deepEqual(await launch({accept:true,fail:true}),['check','confirm','download','error']);
});
test('startup works without ExpoUpdates; development never loads it',async()=>{
  assert.deepEqual(await launch({dev:true,missingUpdates:true}),[]);
  assert.deepEqual(await launch({missingUpdates:true}),[]);
});
test('crash consent precedes updates; decline discards, unavailable mail retains report',async()=>{
  assert.deepEqual(await launch({crash:true,accept:false}),['info','clear']);assert.deepEqual(await launch({crash:true,accept:true,mail:false}),['info','mail']);
  assert.deepEqual(await launch({crash:true,accept:true}),['info','mail','clear']);
});
