import {Platform} from 'react-native';
import {requireOptionalNativeModule} from 'expo';
import Constants from 'expo-constants';
import {Storage} from 'expo-sqlite/kv-store';

const key='support.pendingCrash.v1';
const sessionStart=Date.now();
const native=requireOptionalNativeModule('DersDiagnostics');
export function recordCrash(kind,details=''){
  try{
    Storage.setItemSync(key,JSON.stringify({time:Date.now(),body:[kind,`Sürüm: ${Constants.expoConfig?.version||'?'}`,`${Platform.OS} ${Platform.Version}`,details].filter(Boolean).join('\n')}));
  }catch{} // Never interrupt the original crash handler or PDF recovery.
}
export function installDiagnostics(){
  const errors=global.ErrorUtils;
  if(errors?.getGlobalHandler&&errors?.setGlobalHandler&&!global.__dersFatalHandler){
    const original=errors.getGlobalHandler();
    errors.setGlobalHandler((err,fatal)=>{
      try{if(fatal){
        // Keep bundle positions only; error text, function names and file paths can contain user data.
        const positions=String(err?.stack||'').split('\n').slice(1,12).map(line=>line.match(/:(\d+:\d+)\)?\s*$/)?.[1]).filter(Boolean);
        recordCrash('JavaScript çalışma zamanı hatası',positions.join(' ← '));
      }}finally{original(err,fatal);}
    });
    global.__dersFatalHandler=true;
  }
  try{native?.start();}catch{}
}
export function previousCrash(){
  let js=null,os=null;
  try{const entry=JSON.parse(Storage.getItemSync(key));if(entry?.time<sessionStart)js=entry;}catch{}
  try{os=native?.previousCrash()||null;}catch{}
  if(!js&&!os)return null;
  return {body:[js&&`${new Date(js.time).toISOString()}\n${js.body}`,os].filter(Boolean).join('\n\n'),clear(){
    try{if(js&&JSON.parse(Storage.getItemSync(key))?.time===js.time)Storage.removeItemSync(key);}catch{}
    try{if(os)native.clearCrash();}catch{}
  }};
}
