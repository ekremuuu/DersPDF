import React,{useState} from 'react';
import {Alert,Animated,Easing,Modal,Pressable,Share,StyleSheet,Text,TextInput,View,useWindowDimensions} from 'react-native';
import {Ticket} from 'lucide-react-native';

const holdDuration=1200;

export function InviteReturnDialog({received,onDone}){
  const [sending,setSending]=useState(false);
  const {height,width,fontScale}=useWindowDimensions();
  const compact=height<480*fontScale;
  const sideBySide=compact&&width>=500;
  const progress=React.useRef(new Animated.Value(0)).current;
  const [buttonWidth,setButtonWidth]=useState(width);
  React.useEffect(()=>()=>progress.stopAnimation(),[progress]);
  function startHold(){
    progress.setValue(0);
    Animated.timing(progress,{
      toValue:1,duration:holdDuration,easing:Easing.linear,useNativeDriver:true,
    }).start();
  }
  React.useEffect(()=>{
    if(!received&&!sending)onDone();
  },[received,sending,onDone]);
  if(!received)return null;
  async function send(){
    if(sending)return;
    if(Date.now()>=received.end){onDone();return;}
    setSending(true);
    try{
      const result=await Share.share({message:'DersPDF doğrulama kodum '+received.code});
      if(result.action===Share.sharedAction)onDone();
    }catch{
      Alert.alert('Kod paylaşılamadı','Tekrar deneyebilirsin.');
    }finally{
      setSending(false);
    }
  }
  const text={color:'#433661',textAlign:'center',fontSize:16};
  return <Modal visible transparent animationType="fade" onRequestClose={()=>{}}>
    <View style={{flex:1,backgroundColor:'rgba(16,9,38,0.62)',paddingHorizontal:sideBySide?44:16,justifyContent:'center',alignItems:'center'}}>
      <View style={{width:'100%',maxWidth:sideBySide?580:440,backgroundColor:'#FCFAFF',borderRadius:24,
        padding:compact?12:22,gap:compact?8:14}}>
        <Text accessibilityRole="header" style={[text,{fontSize:22,fontWeight:'800'}]}>Doğrulama kodunu gönder</Text>
        <Text style={text}>Davetin sayılması için bu kodu seni davet eden arkadaşına gönder.</Text>
        <Text selectable style={[text,{backgroundColor:'#EEE6FC',borderRadius:12,padding:compact?8:14,fontSize:22,fontWeight:'800'}]}>{received.code}</Text>
        <View style={{flexDirection:sideBySide?'row':'column',gap:compact?8:14}}>
        <Pressable accessibilityRole="button" disabled={sending} onPress={send}
          style={({pressed})=>({flex:sideBySide?1:undefined,justifyContent:'center',backgroundColor:'#6934AA',padding:compact?12:15,borderRadius:14,opacity:pressed||sending?0.7:1})}>
          <Text style={[text,{color:'#FFF',fontWeight:'800'}]}>Gönder</Text>
        </Pressable>
        <Pressable accessibilityRole="button" disabled={sending} delayLongPress={holdDuration} onLongPress={onDone}
          onLayout={event=>setButtonWidth(event.nativeEvent.layout.width)}
          onPressIn={startHold} onPressOut={()=>progress.setValue(0)}
          style={{flex:sideBySide?1:undefined,justifyContent:'center',padding:compact?8:12,borderRadius:14,overflow:'hidden',backgroundColor:'#EEE7FA'}}>
          <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill,{backgroundColor:'#B89AEE',
            transform:[{translateX:progress.interpolate({inputRange:[0,1],outputRange:[-buttonWidth,0]})}]}]}/>
          <Text style={[text,{color:'#302047',fontWeight:'800'}]}>Yine de kapat</Text>
          <Text style={[text,{color:'#302047',fontSize:13,marginTop:4}]}>Kapatmak için basılı tut</Text>
        </Pressable>
        </View>
      </View>
    </View>
  </Modal>;
}

export function InvitePanel({plus,setup=false,input,onInput}){
  const [local,setLocal]=useState('');
  const [showReceived,setShowReceived]=useState(false);
  const [codeFocused,setCodeFocused]=useState(false);
  const value=setup?input:local;
  const setValue=setup?onInput:setLocal;
  const formatCode=text=>{
    const sharedCode=setup
      ?text.match(/\b[A-Z0-9]{4}(?:-[A-Z0-9]{4}){6}\b/i)?.[0]
      :text.match(/\b[A-F0-9]{4}(?:-[A-F0-9]{4}){4}(?:(?:-[A-F0-9]{4}){2})?\b/i)?.[0];
    const characters=(sharedCode??text).replace(/[^a-z0-9]/gi,'').toUpperCase().slice(0,28);
    setValue(characters.replace(/.{4}(?=.)/g,'$&-'));
  };
  const {invite,inviteReady,busy}=plus;
  if(!inviteReady)return <Text style={{color:setup?'#74688A':'#fff'}}>Davet bilgileri henüz hazır değil.</Text>;
  const {sent,received,count,joined}=invite;
  const ink={color:setup?'#433661':'#E3FAF8',fontWeight:'700',fontSize:setup?14:16,textAlign:'center'};
  const codeStyle={...ink,fontSize:setup?16:22,letterSpacing:0.8,fontVariant:['tabular-nums']};
  const action=(label,onPress,unavailable=false)=><Pressable accessibilityRole="button" disabled={!!busy||unavailable} onPress={onPress}
    style={({pressed})=>({backgroundColor:'#D4FBF1',borderRadius:12,padding:12,minHeight:44,opacity:(pressed||busy||unavailable)?0.65:1})}>
    <Text style={{color:'#074859',fontWeight:'800',textAlign:'center'}}>{label}</Text></Pressable>;
  function share(code,info){
    const url=process.env.EXPO_PUBLIC_DERSPDF_INSTALL_URL;
    Share.share({message:info+' '+code+(!setup&&url?.startsWith('https://')?'\n'+url:'')})
      .catch(()=>Alert.alert('Kod paylaşılamadı'));
  }
  const label=setup?'Davet kodu (isteğe bağlı)':'Arkadaşından gelen doğrulama kodu';
  const form=<View style={{gap:8}}>
    <Text style={[ink,{textAlign:'left'}]}>{label}</Text>
    <View style={{flexDirection:'row',alignItems:'center',gap:10,paddingHorizontal:12,borderRadius:14,borderWidth:1,
      backgroundColor:setup?'#FCF9FF':'#092B40',
      borderColor:setup?(codeFocused?'#7138A4':'#BEADD6'):(codeFocused?'#83EEE3':'#548C9E')}}>
      <Ticket size={19} color={setup?'#7138A4':'#9BE6DF'} accessible={false}/>
      <TextInput accessibilityLabel={label} value={value} onChangeText={formatCode} autoCorrect={false}
        spellCheck={false} autoCapitalize="characters" onFocus={()=>setCodeFocused(true)} onBlur={()=>setCodeFocused(false)}
        placeholder={setup?'Kodu yaz veya yapıştır':'Doğrulama kodu'} placeholderTextColor={setup?'#6D5A83':'#9ECBD2'}
        style={{flex:1,minHeight:50,paddingVertical:8,color:ink.color,fontSize:16,
          fontWeight:'700',fontVariant:['tabular-nums']}}/>
    </View>
    {!setup&&action('Daveti doğrula',async()=>{
      if(await plus.updateInvite('redeem',value))setValue('');
    },!value.trim())}
  </View>;
  return <View style={{gap:12,padding:setup?12:0,backgroundColor:setup?'#F4EFFF':'transparent',borderRadius:16}}>
    {!setup&&received&&<View accessibilityRole="tablist" style={{flexDirection:'row',gap:8}}>
      {['Davet gönder','Gelen davet'].map((label,index)=>{
        const selected=showReceived===(index===1);
        return <Pressable key={label} accessibilityRole="tab" accessibilityState={{selected}}
          onPress={()=>setShowReceived(index===1)} style={{flex:1,minHeight:44,padding:8,justifyContent:'center',
            borderRadius:10,backgroundColor:selected?'#24617A':'#163B51'}}>
          <Text style={ink}>{label}</Text>
        </Pressable>;
      })}
    </View>}
    {received&&!setup&&showReceived&&<>
      <Text style={ink}>Bu kodu seni davet edene geri gönder.</Text>
      <Text selectable style={codeStyle}>{received.code}</Text>
      {action('Doğrulama kodunu paylaş',()=>share(received.code,'DersPDF doğrulama kodum'))}
    </>}
    {setup?(!joined&&form):(!received||!showReceived)&&<>
      <Text style={ink}>{3-count} davet kaldı</Text>
      {sent?<>
        <View style={{gap:6,padding:12,borderRadius:12,backgroundColor:'#19465D'}}>
          <Text selectable style={codeStyle}>{sent.seed}</Text>
          <Text style={{color:'#BCE4E6',textAlign:'center'}}>Son kullanım {new Date(sent.end).toLocaleString('tr-TR')}</Text>
        </View>
        {action('Davet kodunu paylaş',()=>share(sent.seed,'DersPDF kurulumunda bu kodu gir ve çıkan doğrulama kodunu bana gönder.'))}
        {form}
      </>:action('24 saatlik davet kodu oluştur',()=>plus.updateInvite('issue',''))}
    </>}
  </View>;
}
