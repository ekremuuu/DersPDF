const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm');
const {transformFileSync}=require('@babel/core');
const {code}=transformFileSync(require.resolve('../mobile/startup-prompts'),{plugins:['@babel/plugin-transform-modules-commonjs']});
function launch({crash,accept,available=true,mail=true}){
  const calls=[];
  const deps={
    'react-native':{AppState:{currentState:'active'},Alert:{alert(_title,_body,buttons){if(buttons)buttons[accept?1:0].onPress();}}},
    'expo-updates':{isEnabled:true,async checkForUpdateAsync(){calls.push('check');return {isAvailable:available};},async fetchUpdateAsync(){calls.push('download');}},
    './diagnostics':{previousCrash:()=>crash&&{body:'technical summary',clear:()=>calls.push('clear')}},
    './support':{async composeSupport(){calls.push('mail');return mail;}},
  };
  const ctx={exports:{},require:id=>deps[id],__DEV__:false};vm.runInNewContext(code,ctx);
  return ctx.exports.runStartupPrompts().then(()=>calls);
}
test('OTA downloads only on affirmative consent and an available update',async()=>{
  assert.deepEqual(await launch({accept:false}),['check']);assert.deepEqual(await launch({accept:true,available:false}),['check']);
  assert.deepEqual(await launch({accept:true}),['check','download']);
});
test('crash consent precedes updates; decline discards, unavailable mail retains report',async()=>{
  assert.deepEqual(await launch({crash:true,accept:false}),['clear']);assert.deepEqual(await launch({crash:true,accept:true,mail:false}),['mail']);
  assert.deepEqual(await launch({crash:true,accept:true}),['mail','clear']);
});
