import { isRunningInExpoGo } from 'expo';
import { applicationId } from 'expo-application';
import Constants from 'expo-constants';
import { Platform } from 'react-native';

const canUseNative=(Platform.OS==='android'||Platform.OS==='ios')&&!isRunningInExpoGo();
const purchaseKey=Platform.OS==='ios'
  ?process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY
  :process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY;
const adUnit=Platform.OS==='ios'
  ?process.env.EXPO_PUBLIC_DERSPDF_REWARDED_IOS
  :process.env.EXPO_PUBLIC_DERSPDF_REWARDED_ANDROID;

export const purchaseAvailable=!!(canUseNative&&purchaseKey);
export const salesAvailable=purchaseAvailable&&Constants.expoConfig?.extra?.derspdfPlusSales===true;
// GitHub test APKs share the main OTA channel. Trust the installed package over OTA settings.
const testAds=applicationId==='app.derspdf.mobile.preview'||Constants.expoConfig?.extra?.derspdfTestAds===true;
export const adsAvailable=!!(canUseNative&&(testAds||(!__DEV__&&adUnit&&Constants.expoConfig?.extra?.derspdfAds?.[Platform.OS])));

export async function purchaseStore(){
  if(!purchaseAvailable)return null;
  const sdk=require('react-native-purchases').default;
  if(!await sdk.isConfigured())sdk.configure({apiKey:purchaseKey,entitlementVerificationMode:sdk.ENTITLEMENT_VERIFICATION_MODE.INFORMATIONAL});
  return sdk;
}

export async function playRewardedAd(onEarned){
  if(!adsAvailable)throw Error('Bu sürümde ödüllü video hazır değil.');
  const ads=require('react-native-google-mobile-ads');
  const consent=await ads.AdsConsent.gatherConsent({tagForUnderAgeOfConsent:true});
  if(!consent.canRequestAds)throw Error('Ödüllü video şu anda gösterilemiyor.');
  await ads.default().setRequestConfiguration({
    maxAdContentRating:ads.MaxAdContentRating.G,
    tagForUnderAgeOfConsent:true,
  });
  await ads.default().initialize();
  const video=ads.RewardedAd.createForAdRequest(testAds?ads.TestIds.REWARDED:adUnit,{
    requestNonPersonalizedAdsOnly:true,
  });
  return new Promise((resolve,reject)=>{
    let reward,settled=false;
    const unavailable=Error('Şu anda video yok. Daha sonra tekrar dene.');
    const calls=[];
    const timer=setTimeout(()=>finish(unavailable),18000);
    function finish(error){
      if(settled)return;
      settled=true;
      clearTimeout(timer);
      calls.forEach(remove=>remove());
      video.destroy?.();
      if(reward)reward.then(()=>resolve(true),reject);
      else if(error)reject(error);
      else resolve(false);
    }
    calls.push(video.addAdEventListener(ads.RewardedAdEventType.LOADED,()=>{
      clearTimeout(timer);
      video.show().catch(()=>finish(unavailable));
    }));
    calls.push(video.addAdEventListener(ads.RewardedAdEventType.EARNED_REWARD,()=>{
      if(!reward){
        reward=Promise.resolve().then(onEarned);
        reward.catch(()=>{}); // Report any save error when the ad closes.
      }
    }));
    calls.push(video.addAdEventListener(ads.AdEventType.CLOSED,()=>finish()));
    calls.push(video.addAdEventListener(ads.AdEventType.ERROR,()=>finish(unavailable)));
    try{video.load();}catch{finish(unavailable);}
  });
}
