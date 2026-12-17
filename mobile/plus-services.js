import { isRunningInExpoGo } from 'expo';
import Constants from 'expo-constants';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const canUseNative=(Platform.OS==='android'||Platform.OS==='ios')&&!isRunningInExpoGo();
const purchaseKey=Platform.OS==='ios'
  ?process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY
  :process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY;
const adUnit=Platform.OS==='ios'
  ?process.env.EXPO_PUBLIC_DERSPDF_REWARDED_IOS
  :process.env.EXPO_PUBLIC_DERSPDF_REWARDED_ANDROID;
const origin=(process.env.EXPO_PUBLIC_DERSPDF_PLUS_URL||'').replace(/\/$/,'');
const ACCESS_KEY='derspdf.plus.access';
const REFRESH_KEY='derspdf.plus.refresh';

export const purchaseAvailable=!!(canUseNative&&purchaseKey);
export const rewardsAvailable=origin.startsWith('https://')||(__DEV__&&origin.startsWith('http://'));
export const adsAvailable=!!(canUseNative&&adUnit&&rewardsAvailable&&Constants.expoConfig?.extra?.derspdfAds?.[Platform.OS]);

export async function purchaseStore(){
  if(!purchaseAvailable)return null;
  const sdk=require('react-native-purchases').default;
  if(!await sdk.isConfigured())sdk.configure({apiKey:purchaseKey,entitlementVerificationMode:sdk.ENTITLEMENT_VERIFICATION_MODE.INFORMATIONAL});
  return sdk;
}

export async function rewardRequest(path,{body,accessToken}={}){
  if(!rewardsAvailable)throw Error('Plus ödül servisi henüz bağlı değil.');
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),12000);
  try{
    const response=await fetch(origin+path,{
      method:body?'POST':'GET',
      headers:{...(body?{'Content-Type':'application/json'}:{}),...(accessToken?{Authorization:'Bearer '+accessToken}:{})},
      body:body?JSON.stringify(body):undefined,
      signal:controller.signal,
    });
    const result=await response.json().catch(()=>null);
    if(!response.ok)throw Object.assign(Error(result?.error||'Plus hizmetine ulaşılamadı.'),{status:response.status});
    if(!result)throw Error('Plus hizmetinden geçerli yanıt alınamadı.');
    return result;
  }finally{clearTimeout(timer);}
}

export async function readRewardSession(){
  const [accessToken,refreshToken]=await Promise.all([
    SecureStore.getItemAsync(ACCESS_KEY),SecureStore.getItemAsync(REFRESH_KEY),
  ]);
  return accessToken&&refreshToken?{accessToken,refreshToken}:null;
}

export async function saveRewardSession(session){
  if(!session?.accessToken||!session?.refreshToken)throw Error('Hesap oturumu açılamadı.');
  await Promise.all([
    SecureStore.setItemAsync(ACCESS_KEY,session.accessToken),
    SecureStore.setItemAsync(REFRESH_KEY,session.refreshToken),
  ]);
}

export async function clearRewardSession(){
  await Promise.all([SecureStore.deleteItemAsync(ACCESS_KEY),SecureStore.deleteItemAsync(REFRESH_KEY)]);
}

export async function playRewardedAd(ticket,userId){
  if(!adsAvailable)throw Error('Bu sürümde ödüllü video hazır değil.');
  const ads=require('react-native-google-mobile-ads');
  const consent=await ads.AdsConsent.gatherConsent({tagForUnderAgeOfConsent:true});
  if(!consent.canRequestAds)throw Error('Ödüllü video şu anda gösterilemiyor.');
  await ads.default().setRequestConfiguration({
    maxAdContentRating:ads.MaxAdContentRating.G,
    tagForUnderAgeOfConsent:true,
  });
  await ads.default().initialize();
  const video=ads.RewardedAd.createForAdRequest(adUnit,{
    requestNonPersonalizedAdsOnly:true,
    serverSideVerificationOptions:{userId,customData:ticket},
  });
  return new Promise((resolve,reject)=>{
    let earned=false,settled=false;
    const calls=[];
    const timer=setTimeout(()=>finish(Error('Ödüllü video yüklenemedi.')),18000);
    function finish(error){
      if(settled)return;
      settled=true;
      clearTimeout(timer);
      calls.forEach(remove=>remove());
      if(error)reject(error);
      else resolve(earned);
    }
    calls.push(video.addAdEventListener(ads.RewardedAdEventType.LOADED,()=>{
      clearTimeout(timer);
      video.show().catch(finish);
    }));
    calls.push(video.addAdEventListener(ads.RewardedAdEventType.EARNED_REWARD,()=>{earned=true;}));
    calls.push(video.addAdEventListener(ads.AdEventType.CLOSED,()=>finish()));
    calls.push(video.addAdEventListener(ads.AdEventType.ERROR,()=>finish(Error('Ödüllü video şu anda kullanılamıyor.'))));
    try{video.load();}catch(error){finish(error);}
  });
}
