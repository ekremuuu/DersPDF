import {useEffect,useRef} from 'react';
import {AppState} from 'react-native';
import {isRunningInExpoGo,requireOptionalNativeModule} from 'expo';
import {applicationId} from 'expo-application';
import {markStoreReviewRequested,storeReviewDue} from './store';

export function useStoreReview(reader,session,blocked){
  const wasReading=useRef(false);
  useEffect(()=>{
    const returned=wasReading.current&&!reader;
    wasReading.current=!!reader;
    if(!returned||blocked||!session||session.end-session.start<300000||Date.now()-session.end>30000)return;
    if(__DEV__||isRunningInExpoGo()||applicationId==='app.derspdf.mobile.preview')return;
    // Older OTA clients do not contain the native review module.
    if(!requireOptionalNativeModule('ExpoStoreReview'))return;
    let cancelled=false;
    async function request(){
      if(!storeReviewDue(Date.now()))return;
      const review=require('expo-store-review');
      if(!await review.isAvailableAsync()||cancelled||AppState.currentState!=='active')return;
      // Stores don't disclose whether the prompt appeared or a rating was left.
      markStoreReviewRequested(Date.now());
      await review.requestReview();
    }
    const timer=setTimeout(()=>request().catch(()=>{}),1500);
    return ()=>{cancelled=true;clearTimeout(timer);};
  },[reader,session?.start,session?.end,blocked]);
}
