const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const {transformFileSync}=require('@babel/core');
const {code}=transformFileSync(require.resolve('../mobile/plus-services'),{plugins:['@babel/plugin-transform-modules-commonjs'],babelrc:false,configFile:false});
function service(testAds,earn){
  const calls=[],handlers={};
  const dependencies={
    expo:{isRunningInExpoGo:()=>false},
    'expo-constants':{expoConfig:{extra:{derspdfTestAds:testAds}}},
    'react-native':{Platform:{OS:'android'}},
    'react-native-google-mobile-ads':{
      __esModule:true,
      TestIds:{REWARDED:'sample'},
      AdsConsent:{gatherConsent:async()=>{calls.push('consent');return {canRequestAds:true};}},
      MaxAdContentRating:{G:'G'},
      default:()=>({initialize:()=>calls.push('init'),setRequestConfiguration:options=>assert.equal(options.maxAdContentRating,'G')}),
      RewardedAdEventType:{LOADED:'load',EARNED_REWARD:'earn'},
      AdEventType:{CLOSED:'close',ERROR:'error'},
      RewardedAd:{createForAdRequest(id,options){
        assert.equal(id,'sample');
        assert.equal(options.requestNonPersonalizedAdsOnly,true);
        return {
          addAdEventListener:(name,fn)=>{handlers[name]=fn;return ()=>delete handlers[name];},
          load:()=>handlers.load(),
          async show(){if(earn){handlers.earn();handlers.earn();}handlers.close();}
        };
      }}
    }
  };
  const ctx={exports:{},require:id=>dependencies[id],process:{env:{}},__DEV__:false,setTimeout,clearTimeout};
  vm.runInNewContext(code,ctx);
  return {api:ctx.exports,calls};
}
test('no ad request before user action, test ID only, same event earns once',async()=>{
  const {api,calls}=service(true,true);
  assert.deepEqual(calls,[]);
  let count=0;
  assert.equal(await api.playRewardedAd(()=>count++),true);
  assert.equal(count,1);
  assert.deepEqual(calls,['consent','init']);
  assert.equal(await service(true,false).api.playRewardedAd(()=>count++),false);
  assert.equal(count,1);
  assert.equal(service(false).api.adsAvailable,false);
});
