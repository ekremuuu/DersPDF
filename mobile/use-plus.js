import {Alert} from 'react-native';
import {change,checkInviteInput,clean,empty} from './invite.cjs';
import { useCallback,useEffect,useRef,useState } from 'react';
import { AppState,Linking,Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import Constants from 'expo-constants';
import { storePlusStatus } from './store-entitlement.cjs';
import { adsAvailable, playRewardedAd, purchaseAvailable, purchaseStore, salesAvailable } from './plus-services';
import { completeVideo, readVideoReward, videoReward } from './video-reward.cjs';
import { launchPlan } from './plus-plan.cjs';

const LEGACY_REWARD_CACHE='derspdf.plus.videoUntil.v1';
const REWARD_CACHE='derspdf.plus.videoReward.v2';
const messageOf=error=>error?.message||'İşlem tamamlanamadı. Biraz sonra tekrar dene.';
function inviteRelease(){
  const update=require('./startup-prompts').getExpoUpdates();
  const app=require('expo-application');
  return [app.nativeApplicationVersion,app.nativeBuildVersion,update?.updateId||'embedded'].join('/');
}

export function usePlus(privacyNoticeSeen){
  const previewAvailable=__DEV__||Constants.expoConfig?.extra?.derspdfTestPlusPreview===true;
  const key='derspdf.invites.v1';
  const [saved,setSaved]=useState(null);
  const [storePlus,setStorePlus]=useState(false);
  const [reward,setReward]=useState({until:0,progress:0});
  const [now,setNow]=useState(Date.now);
  const [rewardReady,setRewardReady]=useState(false);
  const [previewUntil,setPreviewUntil]=useState(0);
  const preview=previewUntil>now;
  const [plans,setPlans]=useState([]);
  const [loadingPlans,setLoadingPlans]=useState(salesAvailable);
  const [busy,setBusy]=useState(null);
  const [message,setMessage]=useState('');
  const storeRef=useRef(null);
  const action=useRef(null);

  const updatePurchase=useCallback(info=>{
    const status=storePlusStatus(info);
    setStorePlus(status==='active');
    if(status==='unverified')setMessage('Plus satın alımı doğrulanamadı. İnternete bağlanıp satın alımlarını geri yüklemeyi dene.');
    return status;
  },[]);

  useEffect(()=>{
    if(!privacyNoticeSeen)return;
    let active=true, sdk;
    SecureStore.getItemAsync(key).then(async raw=>{
      let data=raw?JSON.parse(raw):empty;
      if(data.received?.seed&&require('expo').requireOptionalNativeModule('ExpoCrypto')){
        const next=await change(data,'refresh','',Date.now(),require('expo-crypto'),null,null,inviteRelease());
        if(!active)return;
        if(next.received!==data.received)await SecureStore.setItemAsync(key,JSON.stringify(next));
        data=next;
      }
      if(active)setSaved(data);
    }).catch(()=>setMessage('Davet kaydı okunamadı.'));
    if(salesAvailable)purchaseStore().then(async value=>{
      if(!active||!value)return;
      sdk=value;
      storeRef.current=value;
      sdk.addCustomerInfoUpdateListener(updatePurchase);
      const customer=sdk.getCustomerInfo().then(info=>{if(active)updatePurchase(info);});
      const offerings=sdk.getOfferings().then(offers=>{
        if(!active)return;
        const candidates=(offers.current?.availablePackages||[]).map(pkg=>launchPlan(pkg,Platform.OS));
        setPlans(['MONTHLY','ANNUAL'].map(type=>candidates.find(plan=>plan?.type===type)).filter(Boolean));
      }).finally(()=>{if(active)setLoadingPlans(false);});
      await Promise.allSettled([customer,offerings]);
    }).catch(()=>{if(active)setLoadingPlans(false);});
    (async()=>{
      const cached=await SecureStore.getItemAsync(REWARD_CACHE);
      const legacy=cached===null?await SecureStore.getItemAsync(LEGACY_REWARD_CACHE):null;
      if(!active)return;
      setReward(readVideoReward(cached,legacy));
      setNow(Date.now());
      setRewardReady(true);
    })().catch(()=>{if(active&&adsAvailable)setMessage('Video ödülü için cihaz depolamasına erişilemedi.');});
    const app=AppState.addEventListener('change',state=>{
      if(state!=='active')return;
      storeRef.current?.getCustomerInfo().then(info=>{if(active)updatePurchase(info);}).catch(()=>{});
      setNow(Date.now());
    });
    return ()=>{
      active=false;
      storeRef.current=null;
      sdk?.removeCustomerInfoUpdateListener(updatePurchase);
      app.remove();
    };
  },[privacyNoticeSeen,updatePurchase]);

  const invite=clean(saved,now);
  const inviteRemaining=Math.max(0,invite.until-now);
  const waitingForAction=!!busy&&busy!=='expire';
  useEffect(()=>{
    if(!saved||waitingForAction||action.current)return;
    const next=clean(saved,now);
    if(JSON.stringify(next)!==JSON.stringify(saved)){
      run('expire',async()=>{
        await SecureStore.setItemAsync(key,JSON.stringify(next));
        setSaved(next);
      });
    }
  },[now,saved,waitingForAction]);
  const {remaining,wait}=videoReward(reward.until,now);
  useEffect(()=>{
    const expiry=Math.min(invite.sent?.end||Infinity,invite.received?.end||Infinity)-now;
    if(!remaining&&!inviteRemaining&&!isFinite(expiry)&&!preview)return;
    const timer=setTimeout(()=>setNow(Date.now()),Math.min(60000,expiry,inviteRemaining||Infinity,remaining||Infinity,wait||Infinity,preview?previewUntil-now:Infinity));
    return ()=>clearTimeout(timer);
  },[now,remaining,wait,saved,preview,previewUntil]);

  async function run(name,work){
    if(action.current)return false;
    action.current=name;
    setBusy(name);
    setMessage('');
    try{
      await work();
      return true;
    }catch(error){
      if(!error?.userCancelled)setMessage(messageOf(error));
      return false;
    }finally{
      action.current=null;
      setBusy(null);
    }
  }

  const rewardActive=remaining>0;
  return {
    invite,inviteReady:!!saved,inviteRemaining,
    resetTestInvite:()=>run('test-reset',async()=>{
      await SecureStore.deleteItemAsync(key);
      setSaved(empty);
      setNow(Date.now());
    }),
    updateInvite:(kind,input)=>run('invite',async()=>{
      if(!saved)return;
      try{
        checkInviteInput(kind,input);
        const {isRunningInExpoGo,requireOptionalNativeModule}=require('expo');
        if(!requireOptionalNativeModule('ExpoCrypto')){
          throw Error('Davet kodlarını kullanmak için DersPDF’nin yeni derlemesini yükle.');
        }
        const version=isRunningInExpoGo()
          ?require('expo-constants').default.expoConfig?.version
          :require('expo-application').nativeApplicationVersion;
        const app=require('expo-application');
        const crypto=require('expo-crypto');
        const iosKey='derspdf.invites.device.v1';
        let device=Platform.OS==='ios'?await SecureStore.getItemAsync(iosKey):null;
        if(!device){
          const id=Platform.OS==='ios'?await app.getIosIdForVendorAsync():app.getAndroidId();
          if(id){
            device=await crypto.digestStringAsync('SHA-256','derspdf-invite/'+Platform.OS+'/'+id.toLowerCase());
            if(Platform.OS==='ios')await SecureStore.setItemAsync(iosKey,device,{
              keychainAccessible:SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
            });
          }
        }
        const next=await change(saved,kind,input,Date.now(),crypto,version,device,inviteRelease());
        await SecureStore.setItemAsync(key,JSON.stringify(next));
        setSaved(next);
        setNow(Date.now());
        if(kind==='redeem')Alert.alert(next.count?'Davet doğrulandı':'DersPDF Plus aktif!',next.count?(3-next.count)+' davet kaldı.':'3 daveti tamamladın. 14 gün ücretsiz Plus kazandın. Kalan süreni Plus ekranında görebilirsin.');
      }catch(error){
        Alert.alert('Davet tamamlanamadı',messageOf(error));
        throw error;
      }
    }),
    active:storePlus||inviteRemaining>0||rewardActive||preview,storePlus,rewardRemaining:remaining,rewardUntil:reward.until,rewardWait:wait,rewardProgress:reward.progress,
    preview,previewUntil,previewAvailable,plans,loadingPlans,busy,message,
    purchaseAvailable,salesAvailable,adsAvailable,rewardReady,
    togglePreview:()=>{
      if(!previewAvailable)return;
      const start=Date.now();
      setNow(start);
      setPreviewUntil(preview?0:start+14*86400000);
    },
    clearMessage:()=>setMessage(''),
    purchase:plan=>run('purchase',async()=>{
      if(!salesAvailable||!storeRef.current||!plans.includes(plan))throw Error('Abonelik seçeneği şu anda hazır değil.');
      const {customerInfo}=await storeRef.current.purchasePackage(plan.package);
      if(updatePurchase(customerInfo)==='inactive')setMessage('Mağaza onayı bekleniyor.');
    }),
    restore:()=>run('restore',async()=>{
      if(!privacyNoticeSeen||!purchaseAvailable)throw Error('Mağazaya ulaşılamadı.');
      const store=storeRef.current||(!salesAvailable&&await purchaseStore());
      if(!store)throw Error('Mağazaya ulaşılamadı.');
      const info=await store.restorePurchases();
      const status=updatePurchase(info);
      if(status==='active')setMessage('Satın alımın doğrulandı. Plus özelliklerin açık.');
      if(status==='inactive')setMessage('Aktif Plus aboneliği bulunamadı. Satın alırken kullandığın mağaza hesabıyla giriş yaptığını kontrol et.');
    }),
    manage:()=>run('manage',async()=>{
      if(Platform.OS==='ios'&&storeRef.current){
        try{await storeRef.current.showManageSubscriptions();return;}catch{}
      }
      const url=Platform.OS==='ios'?'https://apps.apple.com/account/subscriptions':'https://play.google.com/store/account/subscriptions';
      await Linking.openURL(url).catch(()=>{throw Error('Abonelik ekranı açılamadı. Mağaza uygulamasındaki Abonelikler bölümünü kullan.');});
    }),
    watchAd:()=>run('video',async()=>{
      if(storePlus||!rewardReady)return;
      if(videoReward(reward.until,Date.now()).wait)throw Error('Bir video daha izlemek için kalan Plus sürenin 24 saate düşmesini bekle.');
      const earned=await playRewardedAd(async()=>{
        const next=completeVideo(reward,Date.now());
        if(!next)throw Error('Cihaz saatini kontrol et. Video ödülü eklenemedi.');
        await SecureStore.setItemAsync(REWARD_CACHE,JSON.stringify(next)).catch(()=>{
          throw Error('Video ödülü cihaza kaydedilemedi. Daha sonra tekrar dene.');
        });
        setReward(next);
        setNow(Date.now());
      });
      if(earned&&reward.progress===1)Alert.alert('DersPDF Plus aktif!','2 videoyu tamamladın. 24 saat ücretsiz Plus kazandın. Kalan süreni Plus ekranında görebilirsin.');
      setMessage(!earned?'Video tamamlanmadı. İlerlemen değişmedi.':reward.progress===1?
        'Bu cihazdaki Plus sürene 24 saat eklendi.':'İlk video tamamlandı. Bir video daha izleyince 24 saat Plus kazanırsın.');
    }),
  };
}
