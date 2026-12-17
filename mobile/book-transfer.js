import React,{useEffect,useRef,useState} from 'react';
import { ActivityIndicator,Animated,Modal,Text,View } from 'react-native';
import * as Linking from 'expo-linking';
import { CheckCircle2,RefreshCw } from 'lucide-react-native';
import { Button,EntryMotion,useTheme } from './ui';
import { downloadLocalShare } from './local-share';

function size(bytes){
  if(bytes<1048576)return Math.ceil(bytes/1024)+' KB';
  return (bytes/1048576).toLocaleString('tr-TR',{maximumFractionDigits:1})+' MB';
}

export function TransferProgress({received=0,total=0,phase,upload=false,label:customLabel}){
  const {c,s}=useTheme();
  const progress=useRef(new Animated.Value(0)).current;
  const percent=total?Math.min(100,Math.floor(received*100/total)):0;
  useEffect(()=>{
    const animation=Animated.timing(progress,{toValue:percent,duration:120,useNativeDriver:false});
    animation.start();
    return ()=>animation.stop();
  },[percent,progress]);
  const label=customLabel||(upload?'Kitap yükleniyor':phase==='retry'?'Yeniden bağlanılıyor':
    phase==='connecting'?'Kitaba bağlanılıyor':percent===100?'Dosya kontrol ediliyor':'Kitap indiriliyor');
  return <View accessibilityRole="progressbar" accessibilityLabel={label}
    accessibilityValue={total?{min:0,max:100,now:percent}:undefined} style={{gap:10}}>
    <View style={{flexDirection:'row',alignItems:'center',gap:10}}>
      <ActivityIndicator color={c.plum}/>
      <Text style={[s.field,{flex:1}]}>{label}</Text>
      {total>0&&<Text style={s.field}>%{percent}</Text>}
    </View>
    {total>0&&<>
      <View style={{height:9,borderRadius:5,overflow:'hidden',backgroundColor:c.badgeTrack}}>
        <Animated.View style={{height:9,borderRadius:5,backgroundColor:c.emeraldBright,
          width:progress.interpolate({inputRange:[0,100],outputRange:['0%','100%']})}}/>
      </View>
      <Text style={s.meta}>{size(received)} / {size(total)}</Text>
    </>}
  </View>;
}

export function useBookReceiver(onReady,reading){
  const {s,c}=useTheme();
  const [transfer,setTransfer]=useState(null);
  const active=useRef(null);

  function dismiss(){
    const job=active.current;
    active.current=null;
    job?.controller.abort();
    if(job?.file?.exists)job.file.delete();
    setTransfer(null);
  }

  async function receive(link){
    if(!link||active.current)return;
    let queryParams;
    try{queryParams=Linking.parse(link).queryParams;}catch{return;}
    const id=queryParams?.id;
    if(typeof id!=='string'||!/^[a-f0-9-]{36}$/.test(id))return;
    const name=typeof queryParams?.name==='string'&&queryParams.name.trim()?queryParams.name:'Paylaşılan kitap.pdf';
    const job={controller:new AbortController(),link,name};
    active.current=job;
    const update=state=>{if(active.current===job)setTransfer(state);};
    update({phase:'connecting'});
    try{
      const file=await downloadLocalShare(id,link,job.controller.signal,update);
      if(active.current!==job){if(file.exists)file.delete();return;}
      job.file=file;
      update({phase:'done',total:file.size});
    }catch(error){
      update({phase:'error',message:error.message});
    }
  }

  useEffect(()=>{
    let mounted=true;
    Linking.getInitialURL().then(url=>{if(mounted)receive(url);}).catch(()=>{});
    const subscription=Linking.addEventListener('url',event=>receive(event.url));
    return ()=>{
      mounted=false;
      subscription.remove();
      active.current?.controller.abort();
      if(active.current?.file?.exists)active.current.file.delete();
      active.current=null;
    };
  },[]);

  if(!transfer)return null;
  const done=transfer.phase==='done';
  const failed=transfer.phase==='error';
  return <Modal transparent animationType="fade" onRequestClose={dismiss}
    supportedOrientations={['portrait','portrait-upside-down','landscape-left','landscape-right']}>
    <View style={{flex:1,backgroundColor:'rgba(16,9,26,0.52)',padding:18,justifyContent:'center',alignItems:'center'}}>
      <EntryMotion style={[s.card,{width:'100%',maxWidth:420,padding:20,gap:16}]}>
        <Text accessibilityRole="header" style={s.title}>{done?'Kitap alındı':failed?'Kitap alınamadı':'QR ile kitap al'}</Text>
        {done?<View style={s.row}>
          <CheckCircle2 color={c.emerald} size={24}/>
          <Text style={[s.bodyText,{flex:1}]}>{size(transfer.total)} · {reading?'Kitaplığa döndüğünde dersini seçebilirsin.':'Kitaplığına eklemek için bir ders seç.'}</Text>
        </View>:failed?<Text accessibilityRole="alert" style={s.bodyText}>{transfer.message}</Text>:<TransferProgress {...transfer}/>}
        <View style={s.row}>
          {done&&<Button primary title={reading?'Tamam':'Ders seç'} onPress={()=>{
            const {file,name}=active.current||{};
            if(!file)return;
            active.current=null;
            setTransfer(null);
            onReady({name,uri:file.uri,shared:true});
          }}/>}
          {failed&&<Button primary title="Tekrar dene" icon={RefreshCw} onPress={()=>{
            const link=active.current?.link;
            dismiss();
            receive(link);
          }}/>}
          <Button quiet title={failed?'Kapat':'Vazgeç'} onPress={dismiss}/>
        </View>
      </EntryMotion>
    </View>
  </Modal>;
}
