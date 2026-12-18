import React,{createContext,useCallback,useContext,useRef,useState} from 'react';
import {Alert,Modal,Platform,Pressable,ScrollView,StyleSheet,Text,View} from 'react-native';
import {CircleAlert,CircleCheck,Download,Info} from 'lucide-react-native';
import {EntryMotion,useMotionEnabled} from './ui';

const DialogContext=createContext(null);
export const useAppDialog=()=>useContext(DialogContext);
const icons={info:Info,download:Download,success:CircleCheck,error:CircleAlert};

export function AppDialogProvider({children}){
  if(Platform.OS==='android')return <AndroidDialogProvider>{children}</AndroidDialogProvider>;
  return <DialogContext.Provider value={nativeDialog}>{children}</DialogContext.Provider>;
}

function nativeDialog({title,message,cancel,confirm}){
  return new Promise(resolve=>{
    const buttons=[];
    if(cancel)buttons.push({text:cancel,style:'cancel',onPress:()=>resolve(false)});
    buttons.push({text:confirm||'Tamam',onPress:()=>resolve(true)});
    Alert.alert(title,message,buttons);
  });
}

function AndroidDialogProvider({children}){
  const [dialog,setDialog]=useState(null);
  const pending=useRef(null);
  const motion=useMotionEnabled();
  const ask=useCallback(options=>new Promise(resolve=>{
    if(pending.current){resolve(false);return;}
    pending.current=resolve;
    setDialog(options);
  }),[]);
  function close(answer){
    const resolve=pending.current;
    pending.current=null;
    setDialog(null);
    resolve?.(answer);
  }
  const Icon=icons[dialog?.kind]||Info;
  const accent=dialog?.kind==='error'?'#FFAD91':'#74C8BC';
  return <DialogContext.Provider value={ask}>
    {children}
    {dialog&&<Modal transparent statusBarTranslucent animationType={motion?'fade':'none'}
      supportedOrientations={['portrait','portrait-upside-down','landscape-left','landscape-right']}
      onRequestClose={()=>close(false)}>
      <View style={styles.shade} accessibilityViewIsModal>
        <EntryMotion style={styles.card}>
          <ScrollView bounces={false} overScrollMode="never" contentContainerStyle={styles.content}>
            <View style={[styles.badge,{backgroundColor:accent+'14'}]}><Icon size={26} color={accent}/></View>
            <Text accessibilityRole="header" style={styles.title}>{dialog.title}</Text>
            <Text style={styles.body}>{dialog.message}</Text>
            <Pressable accessibilityRole="button" onPress={()=>close(true)}
              style={({pressed})=>[styles.action,styles.primary,pressed&&styles.pressed]}>
              <Text style={styles.label}>{dialog.confirm||'Tamam'}</Text>
            </Pressable>
            {!!dialog.cancel&&<Pressable accessibilityRole="button" onPress={()=>close(false)}
              style={({pressed})=>[styles.action,styles.secondary,pressed&&styles.pressed]}>
              <Text style={[styles.label,{color:'#D2D4D7'}]}>{dialog.cancel}</Text>
            </Pressable>}
          </ScrollView>
        </EntryMotion>
      </View>
    </Modal>}
  </DialogContext.Provider>;
}

const styles=StyleSheet.create({
  shade:{flex:1,backgroundColor:'rgba(0,0,0,0.79)',alignItems:'center',justifyContent:'center',padding:24},
  card:{width:'100%',maxWidth:390,maxHeight:'92%',backgroundColor:'#18191B',borderRadius:25,borderWidth:1,borderColor:'#2A2B2E',overflow:'hidden'},
  content:{alignItems:'center',padding:24},
  badge:{height:56,width:56,borderRadius:28,alignItems:'center',justifyContent:'center',marginBottom:17},
  title:{fontSize:21,fontWeight:'800',color:'#FAFAFA',textAlign:'center'},
  body:{fontSize:16,lineHeight:23,color:'#B9BABF',textAlign:'center',marginTop:10,marginBottom:32},
  action:{alignSelf:'stretch',justifyContent:'center',alignItems:'center',minHeight:48,padding:10,borderRadius:15},
  primary:{backgroundColor:'#397E75'},secondary:{marginTop:6,backgroundColor:'#242628'},
  label:{color:'#FFF',fontWeight:'800',fontSize:16,textAlign:'center'},pressed:{opacity:0.72},
});
