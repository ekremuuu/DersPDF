import {useEffect, useRef, useState} from 'react';
import {AppState} from 'react-native';
import Constants from 'expo-constants';
import { fetch } from 'expo/fetch';
import { File, Paths } from 'expo-file-system';
import * as Linking from 'expo-linking';

function localHost(host){
  const url=new URL('http://'+host);
  if(!/^\d+\.\d+\.\d+\.\d+$/.test(url.hostname))throw Error('Yerel Wi-Fi adresi gerekli.');
  const parts=url.hostname.split('.').map(Number);
  const [a,b]=parts;
  if(parts.length===4&&(a===10||a===192&&b===168||a===172&&b>=16&&b<=31||a===127))return url.host;
  throw Error('QR aktarımı için yerel Wi-Fi adresi gerekli.');
}

function relay(link){
  if(link&&/^exps?:\/\//i.test(link)){
    const url=new URL(link);
    if(url.host&&url.pathname.endsWith('/--/kitap')){
      return (url.protocol==='exps:'?'https://':'http://')+localHost(url.host)+'/derspdf/books';
    }
  }
  const host=Constants.expoConfig?.hostUri;
  if(!host)throw Error('Yerel QR paylaşımı için aynı Wi-Fi ağındaki Expo sunucusuna bağlan.');
  return 'http://'+localHost(host)+'/derspdf/books';
}

// The screen owns the controller even after the upload finishes.
export function useQrShare(){
  const [link,setLink]=useState('');
  const owner=useRef(null);
  function stop(){
    owner.current?.abort();
    owner.current=null;
    setLink('');
  }
  useEffect(()=>{
    const sub=AppState.addEventListener('change',state=>{
      if(state!=='active'&&owner.current)stop();
    });
    return ()=>{sub.remove();owner.current?.abort();owner.current=null;};
  },[]);
  function begin(){
    stop();
    owner.current=new AbortController();
    return owner.current;
  }
  async function publish(file,name,onProgress,signal){
    if(signal.aborted)return;
    const endpoint=relay(Linking.createURL('kitap'));
    const response=await fetch(endpoint,{method:'POST',headers:{'X-DersPDF-Session':'1'},redirect:'error',signal});
    if(response.status!==201)throw Error('Yerel QR sunucusunu güncelleyip yeniden başlat.');
    const {id,token}=await response.json();
    if(!/^[a-f0-9-]{36}$/.test(id)||!token)throw Error('Geçersiz QR oturumu.');
    const url=endpoint+'/'+id;
    const headers={'X-DersPDF-Token':token};
    let timer,pending=false;
    function release(){
      clearInterval(timer);
      fetch(url,{method:'DELETE',headers,redirect:'error'}).catch(()=>{});
    }
    if(signal.aborted){release();return;}
    signal.addEventListener('abort',release,{once:true});
    timer=setInterval(async()=>{
      if(signal.aborted||pending)return;
      if(AppState.currentState!=='active'){stop();return;}
      pending=true;
      const ping=new AbortController();
      const timeout=setTimeout(()=>ping.abort(),4000);
      try{
        const result=await fetch(url,{method:'POST',headers,redirect:'error',signal:ping.signal});
        if(result.status!==204&&!signal.aborted)stop();
      }catch{
        if(!signal.aborted)stop();
      }finally{clearTimeout(timeout);pending=false;}
    },5000);
    const result=await file.upload(url,{httpMethod:'PUT',signal,headers:{...headers,'Content-Type':'application/pdf'},onProgress});
    if(result.status===415)throw Error('Seçilen dosyanın PDF biçimini kontrol et.');
    if(result.status!==201)throw Error('Yerel paylaşım sunucusuna ulaşılamadı.');
    if(!signal.aborted)setLink(Linking.createURL('kitap',{queryParams:{id,name}}));
  }
  return {link,begin,stop,publish};
}

class ShareError extends Error {}

export async function downloadLocalShare(id,link,signal,onProgress){
  if(!/^[a-f0-9-]{36}$/.test(id))throw new ShareError('QR kodu geçersiz.');
  const endpoint=relay(link)+'/'+id;
  const file=new File(Paths.cache,id+'-'+Date.now()+'.pdf');
  let received=0,total=0;
  let handle;
  try{
    let attempt=0;
    const blockSize=1024*1024;
    while(!total||received<total){
      if(signal.aborted)throw Error('İptal edildi.');
      const request=new AbortController();
      const abort=()=>request.abort();
      signal.addEventListener('abort',abort);
      let timeout=setTimeout(abort,15000);
      let lastUpdate=0;
      try{
        if(attempt||!received)onProgress({phase:attempt?'retry':'connecting',received,total});
        if(attempt)await new Promise(resolve=>setTimeout(resolve,attempt*750));
        const response=await fetch(endpoint,{redirect:'error',
          headers:{Range:`bytes=${received}-${received+blockSize-1}`},signal:request.signal
        });
        if(response.status===404)throw new ShareError('Kitap bu sunucuda bulunamadı. Gönderen kişiden yeni bir QR kodu iste.');
        if(response.status>=500)throw Error('Sunucu yanıt vermedi.');
        if(![200,206].includes(response.status)||!response.headers.get('content-type')?.startsWith('application/pdf')){
          throw new ShareError('QR kodundan geçerli bir PDF alınamadı. Yeni bir kod iste.');
        }
        const length=Number(response.headers.get('content-length'));
        const range=response.headers.get('content-range');
        const size=response.status===200?length:Number(range?.split('/')[1]);
        if(!Number.isSafeInteger(size)||size<=0||total&&total!==size){
          throw new ShareError('Kitabın boyutu doğrulanamadı. Yeni bir QR kodu iste.');
        }
        total=size;
        if(response.status===200){
          // Older relays ignore ranges. Stream straight to disk instead of buffering the book.
          abort();
          clearTimeout(timeout);
          handle?.close();
          handle=null;
          received=0;
          await File.downloadFileAsync(endpoint,file,{idempotent:true,signal,onProgress:({bytesWritten})=>{
            if(Date.now()-lastUpdate<200&&bytesWritten!==total)return;
            lastUpdate=Date.now();
            onProgress({phase:'downloading',received:bytesWritten,total});
          }});
          handle=file.open();
          break;
        }
        if(length!==Math.min(blockSize,total-received)||range!==`bytes ${received}-${received+length-1}/${total}`){
          throw new ShareError('Kitap kaldığı yerden alınamadı. Tekrar dene.');
        }
        if(!received||attempt)onProgress({phase:'downloading',received,total});
        const block=new Uint8Array(await response.arrayBuffer());
        if(block.length!==length||request.signal.aborted)throw Error('Eksik aktarım');
        try{
          if(!handle){
            file.create();
            handle=file.open();
          }
          await handle.writeBytes(block);
        }catch{throw new ShareError('Kitap kaydedilemedi. Cihazdaki boş alanı kontrol et.');}
        received+=length;
        attempt=0;
        onProgress({phase:'downloading',received,total});
      }catch(error){
        abort();
        if(signal.aborted||error instanceof ShareError)throw error;
        if(++attempt>2)throw new ShareError('Bağlantı kesildi. İki cihazın aynı Wi-Fi ağında olduğundan ve Expo sunucusunun açık kaldığından emin ol.');
      }finally{
        clearTimeout(timeout);
        signal.removeEventListener('abort',abort);
      }
    }
    handle.offset=0;
    const prefix=await handle.readBytes(Math.min(total,1024));
    handle.close();
    handle=null;
    if(file.size!==total||!String.fromCharCode(...prefix).includes('%PDF-')){
      throw new ShareError('Dosya eksik veya geçerli bir PDF değil. Yeni bir QR kodu iste.');
    }
    return file;
  }catch(error){
    handle?.close();
    if(file.exists)file.delete();
    if(error instanceof ShareError||signal.aborted)throw error;
    throw new ShareError('Dosya açılamadı. Cihazdaki boş alanı kontrol edip tekrar dene.');
  }
}
