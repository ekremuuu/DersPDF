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

export async function localShareLink(file,name,onProgress,signal){
  const endpoint=relay(Linking.createURL('kitap'));
  let lastUpdate=0;
  const result=await file.upload(endpoint,{signal,headers:{'Content-Type':'application/pdf'},onProgress:event=>{
    if(Date.now()-lastUpdate<200&&event.bytesSent!==event.totalBytes)return;
    lastUpdate=Date.now();
    onProgress?.(event);
  }});
  if(result.status===415)throw Error('Seçilen dosyanın PDF biçimini kontrol et.');
  if(result.status!==201)throw Error('Yerel paylaşım sunucusuna ulaşılamadı.');
  const {id}=JSON.parse(result.body);
  return Linking.createURL('kitap',{queryParams:{id,name}});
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
