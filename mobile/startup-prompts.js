import {Alert,AppState} from 'react-native';
import {requireOptionalNativeModule} from 'expo';
import {previousCrash} from './diagnostics';
import {composeSupport,SUPPORT} from './support';

const ask=(title,text,no,yes)=>new Promise(resolve=>Alert.alert(title,text,[
  {text:no,style:'cancel',onPress:()=>resolve(false)}, {text:yes,onPress:()=>resolve(true)},
],{cancelable:false}));
export function getExpoUpdates(){
  if(__DEV__||!requireOptionalNativeModule('ExpoUpdates'))return null;
  return require('expo-updates');
}
let started=false;
export async function runStartupPrompts(){
  if(started||AppState.currentState==='background')return;
  started=true;
  const crash=previousCrash();
  if(crash){
    if(await ask('Çökme raporunu paylaşmak ister misin?',`Önceki kullanımda teknik bir hata kaydedildi. PDF’lerin ve notların eklenmez. Raporu ${SUPPORT} adresine göndermeden önce inceleyebilirsin.`,'Paylaşma','Gönder')){
      if(await composeSupport('Çökme raporu',crash.body))crash.clear();
    }else crash.clear();
    return; // Do not stack another dialog over the user's share sheet or email composer.
  }
  if(__DEV__)return;
  try{
    const Updates=getExpoUpdates();
    if(!Updates?.isEnabled)return;
    const result=await Updates.checkForUpdateAsync();
    if((!result.isAvailable&&!result.isRollBackToEmbedded)||AppState.currentState!=='active')return;
    if(!await ask('DersPDF güncellensin mi?','Yeni sürümü şimdi indirebilirsin. Çalışman bölünmez; güncelleme bir sonraki açılışta kullanılır.','Şimdi değil','Güncelle'))return;
    try{await Updates.fetchUpdateAsync();}catch{Alert.alert('Güncelleme indirilemedi','Mevcut sürümü kullanmaya devam edebilirsin.');return;}
    Alert.alert('Güncelleme hazır','DersPDF’yi bir sonraki açışında yeni sürüm kullanılacak.');
  }catch{ /* A missing native module or offline check must not interrupt study. */ }
}
