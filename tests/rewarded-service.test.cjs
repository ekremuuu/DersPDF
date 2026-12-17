const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const {transformFileSync}=require('@babel/core');
const {code}=transformFileSync(require.resolve('../mobile/plus-services'),{plugins:['@babel/plugin-transform-modules-commonjs'],babelrc:false,configFile:false});
function service(testAds,earn,{platform='android',preview=false,live=false,consent=true,expectedId='sample'}={}){
  const calls=[],handlers={};
  const dependencies={
    expo:{isRunningInExpoGo:()=>false},
    'expo-application':{applicationId:preview?'app.derspdf.mobile.preview':'app.derspdf.mobile'},
    'expo-constants':{expoConfig:{extra:{derspdfTestAds:testAds,derspdfAds:{[platform]:live}}}},
    'react-native':{Platform:{OS:platform}},
    'react-native-google-mobile-ads':{
      __esModule:true,
      TestIds:{REWARDED:'sample'},
      AdsConsent:{gatherConsent:async()=>{calls.push('consent');return {canRequestAds:consent};}},
      MaxAdContentRating:{G:'G'},
      default:()=>({initialize:()=>calls.push('init'),setRequestConfiguration:options=>assert.equal(options.maxAdContentRating,'G')}),
      RewardedAdEventType:{LOADED:'load',EARNED_REWARD:'earn'},
      AdEventType:{CLOSED:'close',ERROR:'error'},
      RewardedAd:{createForAdRequest(id,options){
        assert.equal(id,expectedId);
        assert.equal(options.requestNonPersonalizedAdsOnly,true);
        return {
          addAdEventListener:(name,fn)=>{handlers[name]=fn;return ()=>delete handlers[name];},
          load:()=>handlers.load(),
          async show(){if(earn){handlers.earn();handlers.earn();}handlers.close();}
        };
      }}
    }
  };
  const env={EXPO_PUBLIC_DERSPDF_REWARDED_ANDROID:'android',EXPO_PUBLIC_DERSPDF_REWARDED_IOS:'ios'};
  const ctx={exports:{},require:id=>dependencies[id],process:{env},__DEV__:false,setTimeout,clearTimeout};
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
test('production OTA uses the platform unit but GitHub APK always uses sample inventory',async()=>{
  for(const platform of ['android','ios']){
    const {api}=service(false,true,{platform,live:true,expectedId:platform});
    assert.equal(await api.playRewardedAd(()=>{}),true);
  }
  const {api}=service(false,true,{preview:true,live:true});
  assert.equal(await api.playRewardedAd(()=>{}),true);
});
test('blocked consent stops before SDK initialization and reward',async()=>{
  const {api,calls}=service(true,true,{consent:false});
  await assert.rejects(api.playRewardedAd(()=>assert.fail()),/gösterilemiyor/);
  assert.deepEqual(calls,['consent']);
});
