import { useCallback,useEffect,useRef,useState } from 'react';
import { AppState } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { storePlusStatus } from './store-entitlement.cjs';
import { adsAvailable, playRewardedAd, purchaseAvailable, purchaseStore } from './plus-services';
import { completeVideo, readVideoReward, videoReward } from './video-reward.cjs';

const LEGACY_REWARD_CACHE='derspdf.plus.videoUntil.v1';
const REWARD_CACHE='derspdf.plus.videoReward.v2';
const messageOf=error=>error?.message||'İşlem tamamlanamadı. Biraz sonra tekrar dene.';

const PACKAGE_ORDER=['MONTHLY','ANNUAL'];
function sortPackages(list){
  return [...list].sort((a,b)=>(PACKAGE_ORDER.indexOf(a.packageType)+1||99)-(PACKAGE_ORDER.indexOf(b.packageType)+1||99));
}

export function usePlus(){
  const [storePlus,setStorePlus]=useState(false);
  const [reward,setReward]=useState({until:0,progress:0});
  const [now,setNow]=useState(Date.now);
  const [rewardReady,setRewardReady]=useState(false);
  const [preview,setPreview]=useState(false);
  const [packages,setPackages]=useState([]);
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
    let active=true, sdk;
    purchaseStore().then(async value=>{
      if(!active||!value)return;
      sdk=value;
      storeRef.current=value;
      sdk.addCustomerInfoUpdateListener(updatePurchase);
      const [info,offers]=await Promise.allSettled([sdk.getCustomerInfo(),sdk.getOfferings()]);
      if(!active)return;
      if(info.status==='fulfilled')updatePurchase(info.value);
      if(offers.status==='fulfilled')setPackages(sortPackages(offers.value.current?.availablePackages||[]));
    }).catch(()=>{});
    if(adsAvailable)(async()=>{
      const cached=await SecureStore.getItemAsync(REWARD_CACHE);
      const legacy=cached===null?await SecureStore.getItemAsync(LEGACY_REWARD_CACHE):null;
      if(!active)return;
      setReward(readVideoReward(cached,legacy));
      setNow(Date.now());
      setRewardReady(true);
    })().catch(()=>{if(active)setMessage('Video ödülü için cihaz depolamasına erişilemedi.');});
    const app=AppState.addEventListener('change',state=>{
      if(state!=='active')return;
      storeRef.current?.getCustomerInfo().then(info=>{if(active)updatePurchase(info);}).catch(()=>{});
      setNow(Date.now());
    });
    return ()=>{
      active=false;
      sdk?.removeCustomerInfoUpdateListener(updatePurchase);
      app.remove();
    };
  },[updatePurchase]);

  const {remaining,wait}=videoReward(reward.until,now);
  useEffect(()=>{
    if(!remaining)return;
    const timer=setTimeout(()=>setNow(Date.now()),Math.min(60000,remaining,wait||Infinity));
    return ()=>clearTimeout(timer);
  },[now,remaining,wait]);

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
    active:storePlus||rewardActive||preview,storePlus,rewardRemaining:remaining,rewardWait:wait,rewardProgress:reward.progress,
    preview,packages,busy,message,
    purchaseAvailable,adsAvailable,rewardReady,
    togglePreview:()=>{if(__DEV__)setPreview(value=>!value);},
    clearMessage:()=>setMessage(''),
    purchase:pkg=>run('purchase',async()=>{
      if(!storeRef.current||!pkg)throw Error('Abonelik seçeneği şu anda hazır değil.');
      const {customerInfo}=await storeRef.current.purchasePackage(pkg);
      if(updatePurchase(customerInfo)==='inactive')setMessage('Mağaza onayı bekleniyor.');
    }),
    restore:()=>run('restore',async()=>{
      if(!storeRef.current)throw Error('Mağazaya ulaşılamadı.');
      const info=await storeRef.current.restorePurchases();
      const status=updatePurchase(info);
      if(status==='active')setMessage('Satın alımın doğrulandı. Plus özelliklerin açık.');
      if(status==='inactive')setMessage('Aktif Plus aboneliği bulunamadı. Satın alırken kullandığın mağaza hesabıyla giriş yaptığını kontrol et.');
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
      setMessage(!earned?'Video tamamlanmadı. İlerlemen değişmedi.':reward.progress===1?
        'Bu cihazdaki Plus sürene 24 saat eklendi.':'İlk video tamamlandı. Bir video daha izleyince 24 saat Plus kazanırsın.');
    }),
  };
}
