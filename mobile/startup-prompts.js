import {AppState} from 'react-native';
import {requireOptionalNativeModule} from 'expo';
import {previousCrash} from './diagnostics';
import {composeSupport,SUPPORT} from './support';

export function getExpoUpdates(){
  if(__DEV__||!requireOptionalNativeModule('ExpoUpdates'))return null;
  return require('expo-updates');
}
let started=false;
export async function runStartupPrompts(ask){
  if(started||AppState.currentState==='background')return;
  started=true;
  const crash=previousCrash();
  if(crash){
    if(await ask({title:'Çökme raporunu paylaşmak ister misin?',message:`Önceki kullanımda teknik bir hata kaydedildi. PDF’lerin ve notların eklenmez. Raporu ${SUPPORT} adresine göndermeden önce inceleyebilirsin.`,cancel:'Paylaşma',confirm:'Gönder'})){
      if(await composeSupport('Çökme raporu',crash.body))crash.clear();
    }else crash.clear();
    return; // Do not stack another dialog over the user's share sheet or email composer.
  }
  await checkUpdates(ask);
}

let checking=false;
export async function checkUpdates(ask,setState){
  if(__DEV__||checking)return;
  checking=true;
  let downloading=false;
  const current={title:'Uygulama güncel',message:'DersPDF’nin en son sürümünü kullanıyorsun.'};
  try{
    const Updates=getExpoUpdates();
    if(!Updates?.isEnabled)return;
    setState?.('checking');
    const result=await Updates.checkForUpdateAsync();
    if(AppState.currentState!=='active')return;
    if(!result.isAvailable&&!result.isRollBackToEmbedded){
      if(setState)await ask(current);
      return;
    }
    if(!await ask({kind:'download',title:'DersPDF güncellensin mi?',message:'Yeni sürümü şimdi indirebilirsin. Çalışman bölünmez, güncelleme bir sonraki açılışta uygulanır.',cancel:'Şimdi değil',confirm:'Güncelle'}))return;
    downloading=true;
    setState?.('downloading');
    const downloaded=await Updates.fetchUpdateAsync();
    if(AppState.currentState==='active')await ask(downloaded.isNew||downloaded.isRollBackToEmbedded?
      {kind:'success',title:'Güncelleme hazır',message:'DersPDF’yi bir sonraki açışında yeni sürümü kullanacaksın.'}:current);
  }catch{
    if((setState||downloading)&&AppState.currentState==='active')await ask({kind:'error',title:downloading?'Güncelleme indirilemedi':'Güncellemeler kontrol edilemedi',message:'Bağlantını kontrol edip tekrar dene. Mevcut sürümü kullanmaya devam edebilirsin.'});
  }finally{
    checking=false;
    setState?.('');
  }
}
