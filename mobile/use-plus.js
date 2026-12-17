import { useCallback,useEffect,useRef,useState } from 'react';
import { AppState } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { storePlusStatus } from './store-entitlement.cjs';
import { adsAvailable, clearRewardSession, playRewardedAd, purchaseAvailable, purchaseStore,
  readRewardSession, rewardRequest, rewardsAvailable, saveRewardSession } from './plus-services';

const REWARD_CACHE='derspdf.plus.until';
const messageOf=error=>error?.message||'İşlem tamamlanamadı. Biraz sonra tekrar dene.';
const confirmationDelay=()=>new Promise(resolve=>setTimeout(resolve,1700));

const PACKAGE_ORDER=['MONTHLY','ANNUAL'];
function sortPackages(list){
  return [...list].sort((a,b)=>(PACKAGE_ORDER.indexOf(a.packageType)+1||99)-(PACKAGE_ORDER.indexOf(b.packageType)+1||99));
}

export function usePlus(){
  const [storePlus,setStorePlus]=useState(false);
  // Ödül Plus'ının bitiş zamanı (epoch ms). 0: ödül Plus'ı yok.
  const [rewardUntil,setRewardUntil]=useState(0);
  const [tick,setTick]=useState(0);
  const [preview,setPreview]=useState(false);
  const [packages,setPackages]=useState([]);
  const [account,setAccount]=useState(null);
  const [busy,setBusy]=useState(null);
  const [message,setMessage]=useState('');
  const storeRef=useRef(null);
  const sessionRef=useRef(null);
  const action=useRef(null);
  const refresh=useRef(null);

  const updatePurchase=useCallback(info=>{
    const status=storePlusStatus(info);
    setStorePlus(status==='active');
    if(status==='unverified')setMessage('Plus satın alımı doğrulanamadı. İnternete bağlanıp satın alımlarını geri yüklemeyi dene.');
    return status;
  },[]);

  const refreshAccount=useCallback(()=>{
    if(refresh.current)return refresh.current;
    const initial=sessionRef.current;
    if(!initial)return Promise.resolve(null);

    refresh.current=(async()=>{
      let auth=initial;
      let status;
      try{
        status=await rewardRequest('/me',{accessToken:auth.accessToken});
      }catch(error){
        if(error.status!==401)throw error;
        try{
          auth=await rewardRequest('/auth/refresh',{body:{refreshToken:auth.refreshToken}});
        }catch(refreshError){
          if(refreshError.status===401&&sessionRef.current===initial){
            sessionRef.current=null;
            setAccount(null);
            setRewardUntil(0);
            await Promise.all([clearRewardSession(),SecureStore.deleteItemAsync(REWARD_CACHE)]);
          }
          throw refreshError;
        }
        if(sessionRef.current!==initial)return null;
        await saveRewardSession(auth);
        sessionRef.current=auth;
        status=await rewardRequest('/me',{accessToken:auth.accessToken});
      }
      if(sessionRef.current!==auth)return null;
      await SecureStore.setItemAsync(REWARD_CACHE,String(status.plusUntil||0));
      if(sessionRef.current!==auth)return null;
      setAccount(status);
      setRewardUntil(status.plus===true?Number(status.plusUntil)||0:0);
      return status;
    })().finally(()=>{refresh.current=null;});
    return refresh.current;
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
    if(rewardsAvailable){
      Promise.all([readRewardSession(),SecureStore.getItemAsync(REWARD_CACHE)]).then(([session,cached])=>{
        if(!active||!session||sessionRef.current)return;
        sessionRef.current=session;
        setRewardUntil(Number(cached)||0);
        return refreshAccount();
      }).catch(()=>{});
    }
    const app=AppState.addEventListener('change',state=>{
      if(state!=='active')return;
      storeRef.current?.getCustomerInfo().then(info=>{if(active)updatePurchase(info);}).catch(()=>{});
      refreshAccount().catch(()=>{});
    });
    return ()=>{
      active=false;
      sdk?.removeCustomerInfoUpdateListener(updatePurchase);
      app.remove();
    };
  },[refreshAccount,updatePurchase]);

  // Süre bitince ekran kendiliğinden kapansın diye bitiş anında yeniden çizilir.
  useEffect(()=>{
    if(!rewardUntil)return;
    const wait=rewardUntil-Date.now();
    if(wait<=0){setTick(value=>value+1);return;}
    const timer=setTimeout(()=>setTick(value=>value+1),Math.min(wait+50,2147483647));
    return ()=>clearTimeout(timer);
  },[rewardUntil]);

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

  const rewardActive=rewardUntil>Date.now();
  void tick;
  return {
    active:storePlus||rewardActive||preview,storePlus,rewardActive,rewardUntil:rewardActive?rewardUntil:0,
    preview,packages,account,busy,message,
    purchaseAvailable,rewardsAvailable,adsAvailable,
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
    sendCode:email=>run('sendCode',async()=>{
      await rewardRequest('/auth/send',{body:{email}});
      setMessage('Doğrulama kodunu e-posta kutunda görebilirsin.');
    }),
    signIn:(email,code)=>run('signIn',async()=>{
      const session=await rewardRequest('/auth/verify',{body:{email,code}});
      if(refresh.current)await refresh.current.catch(()=>{});
      await saveRewardSession(session);
      sessionRef.current=session;
      await refreshAccount();
    }),
    signOut:()=>run('signOut',async()=>{
      if(refresh.current)await refresh.current.catch(()=>{});
      sessionRef.current=null;
      setAccount(null);
      setRewardUntil(0);
      await Promise.all([clearRewardSession(),SecureStore.deleteItemAsync(REWARD_CACHE)]);
    }),
    acceptInvite:code=>run('invite',async()=>{
      await refreshAccount();
      await rewardRequest('/invites/accept',{body:{code},accessToken:sessionRef.current?.accessToken});
      await refreshAccount();
      setMessage('Davet kabul edildi.');
    }),
    refreshRewards:()=>run('refresh',refreshAccount),
    watchAd:()=>run('video',async()=>{
      // Aboneliği olan kullanıcıya reklam gerekmez; ödül Plus'ı varken süre biriktirmeye devam edilir.
      if(storePlus)return;
      const before=await refreshAccount();
      if(!before)return;
      const {ticket,userId}=await rewardRequest('/reward/ticket',{body:{},accessToken:sessionRef.current?.accessToken});
      if(!await playRewardedAd(ticket,userId)){
        setMessage('Video tamamlanmadı.');
        return;
      }
      setMessage('Ödül doğrulanıyor…');
      for(let attempt=0;attempt<4;attempt++){
        const status=await refreshAccount();
        if(status?.ads>before.ads){setMessage('Ödüllü video sayacına eklendi.');return;}
        if(attempt<3)await confirmationDelay();
      }
      setMessage('Doğrulama sürüyor. İlerlemeni Yenile ile kontrol edebilirsin.');
    }),
  };
}
