import React,{useEffect,useRef,useState} from 'react';
import { ActivityIndicator, AppState, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { requireOptionalNativeModule, useEvent } from 'expo';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BookOpen, ChevronLeft, ChevronRight, Pause, Play, RotateCcw, X } from 'lucide-react-native';
import { PlusModal } from './plus-modal';
import { PlusThemeExample } from './plus-theme-example';
import { EntryMotion } from './ui';

const STUCK_VIDEO=require('../assets/plus/takildigim-sorular.mp4');
const EXAMPLES={
  stuck:[
    ['Matematik','A · Matematik Problemler','Sayfa 2 · Soru 2','#6534A8','#F4ECFF'],
    ['Türkçe','B · Türkçe Paragraf','Sayfa 2 · Soru 2','#147668','#E9F7F3'],
  ],
};
const VIDEO_STEPS=[
  '1. Takıldım aracını seç.',
  '2. Sorunun üzerine dokun ve işareti bırak.',
  '3. Soruyu listeden yeniden aç.',
  '4. Okla diğer kitaptaki soruya geç.',
];

// Coordinates in the edited 1280 x 964 recording. Playback time keeps
// the indicator in sync through pausing, buffering and replay.
const taps=[
  [0.55,58,105],[2.12,1040,383],[3.58,425,465],[5.68,764,884],
];
function TouchCue({time,width,motion}){
  const tap=taps.find(([at])=>time>=at-0.19&&time<at+0.44);
  if(!tap)return null;
  const [at,x,y]=tap;
  const t=Math.max(0,(time-at)/0.44);
  const size=Math.min(58,width*0.103);
  return <View pointerEvents="none" style={{position:'absolute',left:x*width/1280-size/2,top:y*width/1280-size/2,
    width:size,height:size,alignItems:'center',justifyContent:'center',opacity:motion?1-t*t:1}}>
    <View style={{...StyleSheet.absoluteFillObject,borderWidth:4,borderRadius:size,borderColor:'#FFC239',
      backgroundColor:'#FFAD1940',boxShadow:'0 0 0 2px #52235F',transform:[{scale:motion?0.8+0.36*t:0.8}]}}/>
    <View style={{width:14,height:14,borderRadius:7,borderWidth:2,borderColor:'#FFFFFF',backgroundColor:'#EA560A'}}/>
  </View>;
}

function VideoDemo({autoPlay,shown,width}){
  // Older development builds can still display the interactive example.
  const { VideoView,useVideoPlayer }=require('expo-video');
  const player=useVideoPlayer(STUCK_VIDEO,instance=>{
    instance.muted=true;
    instance.timeUpdateEventInterval=0.05;
  });
  const [firstFrame,setFirstFrame]=useState(false);
  const [finished,setFinished]=useState(false);
  const {isPlaying}=useEvent(player,'playingChange',{isPlaying:player.playing});
  const {status}=useEvent(player,'statusChange',{status:player.status});
  const {currentTime}=useEvent(player,'timeUpdate',{currentTime:0});
  const started=useRef(false);
  const stage=currentTime<1.7?0:currentTime<3.3?1:currentTime<4.6?2:3;
  useEffect(()=>{
    if(!shown||!autoPlay||started.current||status!=='readyToPlay'||AppState.currentState==='background')return;
    started.current=true;
    player.play();
  },[shown,autoPlay,status,player]);
  useEffect(()=>{
    const end=player.addListener('playToEnd',()=>setFinished(true));
    const app=AppState.addEventListener('change',state=>{if(state!=='active')player.pause();});
    return ()=>{end.remove();app.remove();};
  },[player]);

  if(status==='error')return <ExampleDemo/>;
  const ControlIcon=isPlaying?Pause:finished?RotateCcw:Play;
  const controlLabel=isPlaying?'Duraklat':finished?'Tekrar oynat':'Oynat';
  function togglePlayback(){
    started.current=true;
    if(isPlaying){player.pause();return;}
    if(finished){player.currentTime=0;setFinished(false);}
    player.play();
  }

  return <View style={styles.demo}>
    <View style={[styles.videoFrame,{width,aspectRatio:1280/964}]}>
      <VideoView player={player} style={StyleSheet.absoluteFill} nativeControls={false}
        fullscreenOptions={{enable:false}} contentFit="contain" surfaceType="textureView"
        onFirstFrameRender={()=>setFirstFrame(true)}/>
      {firstFrame&&<TouchCue time={currentTime} width={width} motion={autoPlay}/>}
      {(!firstFrame&&(!shown||status!=='readyToPlay'||autoPlay))&&<ActivityIndicator pointerEvents="none" color="#FFE3A0" style={StyleSheet.absoluteFill}/>}
    </View>
    <View style={styles.videoBar}>
      <Pressable accessibilityRole="button" disabled={!shown||status!=='readyToPlay'} style={styles.action} onPress={togglePlayback}>
        <ControlIcon size={16} color="#FFF2D1"/>
        <Text style={styles.actionText}>{controlLabel}</Text>
      </Pressable>
      <Text style={styles.videoCaption}>{VIDEO_STEPS[stage]}</Text>
    </View>
  </View>;
}

function ExampleDemo(){
  const [step,setStep]=useState(0);
  const panels=EXAMPLES.stuck;
  if(!panels)return null;
  const [,title,value,accent='#743EC6',paper='#F4ECFF']=panels[step];
  return <View style={styles.demo}>
    <View style={styles.exampleTabs}>
      {panels.map(([label],i)=><Pressable key={label} accessibilityRole="tab" accessibilityState={{selected:step===i}}
        onPress={()=>setStep(i)} style={[styles.action,step===i&&styles.selectedTab]}>
        <Text style={styles.actionText}>{label}</Text>
      </Pressable>)}
    </View>
    <EntryMotion onChangeOnly motionKey={step} style={[styles.examplePaper,{backgroundColor:paper,borderColor:accent}]}>
      <View style={styles.exampleHeader}>
        <BookOpen size={16} color={accent}/>
        <Text style={[styles.exampleLabel,{color:accent}]}>Takıldığım Sorular</Text>
      </View>
        <Text style={styles.exampleTitle}>{title}</Text>
        <Text style={styles.exampleValue}>{value}</Text>
        <View style={styles.examplePager}>
          <Pressable accessibilityRole="button" accessibilityLabel="Önceki soru" disabled={step===0} onPress={()=>setStep(0)}
            style={[styles.pagerButton,step===0&&styles.disabled]}><ChevronLeft size={20} color={accent}/></Pressable>
          <Text style={[styles.exampleLabel,{color:accent}]}>{step+1} / 2</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Sonraki soru" disabled={step===1} onPress={()=>setStep(1)}
            style={[styles.pagerButton,step===1&&styles.disabled]}><ChevronRight size={20} color={accent}/></Pressable>
        </View>
    </EntryMotion>
  </View>;
}

export function PlusFeaturePreview({item,onClose,motion,accent}){
  const {width,height}=useWindowDimensions();
  const insets=useSafeAreaInsets();
  const wantsVideo=item.id==='stuck'&&!!requireOptionalNativeModule('ExpoVideo');
  const panelWidth=Math.min(620,width-insets.left-insets.right-24);
  const videoWidth=Math.min(panelWidth-32,Math.max(120,(height-insets.top-insets.bottom-185)*1280/964));

  const TopicIcon=item.icon;
  return <PlusModal onClose={onClose}>
    {({close,shown:ready})=><View style={[styles.modal,{paddingTop:insets.top+12,paddingBottom:insets.bottom+12}]}>
      <Pressable style={styles.scrim} onPress={close} accessible={false}/>
      <View accessibilityViewIsModal style={[styles.panel,{width:panelWidth,borderColor:accent}]}>
        <View style={styles.headingRow}>
          <View style={[styles.badge,{backgroundColor:accent}]}><TopicIcon size={21} color="#281938"/></View>
          <View style={styles.headingText}>
            <Text style={styles.eyebrow}>PLUS ÖNİZLEME</Text>
            <Text accessibilityRole="header" style={styles.title}>{item.title}</Text>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="Önizlemeyi kapat" onPress={close} style={styles.close}>
            <X size={23} color="#FFF2D1"/>
          </Pressable>
        </View>
        <ScrollView bounces={false} style={styles.scroll} contentContainerStyle={styles.body}>
          <Text style={styles.description}>{item.text}</Text>
          {wantsVideo?<VideoDemo autoPlay={motion} shown={ready} width={videoWidth}/>:
            item.id==='themes'?<PlusThemeExample onDarkSurface/>:
            <ExampleDemo/>}
        </ScrollView>
      </View>
    </View>}
  </PlusModal>;
}

const styles=StyleSheet.create({
  modal:{flex:1,justifyContent:'center',alignItems:'center'},
  scrim:{...StyleSheet.absoluteFillObject,backgroundColor:'#120C2AD9'},
  panel:{maxHeight:'100%',flexShrink:1,backgroundColor:'#292049',borderRadius:24,borderWidth:2,borderBottomWidth:5,padding:14,gap:10},
  headingRow:{flexDirection:'row',alignItems:'center',gap:10},
  badge:{width:41,height:41,borderRadius:12,alignItems:'center',justifyContent:'center'},
  headingText:{flex:1,minWidth:0},
  eyebrow:{color:'#EBD6A7',fontSize:10,fontWeight:'800',letterSpacing:1.4},
  title:{color:'#FFF7EE',fontSize:21,fontWeight:'900'},
  close:{width:44,height:44,borderRadius:14,backgroundColor:'#4C3A6A',alignItems:'center',justifyContent:'center'},
  scroll:{flexGrow:0,flexShrink:1},
  body:{gap:12},
  description:{color:'#EFE2F6',fontSize:13,lineHeight:18},
  demo:{gap:8,alignItems:'stretch'},
  videoFrame:{alignSelf:'center',overflow:'hidden',borderRadius:12,backgroundColor:'#171321'},
  videoBar:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8,flexWrap:'wrap'},
  videoCaption:{color:'#EAD7F8',fontWeight:'700',fontSize:12},
  action:{minHeight:40,paddingHorizontal:12,borderRadius:10,flexDirection:'row',alignItems:'center',justifyContent:'center',
    gap:6,backgroundColor:'#4A3769',borderWidth:1,borderColor:'#81649D'},
  actionText:{color:'#FFF2D1',fontWeight:'800',fontSize:12},
  exampleTabs:{flexDirection:'row',gap:8,flexWrap:'wrap'},
  selectedTab:{backgroundColor:'#674494',borderColor:'#E4C479'},
  examplePaper:{padding:15,gap:9,borderWidth:1.5,borderBottomWidth:4,borderRadius:14},
  exampleHeader:{flexDirection:'row',alignItems:'center',gap:7},
  exampleLabel:{fontSize:12,fontWeight:'900'},
  exampleTitle:{color:'#2D2041',fontSize:20,fontWeight:'900'},
  exampleValue:{color:'#483858',fontSize:14,fontWeight:'600'},
  examplePager:{flexDirection:'row',alignItems:'center',justifyContent:'center',gap:12},
  pagerButton:{width:44,height:38,alignItems:'center',justifyContent:'center',borderRadius:10,backgroundColor:'#FFFDFB'},
  disabled:{opacity:0.45},
});
