import {InvitePanel} from './invite-panel';
import React,{createContext,useCallback,useContext,useEffect,useId,useMemo,useRef,useState} from 'react';
import { AccessibilityInfo, Alert, Animated, Easing, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, Share, StatusBar, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import Svg,{Circle,Defs,LinearGradient,Path,RadialGradient,Rect,Stop} from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BookOpen, Check, ChevronLeft, ChevronRight, Gift, GraduationCap, Lock, NotebookPen, Pencil, Play, Plus, Share2, Sparkles, Star, Trash2, Users, X } from 'lucide-react-native';
import { Button, EntryMotion, themes, useTheme } from './ui';
import { VisualColorPicker } from './reader-widgets';
import { PlusDuriStage } from './plus-duri-stage';
import { PlusFeaturePreview } from './plus-feature-preview';
import { PLUS_FEATURES } from './plus-features';

const installUrl=process.env.EXPO_PUBLIC_DERSPDF_INSTALL_URL;
const canShareApp=installUrl?.startsWith('https://');
function duration(ms){
  const minutes=Math.ceil(ms/60000),hours=Math.floor(minutes/60);
  return [hours&&`${hours} sa.`,minutes%60&&`${minutes%60} dk.`].filter(Boolean).join(' ');
}

function RewardCountdown({until}){
  const [now,setNow]=useState(Date.now);
  useEffect(()=>{
    const timer=setInterval(()=>setNow(Date.now()),1000);
    return ()=>clearInterval(timer);
  },[]);
  const seconds=Math.ceil((until-now)/1000);
  if(seconds<=0)return null;
  const days=Math.floor(seconds/86400);
  const clock=[Math.floor(seconds/3600)%24,Math.floor(seconds/60)%60,seconds%60]
    .map(n=>String(n).padStart(2,'0')).join(':');
  return <Text numberOfLines={1} adjustsFontSizeToFit accessibilityLabel={`Kalan Plus süresi: ${days} gün ${clock}`}
    style={{width:'100%',color:'#FFD05F',fontSize:44,fontWeight:'900',fontVariant:['tabular-nums'],textAlign:'center',
      textShadowColor:'#522A08',textShadowOffset:{width:0,height:2},textShadowRadius:2}}>
    {days?`${days} gün `:''}{clock}
  </Text>;
}

function PlusStatus({plus}){
  const {storePlus,inviteRemaining,rewardRemaining,invite,rewardUntil}=plus;
  // Ödüller aynı anda işler; erişim son ödül bittiğinde sona erer.
  const until=Math.max(inviteRemaining>0?invite.until:0,rewardRemaining>0?rewardUntil:0,plus.preview?plus.previewUntil:0);
  return <EntryMotion from="top" style={{alignSelf:'center',width:'100%',maxWidth:540,paddingVertical:8,gap:4}}>
    <Text accessibilityLiveRegion="polite" numberOfLines={1} adjustsFontSizeToFit
      style={{color:'#FFF',fontSize:34,fontWeight:'900',textAlign:'center'}}>
      {storePlus?'Plus aboneliğin aktif':until?'Ücretsiz Plus aktif':'Plus önizlemesi aktif'}
    </Text>
    {!storePlus&&until>0&&<RewardCountdown until={until}/>}
  </EntryMotion>;
}

export function PlusHomeShortcut({onPress,active}){
  const {c,s}=useTheme();
  return <Pressable accessibilityRole="button" accessibilityLabel={active?'DersPDF Plus aktif, ayrıntıları gör':["Plus’a ücretsiz katıl",...PLUS_FEATURES.filter(item=>!item.preview).map(item=>item.short)].join(", ")}
    accessibilityHint="Plus özelliklerini ve erişim seçeneklerini açar"
    onPress={onPress} style={({pressed})=>[layout.shortcut,{
      backgroundColor:c.lavender,borderColor:c.line,borderBottomColor:c.btnLip,
    },pressed&&s.pressed]}>
    <View style={[layout.badge,{backgroundColor:active?'#83EEE3':c.apricot}]}>
      {active?<Check size={20} color="#10344B" strokeWidth={3}/>:<Sparkles size={19} color="#291D35" strokeWidth={2.15}/>}
    </View>
    <View style={layout.flex}>
      <Text style={s.field}>{active?'DersPDF Plus aktif':'Plus’a ücretsiz katıl'}</Text>
      {active?<Text style={s.meta}>Plus ayrıntılarını gör</Text>:<View style={{flexDirection:'row',flexWrap:'wrap',gap:6,marginTop:5}}>
        {PLUS_FEATURES.filter(item=>!item.preview).map(item=><View key={item.id} style={{flexDirection:'row',alignItems:'center',gap:4}}>
          <Lock size={11} color={c.plum}/><Text style={[s.meta,{fontSize:12}]}>{item.short}</Text>
        </View>)}
      </View>}
    </View>
    <ChevronRight size={19} color={c.plum}/>
  </Pressable>;
}

const TILE_COLOR={themes:['#FDBA74','#EA580C'],stuck:['#FCA5A5','#DC2626'],scratch:['#86EFAC','#16A34A'],retry:['#6EE7B7','#059669'],exam:['#FDE68A','#D97706'],duri:['#D8B4FE','#7C3AED']};
const PAID_TONE={rim:'#F7CB72',lip:'#81430D',glow:'#F6A531',spark:'#FFEDAA',stops:[['0','#E7A344'],['0.36','#AD601A'],['1','#73360F']]};
const FREE_TONE={rim:'#79EFE5',lip:'#0A4E61',glow:'#34C9CC',spark:'#C3FFF8',stops:[['0','#237F8D'],['0.38','#10546A'],['1','#0C304B']]};
const GOLD_BTN={stops:[['0','#FFF6C2'],['0.5','#FFC83D'],['1','#F59E0B']],lip:'#9A5B07',glow:'#FFC83D',text:'#2B1D00'};
const MUTED_BTN={stops:[['0','#C4B5FD'],['1','#6D5BC7']],lip:'#41347F',glow:'#A78BFA',text:'#1E1B4B'};
const GREEN_BTN={stops:[['0','#D1FAE5'],['1','#10B981']],lip:'#065F46',glow:'#34D399',text:'#052E2B'};
const GOLD_MEDAL=[['0','#FFF7C2'],['0.5','#FFC83D'],['1','#B7791F']];
const MINT_MEDAL=[['0','#D1FAF5'],['0.5','#5EEAD4'],['1','#0F766E']];
const INVITE_TONE={rim:'#73DDDA',glow:'#48BDCB',badge:[['0','#FFF3A3'],['1','#F8AD38']],icon:[['0','#8DEBFF'],['1','#3561CB']]};
const AD_TONE={rim:'#68C8D5',glow:'#3AB4CE',badge:[['0','#FFD9AE'],['1','#F29139']],icon:[['0','#FFB079'],['1','#D63569']],bar:[['0','#FFE6AB'],['1','#F39D48']]};
const CORNERS=[{top:6,left:6},{top:6,right:6},{bottom:6,left:6},{bottom:6,right:6}];
const DOODLES=[
  {Icon:BookOpen,color:'#E4A4FF',style:{top:'12%',left:'6%',transform:[{rotate:'-17deg'}]}},
  {Icon:NotebookPen,color:'#DFC2FF',style:{top:'12%',right:'5%',transform:[{rotate:'14deg'}]}},
  {Icon:Pencil,color:'#E4A4FF',style:{bottom:'24%',left:'5%',transform:[{rotate:'-12deg'}]}},
  {Icon:GraduationCap,color:'#FFD994',style:{bottom:'31%',right:'3%',transform:[{rotate:'16deg'}]}},
];
const CONFETTI=[
  {top:'8%',left:'20%',c:'#FDE68A',r:'20deg'},{top:'14%',left:'76%',c:'#F9A8D4',r:'-30deg'},
  {top:'60%',left:'16%',c:'#7DD3FC',r:'45deg'},{top:'68%',left:'82%',c:'#FDE68A',r:'-10deg'},
  {top:'32%',left:'6%',c:'#F9A8D4',r:'70deg'},{top:'42%',left:'92%',c:'#86EFAC',r:'15deg'},
];
const RAYS=Array.from({length:14},(_,i)=>{
  const a=i*Math.PI/7;
  return `M200 200L${200+480*Math.cos(a)} ${200+480*Math.sin(a)}L${200+480*Math.cos(a+.18)} ${200+480*Math.sin(a+.18)}Z`;
}).join(' ');

// Ekran ölçeğine bağlı stiller ve birim değeri; alt bileşenler bunu bağlamdan alır.
const PlusStyleCtx=createContext(null);
const usePlusStyle=()=>useContext(PlusStyleCtx);

function makeStyles(u,wide,compact){
  const n=v=>Math.round(v*u*10)/10;
  return StyleSheet.create({
    flex:{flex:1,minWidth:0},
    screen:{flex:1,backgroundColor:'#100A4E',overflow:'hidden'},
    layout:{flexGrow:1,width:'100%',maxWidth:n(1320),alignSelf:'center',gap:n(10)},
    toolbar:{width:'100%',maxWidth:n(1320),alignSelf:'center'},
    confetti:{position:'absolute',width:n(8),height:n(4),borderRadius:2,opacity:0.85},
    top:{flexDirection:'row',alignItems:'center',gap:n(10)},
    back:{width:Math.max(44,n(44)),height:Math.max(44,n(44)),borderRadius:n(13),alignItems:'center',justifyContent:'center',borderWidth:1.5,borderBottomWidth:4,borderColor:'#8B9ADD',borderBottomColor:'#282F66',overflow:'hidden'},
    titleWrap:{alignSelf:'center',alignItems:'center',paddingHorizontal:n(18),maxWidth:'100%'},
    titleBox:{alignItems:'center',justifyContent:'center'},
    title:{fontWeight:'900',letterSpacing:0.6,textAlign:'center'},
    titleOutline:{color:'#2A1466',position:'absolute',top:0,left:0,right:0},
    stage:{gap:n(13),marginVertical:wide?'auto':0},
    row:{flexDirection:wide?'row':'column',alignItems:'stretch',justifyContent:'center',gap:n(wide?18:30),marginTop:n(wide?15:0)},
    colSide:{flex:wide?1:undefined,minWidth:0,maxWidth:wide?n(385):n(520),width:wide?undefined:'100%',alignSelf:wide?'stretch':'center'},
    colCenter:{flex:wide?1.08:undefined,minWidth:0,alignSelf:wide?'center':'stretch'},
    center:{alignItems:'center',justifyContent:'center',gap:n(8),paddingVertical:n(wide?10:4)},
    doodle:{position:'absolute',opacity:0.55,shadowColor:'#C4B5FD',shadowOpacity:0.9,shadowRadius:6,shadowOffset:{width:0,height:0}},
    bubble:{backgroundColor:'#FFF9F0',borderRadius:n(16),borderWidth:1,borderBottomWidth:3,borderColor:'#DBC9FF',paddingHorizontal:n(16),paddingVertical:n(8),maxWidth:'96%',zIndex:4},
    bubbleText:{color:'#2B2A7A',fontWeight:'900',fontSize:n(13),letterSpacing:0.3},
    bubbleTail:{position:'absolute',bottom:n(-7),right:'14%',width:n(13),height:n(13),backgroundColor:'#FFF9F0',borderRightWidth:1,borderBottomWidth:1,borderColor:'#DBC9FF',transform:[{rotate:'45deg'}]},
    ribbon:{maxWidth:'91%',borderRadius:n(8),borderWidth:2,borderColor:'#FFE1A0',borderBottomColor:'#B67526',paddingHorizontal:n(14),paddingVertical:n(9)},
    ribbonTail:{position:'absolute',top:n(7),width:n(20),height:n(28),borderRadius:3,backgroundColor:'#254F9C',borderBottomWidth:3,borderColor:'#AD752D'},
    ribbonText:{color:'#FFFFFF',fontWeight:'900',fontSize:n(12),letterSpacing:0.4,textAlign:'center',textShadowColor:'#0B1B4D',textShadowOffset:{width:0,height:1},textShadowRadius:0},
    card:{flexGrow:wide?1:0,minWidth:0,borderRadius:n(18),borderWidth:2.5,borderBottomWidth:5,paddingHorizontal:n(compact?9:13),paddingTop:n(compact?10:36),paddingBottom:n(compact?8:14),gap:n(compact?5:11),backgroundColor:'#190F2D',shadowOpacity:0.65,shadowRadius:n(17),shadowOffset:{width:0,height:n(4)},elevation:7},
    innerRim:{...StyleSheet.absoluteFillObject,top:4,left:4,right:4,bottom:4,borderRadius:n(18),borderWidth:1,borderColor:'rgba(255,255,255,0.28)'},
    sparkle:{position:'absolute',zIndex:4,shadowOpacity:1,shadowRadius:5,shadowOffset:{width:0,height:0}},
    medalAnchor:{position:'absolute',top:n(-35),left:0,right:0,height:n(70),alignItems:'center',zIndex:3},
    medal:{width:n(130),height:n(70)},
    cardHead:{alignItems:'center',gap:1},
    cardTitle:{color:'#FFF9EF',fontWeight:'900',fontSize:n(20),letterSpacing:0.3,textAlign:'center',textShadowColor:'#16213C',textShadowOffset:{width:0,height:2},textShadowRadius:2},
    cardNote:{color:'#D1FAE5',fontWeight:'700',fontSize:n(10.5),lineHeight:n(14),textAlign:'center'},
    innerPanel:{borderRadius:n(14),padding:n(10),gap:n(9),borderWidth:1.5,borderColor:'rgba(255,235,189,0.32)'},
    innerHead:{color:'#FFFFFF',fontWeight:'900',fontSize:n(13),letterSpacing:0.25,textAlign:'center'},
    grid:{gap:n(8)},
    gridRow:{flexDirection:'row',gap:n(8)},
    tile:{flex:1,minWidth:0,minHeight:n(75),borderRadius:n(12),paddingHorizontal:n(4),paddingVertical:n(6),alignItems:'center',justifyContent:'center',gap:n(3),borderWidth:1.5,borderBottomWidth:4,borderColor:'#E8B96C',borderBottomColor:'#6A3518',backgroundColor:'#8A4D23'},
    tileIcon:{width:n(44),height:n(38),alignItems:'center',justifyContent:'center'},
    tileText:{color:'#FFF4DA',fontWeight:'900',fontSize:n(12.5),lineHeight:n(15),textAlign:'center'},
    taskList:{gap:n(compact?14:20),paddingTop:n(10)},
    task:{minHeight:n(compact?74:108),borderRadius:n(13),borderWidth:2,borderBottomWidth:4,paddingHorizontal:n(10),paddingTop:n(16),paddingBottom:n(9),gap:n(7),justifyContent:'center',backgroundColor:'#0C3549',shadowOpacity:0.36,shadowRadius:n(8),shadowOffset:{width:0,height:n(2)},elevation:3},
    taskBadgeWrap:{position:'absolute',top:n(-11),left:0,right:0,alignItems:'center',zIndex:3},
    taskBadge:{paddingHorizontal:n(10),height:n(21),maxWidth:'90%',borderRadius:n(11),justifyContent:'center',overflow:'hidden',borderWidth:1.5,borderColor:'#FFFFFF'},
    taskBadgeText:{color:'#2B1400',fontWeight:'900',fontSize:n(10),letterSpacing:0.3},
    taskRow:{flexDirection:'row',alignItems:'center',gap:n(10),paddingRight:n(14)},
    taskIcon:{width:n(44),height:n(44),borderRadius:n(14),alignItems:'center',justifyContent:'center',overflow:'hidden',borderWidth:1.5,borderColor:'rgba(255,255,255,0.6)'},
    taskTitle:{color:'#FFFFFF',fontWeight:'900',fontSize:n(14),lineHeight:n(17)},
    taskMeta:{color:'#BDECF1',fontWeight:'800',fontSize:n(12),marginTop:2},
    track:{height:n(10),borderRadius:n(6),backgroundColor:'#041A2A',borderWidth:1,borderColor:'#4C8B9E',overflow:'hidden'},
    fillWrap:{height:'100%',borderRadius:n(6),overflow:'hidden'},
    cardFoot:{gap:n(6),alignItems:'stretch',marginTop:'auto'},
    btn:{minHeight:44,borderRadius:n(12),borderWidth:1.5,borderColor:'rgba(255,255,255,0.72)',borderBottomWidth:4,paddingVertical:n(8),paddingHorizontal:n(8),alignItems:'center',justifyContent:'center',overflow:'hidden'},
    btnShine:{position:'absolute',top:0,left:0,right:0,height:'45%',backgroundColor:'rgba(255,255,255,0.28)'},
    btnLabel:{fontWeight:'900',fontSize:n(18),letterSpacing:0.25,textAlign:'center'},
    btnSub:{fontWeight:'700',fontSize:Math.max(13,n(13)),marginTop:2,textAlign:'center'},
    pressed:{transform:[{translateY:2}]},
    link:{color:'#FFFFFF',fontWeight:'800',fontSize:14,textAlign:'center',textDecorationLine:'underline'},
    purchaseNote:{color:'#FFF3D9',fontSize:14,lineHeight:20,textAlign:'center'},
    dim:{opacity:0.7},
    message:{color:'#FFFFFF',fontWeight:'700',fontSize:n(11),textAlign:'center',paddingHorizontal:n(8)},
    devBtn:{alignSelf:'center',paddingVertical:n(6),paddingHorizontal:n(12),marginTop:n(4),borderRadius:999,borderWidth:1,borderColor:'rgba(255,255,255,0.3)',backgroundColor:'#392567'},
    ghostText:{color:'#FFFFFF',fontWeight:'800',fontSize:n(12)},
  });
}

// Gradyanlı yüzey: düz renk yerine SVG ile çizilir.
function Fill({stops,radius=0}){
  const id='g'+useId().replace(/[^a-zA-Z0-9]/g,'');
  const baseColor=stops[stops.length-1][1];
  return <View pointerEvents="none" style={[StyleSheet.absoluteFill,{
    borderRadius:radius,overflow:'hidden',backgroundColor:baseColor
  }]}>
    <Svg style={StyleSheet.absoluteFill} width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none">
      <Defs><LinearGradient id={id} x1="0%" y1="0%" x2="60%" y2="100%">
        {stops.map(([offset,color])=><Stop key={offset} offset={Number(offset)} stopColor={color}/>)}
      </LinearGradient></Defs>
      <Rect width={100} height={100} fill={`url(#${id})`}/>
    </Svg>
  </View>;
}

function Sparkle({size=14,color='#FFE58A',style}){
  const {ps,u}=usePlusStyle();
  return <View pointerEvents="none" style={[ps.sparkle,{shadowColor:color},style]}><Star size={Math.round(size*u)} color={color} fill={color}/></View>;
}

function StageDecorations({active}){
  const {ps,u}=usePlusStyle();
  const cycle=useRef(new Animated.Value(0)).current;
  useEffect(()=>{
    if(!active)return;
    const drift=Animated.loop(Animated.timing(cycle,{toValue:1,duration:7600,easing:Easing.linear,
      useNativeDriver:true,isInteraction:false}));
    drift.start();
    return ()=>{drift.stop();cycle.setValue(0);};
  },[active,cycle]);

  const stars=[
    {left:'11%',top:'33%',size:22,color:'#FFE58A'},
    {right:'9%',bottom:'20%',size:18,color:'#FFDA85'},
    {left:'20%',bottom:'13%',size:10,color:'#E9C3FF'},
  ];
  const curve=[0,0.25,0.5,0.75,1];
  return <View pointerEvents="none" accessible={false} style={StyleSheet.absoluteFill}>
    {DOODLES.map(({Icon,color,style},i)=>{
      const rise=(i%2?1:-1)*6*u;
      const translateY=cycle.interpolate({inputRange:curve,outputRange:[0,rise,0,-rise,0]});
      return <Animated.View key={i} style={[ps.doodle,style,{transform:[...(style.transform||[]),{translateY}]}]}>
        <Icon size={34*u} color={color} strokeWidth={1.45}/>
      </Animated.View>;
    })}
    {stars.map(({size,color,...position},i)=>{
      const strength=i===1?[0.9,0.55,0.75,1,0.9]:[0.65,0.92,1,0.78,0.65];
      const opacity=cycle.interpolate({inputRange:curve,outputRange:strength});
      const translateY=cycle.interpolate({inputRange:curve,outputRange:[0,-3*u,0,3*u,0]});
      return <Animated.View key={i} style={[ps.sparkle,position,{opacity,transform:[{translateY}]}]}>
        <Star size={size*u} color={color} fill={color}/>
      </Animated.View>;
    })}
  </View>;
}

function GlowCard({tone,children}){
  const {ps,u}=usePlusStyle();
  return <View style={[ps.card,{borderColor:tone.rim,borderBottomColor:tone.lip,shadowColor:tone.glow}]}>
    <Fill stops={tone.stops} radius={15*u}/>
    <View pointerEvents="none" style={[ps.innerRim,{borderRadius:13*u}]}/>
    {CORNERS.map((pos,i)=><Sparkle key={i} style={pos} size={15} color={tone.spark}/>)}
    {children}
  </View>;
}

function Medal({stops,icon:Icon,iconColor,glow,visited}){
  const {ps,u}=usePlusStyle();
  const id=useId().replace(/[^a-zA-Z0-9]/g,'');
  const pulse=useRef(new Animated.Value(0)).current;
  useEffect(()=>{
    if(!visited)return;
    const animation=Animated.timing(pulse,{toValue:1,duration:550,useNativeDriver:true,isInteraction:false});
    animation.start();
    return ()=>{animation.stop();pulse.setValue(0);};
  },[pulse,visited]);
  const light=pulse.interpolate({inputRange:[0,0.25,1],outputRange:[0,0.88,0]});
  return <View pointerEvents="none" accessible={false} style={ps.medalAnchor}>
    <View style={ps.medal}>
      <Svg width="100%" height="100%" viewBox="0 0 130 70">
        <Defs><LinearGradient id={id} x1="0%" y1="0%" x2="20%" y2="100%">
          {stops.map(([offset,color])=><Stop key={offset} offset={Number(offset)} stopColor={color}/>)}
        </LinearGradient></Defs>
        <Path d="M44 30L11 16Q10 32 27 39L15 37Q18 51 46 58H84Q112 51 115 37L103 39Q120 32 119 16L86 30Z"
          fill={`url(#${id})`} stroke="#433057" strokeWidth={2.5} strokeLinejoin="round"/>
        <Path d="M65 2L94 18V46Q93 54 65 68Q37 54 36 46V18Z"
          fill={`url(#${id})`} stroke="#3B2A4E" strokeWidth={4} strokeLinejoin="round"/>
        <Path d="M65 10L87 23V45Q84 53 65 61Q46 53 43 45V23Z"
          fill="#201334" fillOpacity={0.32} stroke={glow} strokeWidth={2} strokeLinejoin="round"/>
        <Path d="M20 23L34 29M97 29L111 23M45 23L65 11L83 22" stroke="#FFFFFF" strokeOpacity={0.65} strokeWidth={2} strokeLinecap="round"/>
      </Svg>
      <View style={[StyleSheet.absoluteFill,{alignItems:'center',justifyContent:'center'}]}>
        <Icon size={28*u} color="#3A253F" fill={iconColor} strokeWidth={1.5}/>
      </View>
      <Animated.View style={{position:'absolute',top:u,right:19*u,opacity:light}}>
        <Sparkles size={23*u} color={glow} fill={glow}/>
      </Animated.View>
    </View>
  </View>;
}

function FeatureTile({item,opening,onPress}){
  const {ps,u}=usePlusStyle();
  const Icon=item.icon;
  const Tile=item.preview?Pressable:View;
  const [hi,lo]=TILE_COLOR[item.id];
  const flare=useRef(new Animated.Value(0)).current;
  useEffect(()=>{
    if(!opening)return;
    const flash=Animated.timing(flare,{toValue:1,duration:250,useNativeDriver:true,isInteraction:false});
    flash.start();
    return ()=>{flash.stop();flare.setValue(0);};
  },[flare,opening]);
  return <Animated.View style={[ps.flex,{zIndex:opening?2:0,transform:[{scale:flare.interpolate({
    inputRange:[0,0.65,1],outputRange:[1,1.06,1.025],
  })}]}]}>
    <Tile {...(item.preview?{accessibilityRole:'button',accessibilityLabel:item.title+' önizlemesi',
      onPress:()=>onPress(item),style:({pressed})=>[ps.tile,pressed&&ps.pressed]}:{style:ps.tile})}>
    <Fill stops={[['0','#B7773A'],['0.5','#96501F'],['1','#693819']]} radius={9*u}/>
    <View pointerEvents="none" style={[StyleSheet.absoluteFillObject,{margin:2,borderRadius:7*u,borderWidth:1,borderColor:'#F9CE842F'}]}/>
    <View style={ps.tileIcon}>
      <View style={{position:'absolute',width:37*u,height:23*u,borderRadius:50,backgroundColor:lo,opacity:0.3}}/>
      <View style={{position:'absolute',top:3*u,transform:[{rotate:'-8deg'},{translateY:2*u}]}}>
        <Icon size={34*u} color="#51283E" fill="#51283E" strokeWidth={2.8}/>
      </View>
      <View style={{transform:[{rotate:'-8deg'}]}}>
        <Icon size={32*u} color="#FFF5DB" fill={lo} strokeWidth={1.8}/>
      </View>
      <Sparkle size={9} color={hi} style={{top:0,right:0}}/>
    </View>
    <Text style={ps.tileText} numberOfLines={2} adjustsFontSizeToFit>{item.short}</Text>
    {item.preview&&<View pointerEvents="none" style={{position:'absolute',top:5*u,right:6*u,backgroundColor:"#522713",borderRadius:12,padding:4}}>
      <Play size={11*u} color="#FFE8B8" fill="#FFE8B8" strokeWidth={1}/>
    </View>}
    {opening&&<Animated.View pointerEvents="none" style={[StyleSheet.absoluteFillObject,{
      borderRadius:10*u,borderWidth:2.5,borderColor:'#FFF2B3',
      opacity:flare.interpolate({inputRange:[0,0.6,1],outputRange:[0,1,0.55]}),
    }]}/>}
    </Tile>
  </Animated.View>;
}

function Button3D({tone,label,sub,onPress,disabled,dimWhenDisabled=true,accessibilityLabel}){
  const {ps}=usePlusStyle();
  return <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel||label} disabled={disabled} onPress={onPress}
    style={({pressed})=>[ps.btn,{borderBottomColor:tone.lip,shadowColor:tone.glow},pressed&&!disabled&&ps.pressed,disabled&&dimWhenDisabled&&ps.dim]}>
    <Fill stops={tone.stops} radius={14}/>
    <View pointerEvents="none" style={ps.btnShine}/>
    <Text style={[ps.btnLabel,{color:tone.text}]}>{label}</Text>
    {!!sub&&<Text style={[ps.btnSub,{color:tone.text}]}>{sub}</Text>}
  </Pressable>;
}


function RewardCard({tone,badge,Icon,title,meta,progress=0,progressLabel,disabled,onPress}){
  const {ps,u}=usePlusStyle();
  return <Pressable accessibilityRole="button" accessibilityState={{disabled}} accessibilityLabel={`${title}, ${badge}, ${meta}${progressLabel?`, ${progressLabel}`:''}`} disabled={disabled} onPress={onPress}
    style={({pressed})=>[ps.task,{borderColor:tone.rim,shadowColor:tone.glow},pressed&&!disabled&&ps.pressed]}>
    <Fill stops={[['0','#25647C'],['0.55','#154B66'],['1','#12364F']]} radius={10*u}/>
    <View pointerEvents="none" style={ps.taskBadgeWrap}><View style={ps.taskBadge}>
      <Fill stops={tone.badge} radius={10}/>
      <Text style={ps.taskBadgeText}>{badge}</Text>
    </View></View>
    <Sparkle size={13} style={{top:8*u,right:8*u}}/>
    <View style={ps.taskRow}>
      <View style={ps.taskIcon}>
        <Fill stops={tone.icon} radius={13}/>
        <Icon size={26*u} color="#FFFFFF" strokeWidth={2}/>
      </View>
      <View style={ps.flex}>
        <Text style={ps.taskTitle}>{title}</Text>
        <Text style={ps.taskMeta}>{meta}</Text>
      </View>
    </View>
    <View style={ps.track}>
      {progress>0&&<View style={[ps.fillWrap,{width:`${progress}%`}]}><Fill stops={tone.bar} radius={6}/></View>}
    </View>
  </Pressable>;
}

// Dış hat kopyaları mutlak konumda üst üste durur; ana metin en üstte çizilir.
function OutlinedTitle({children,size,color}){
  const {ps}=usePlusStyle();
  const off=Math.max(2,Math.round(size/13));
  const dirs=[[-off,0],[off,0],[0,-off],[0,off],[-off,-off],[off,-off],[-off,off],[off,off]];
  const common={fontSize:size,lineHeight:Math.round(size*1.15)};
  return <View style={ps.titleBox}>
    {dirs.map(([x,y],i)=><Text key={i} accessible={false} accessibilityElementsHidden importantForAccessibility="no" pointerEvents="none" numberOfLines={1} adjustsFontSizeToFit
      style={[ps.title,common,ps.titleOutline,{transform:[{translateX:x},{translateY:y}]}]}>{children}</Text>)}
    <Text numberOfLines={1} adjustsFontSizeToFit style={[ps.title,common,{color}]}>{children}</Text>
  </View>;
}

export function PlusScreen({plus,onBack,onEditTheme,onLegal}){
  const insets=useSafeAreaInsets();
  const {width,height}=useWindowDimensions();
  const usableWidth=width-insets.left-insets.right;
  const usableHeight=height-insets.top-insets.bottom;
  const landscape=width>height;
  const compact=!landscape||usableHeight<590||usableWidth<800;
  const wide=!compact;
  const u=compact?Math.max(.74,Math.min(1.05,usableWidth/(landscape?760:380),usableHeight/(landscape?400:650))):
    Math.min(1.18,usableWidth/1080,usableHeight/700);
  const ps=useMemo(()=>makeStyles(u,wide,compact),[u,wide,compact]);
  const ctx=useMemo(()=>({ps,u}),[ps,u]);
  const {busy,message,plans,loadingPlans,storePlus,rewardWait,rewardProgress,preview}=plus;
  const [duriVisit,setDuriVisit]=useState(null);
  const [openingFeature,setOpeningFeature]=useState(null);
  const [feature,setFeature]=useState(null);
  const [motion,setMotion]=useState(false);
  const featureTimer=useRef(null);
  useEffect(()=>{
    let live=true;
    AccessibilityInfo.isReduceMotionEnabled().then(reduced=>{if(live)setMotion(!reduced);}).catch(()=>{});
    const subscription=AccessibilityInfo.addEventListener('reduceMotionChanged',reduced=>setMotion(!reduced));
    return ()=>{live=false;subscription.remove();clearTimeout(featureTimer.current);};
  },[]);

  function openFeature(item){
    if(!item.preview||featureTimer.current!==null||feature)return;
    if(!motion){setFeature(item);return;}
    setOpeningFeature(item.id);
    featureTimer.current=setTimeout(()=>{
      featureTimer.current=null;
      setOpeningFeature(null);
      setFeature(item);
    },245);
  }

  const [inviteOpen,setInviteOpen]=useState(false);
  const hasRewards=!storePlus;
  const [section,setSection]=useState('paid');
  const sectionTabs=hasRewards&&<View accessibilityRole="tablist" style={{flexDirection:'row',gap:6}}>
    {[['paid','Abonelik',PAID_TONE],['free','Ücretsiz Plus',FREE_TONE]].map(([id,label,tone])=>{
      const selected=section===id;
      return <Pressable key={id} accessibilityRole="tab" accessibilityState={{selected}} onPress={()=>setSection(id)}
        style={{flex:1,minHeight:44,alignItems:'center',justifyContent:'center',borderRadius:12,borderWidth:1,
          borderColor:selected?tone.rim:'#70638E',backgroundColor:selected?tone.stops[1][1]:'#302344'}}>
        <Text style={ps.ghostText}>{label}</Text>
      </Pressable>;
    })}
  </View>;
  const columns=compact?3:2;
  const tileRows=Array.from({length:Math.ceil(PLUS_FEATURES.length/columns)},(_,i)=>PLUS_FEATURES.slice(i*columns,i*columns+columns));
  async function shareApp(){
    try{
      await Share.share({message:`DersPDF’de birlikte çalışalım.\n${installUrl}`});
    }catch(error){Alert.alert('Bağlantı paylaşılamadı',error.message);}
  }
  const videoStatus=busy==='video'?'Video bekleniyor…':!plus.adsAvailable?'Bu sürümde video kullanılamıyor':
    rewardWait?`${duration(rewardWait)} sonra tekrar izle`:!plus.rewardReady?'Hazırlanıyor…':`${rewardProgress}/2 video tamamlandı`;
  const titleSize=Math.round((wide?51:35)*u);
  const sidePadding={
    paddingLeft:insets.left+Math.round(18*u),
    paddingRight:insets.right+Math.round(18*u),
  };

  const paidCard=<GlowCard tone={PAID_TONE}>
    {!compact&&<><Medal stops={GOLD_MEDAL} icon={Star} iconColor="#FFE185" glow="#FFE3A1" visited={duriVisit==='paid'}/>
    <View style={ps.cardHead}>
      <Text style={ps.cardTitle} numberOfLines={1} adjustsFontSizeToFit>Abonelik</Text>
    </View></>}
    <View style={ps.innerPanel}>
      <Fill stops={[['0','#864917'],['1','#492513']]} radius={12*u}/>
      <Text style={[ps.innerHead,{color:'#FFE5A9'}]}>Plus özellikleri</Text>
      <View style={ps.grid}>
        {tileRows.map((row,r)=><View key={r} style={ps.gridRow}>{row.map(item=>
          <FeatureTile key={item.id} item={item} opening={openingFeature===item.id} onPress={openFeature}/>)}</View>)}
      </View>
    </View>
    <View style={ps.cardFoot}>
      {storePlus?<Button3D tone={GREEN_BTN} label="Aboneliğin aktif" disabled dimWhenDisabled={false}/>
        :plans.length>0?<>
          <Text style={ps.purchaseNote}>Plus isteğe bağlıdır. Seçtiğin plan mağazanın ödeme onayını açar. Yenilemeyi mağazanın Abonelikler bölümünden iptal edebilirsin.</Text>
          {plans.map(plan=><Button3D key={plan.type} tone={GOLD_BTN} label={plan.name+' · '+plan.price}
            sub={plan.renewal} accessibilityLabel={[plan.name,plan.price,plan.renewal,'Mağazada ödeme onayına devam et'].join(', ')}
            disabled={!!busy} onPress={()=>plus.purchase(plan)}/>)}
        </>:<Text accessibilityLiveRegion="polite" style={ps.purchaseNote}>
          {loadingPlans?'Abonelik planları yükleniyor…':plus.salesAvailable?'Abonelik planları şu anda yüklenemedi.':'Yeni abonelik şu anda kullanılamıyor.'}
        </Text>}
      {plus.active&&!!onEditTheme&&!(compact&&landscape)&&<Button3D tone={storePlus?GOLD_BTN:MUTED_BTN} label="Temalarım" onPress={onEditTheme}/>}
      {plus.purchaseAvailable&&<View style={{flexDirection:'row',flexWrap:'wrap',justifyContent:'center',columnGap:16}}>
        <Pressable accessibilityRole="button" disabled={!!busy} style={{minHeight:44,justifyContent:'center'}} onPress={plus.manage}>
          <Text style={ps.link}>Aboneliği yönet veya iptal et</Text>
        </Pressable>
        <Pressable accessibilityRole="button" disabled={!!busy} style={{minHeight:44,justifyContent:'center'}} onPress={plus.restore}>
          <Text style={ps.link}>{busy==='restore'?'Kontrol ediliyor…':'Satın alımları geri yükle'}</Text>
        </Pressable>
      </View>}
      <View style={{flexDirection:'row',flexWrap:'wrap',justifyContent:'center',columnGap:16}}>
        {[['terms','Kullanım şartları'],['privacy','Gizlilik ve KVKK']].map(([id,label])=><Pressable key={id}
          accessibilityRole="button" style={{minHeight:44,justifyContent:'center'}} onPress={()=>onLegal(id)}>
          <Text style={ps.link}>{label}</Text>
        </Pressable>)}
      </View>
    </View>
  </GlowCard>;

  const freeCard=hasRewards&&<GlowCard tone={FREE_TONE}>
    {!compact&&<><Medal stops={MINT_MEDAL} icon={Gift} iconColor="#C5FFF5" glow="#A8FFF6" visited={duriVisit==='rewards'}/>
    <View style={ps.cardHead}>
      <Text style={ps.cardTitle} numberOfLines={1} adjustsFontSizeToFit>Ücretsiz Plus</Text>
    </View></>}
    <View style={ps.innerPanel}>
      <Fill stops={[['0','#164C63'],['1','#092C44']]} radius={12*u}/>
      <Text style={[ps.innerHead,{color:'#BDEFF1'}]}>Davet ve video ödülleri</Text>
      <View style={ps.taskList}>
        <RewardCard tone={INVITE_TONE} badge="3 davet · +14 gün" Icon={Users} title="Arkadaşını davet et"
          meta={plus.inviteRemaining>0?`Yeni ödül için ${3-plus.invite.count} davet kaldı`:(3-plus.invite.count)+' davet kaldı'} onPress={()=>setInviteOpen(true)}/>
        <RewardCard tone={AD_TONE} badge="2 video · +24 saat" Icon={Play} title="Ödüllü video izle" meta={videoStatus}
          progress={rewardProgress*50} progressLabel={`${rewardProgress}/2 video tamamlandı`}
          disabled={!!busy||!plus.adsAvailable||!plus.rewardReady||rewardWait>0} onPress={()=>Alert.alert('Ödüllü video','Google AdMob kişiselleştirilmemiş reklam için IP, cihaz tanımlayıcıları, etkileşim ve tanılama verilerini yurt dışında işleyebilir. Video izlemeden de uygulamayı kullanabilirsin.',[
            {text:'Vazgeç',style:'cancel'},{text:'Gizlilik',onPress:()=>onLegal('privacy')},{text:'Videoyu aç',onPress:plus.watchAd}
          ])}/>
      </View>
    </View>
    <View style={ps.cardFoot}>
      <Text style={ps.cardNote}>Videolarla en fazla 48 saat biriktir.</Text>
    </View>
  </GlowCard>;

  const center=<View style={ps.center}>
     <StageDecorations active={motion&&!feature&&!inviteOpen}/>
    {(!compact||usableHeight>540)&&<View style={ps.bubble}>
      <Text style={ps.bubbleText} numberOfLines={1} adjustsFontSizeToFit>Merhaba, ben Duri.</Text>
      <View style={ps.bubbleTail}/>
    </View>}
    <PlusDuriStage size={Math.round(compact?Math.min(landscape?170:150,usableHeight*(landscape?.35:.15)):300*u)} wide={wide} hasRewards={hasRewards}
       paused={!!feature||!!openingFeature||inviteOpen} pointing={!!openingFeature} onVisit={setDuriVisit}/>
    {(!compact||landscape)&&<View style={ps.ribbon}>
      <View pointerEvents="none" style={[ps.ribbonTail,{left:-11}]}/>
      <View pointerEvents="none" style={[ps.ribbonTail,{right:-11}]}/>
      <Fill stops={[['0','#7DD3FC'],['0.5','#2563EB'],['1','#1E3A8A']]} radius={11}/>
      <Text style={ps.ribbonText} numberOfLines={1} adjustsFontSizeToFit>▶ işaretli kartları deneyebilirsin.</Text>
    </View>}
  </View>;

  return <PlusStyleCtx.Provider value={ctx}>
    <View style={ps.screen}>
      <StatusBar barStyle="light-content"/>
      <Fill stops={[['0','#231B50'],['0.54','#2C1750'],['1','#131234']]}/>
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <Svg width="100%" height="100%" viewBox="0 0 400 400" preserveAspectRatio="xMidYMid slice">
          <Defs>
            <RadialGradient id="plusBurst">
              <Stop offset={0} stopColor="#E0927D" stopOpacity={0.73}/>
              <Stop offset={0.38} stopColor="#A45AB7" stopOpacity={0.52}/>
              <Stop offset={1} stopColor="#512A91" stopOpacity={0}/>
            </RadialGradient>
            <RadialGradient id="plusRays" gradientUnits="userSpaceOnUse" cx={200} cy={200} r={200}>
              <Stop offset={0} stopColor="#FFE9A8" stopOpacity={0.28}/>
              <Stop offset={0.65} stopColor="#F2C1F9" stopOpacity={0.1}/>
              <Stop offset={1} stopColor="#D79EFE" stopOpacity={0}/>
            </RadialGradient>
          </Defs>
          <Circle cx={200} cy={200} r={200} fill="url(#plusBurst)"/>
          <Path d={RAYS} fill="url(#plusRays)"/>
          <Path d="M272 145l11 6l10 15l13-3l8 9l-4 13M293 166l-4 12l-10 2M306 163l5-11"
            fill="none" stroke="#C6BCF3" strokeOpacity={0.45}/>
        </Svg>
      </View>
      {CONFETTI.map((piece,i)=><View key={i} pointerEvents="none"
        style={[ps.confetti,{top:piece.top,left:piece.left,backgroundColor:piece.c,transform:[{rotate:piece.r}]}]}/>)}

      <View style={[ps.toolbar,sidePadding,{paddingTop:insets.top+8,paddingBottom:10}]}>
        <View style={ps.top}>
          <Pressable accessibilityRole="button" accessibilityLabel="Geri" onPress={onBack} style={ps.back}>
            <Fill stops={[['0','#6174BA'],['1','#303468']]} radius={10*u}/>
            <ChevronLeft size={Math.round(26*u)} color="#FFFFFF" strokeWidth={3.3}/>
          </Pressable>
           {compact&&<View accessibilityRole="header" style={{flex:1,alignItems:'center'}}><OutlinedTitle size={Math.round(27*u)} color="#FFD05F">DersPDF Plus</OutlinedTitle></View>}
           {canShareApp&&<Pressable accessibilityRole="button" accessibilityLabel="Arkadaşına öner" style={{minWidth:44,minHeight:44,alignItems:'center',justifyContent:'center'}} onPress={shareApp}><Share2 size={19} color="#FFFFFF"/></Pressable>}
          {compact&&!canShareApp&&<View style={{width:44}}/>}
        </View>
      </View>

      <ScrollView keyboardShouldPersistTaps="handled" style={{flex:1}} contentContainerStyle={{flexGrow:1}}
        bounces={false} alwaysBounceVertical={false} overScrollMode="never" contentInsetAdjustmentBehavior="never">
      {plus.previewAvailable&&<Pressable accessibilityRole="button" accessibilityState={{selected:preview}} onPress={plus.togglePreview}
        style={({pressed})=>[ps.devBtn,{minHeight:44,justifyContent:'center',marginBottom:8,backgroundColor:preview?'#392567':'#FFD05F',opacity:pressed?0.75:1}]}>
        <Text style={[ps.ghostText,{fontSize:15,color:preview?'#FFF':'#291D35'}]}>{preview?'Plus testini kapat':'14 günlük Plus’ı dene'}</Text>
      </Pressable>}
      {plus.active&&<View style={[sidePadding,{paddingBottom:8}]}><PlusStatus plus={plus}/></View>}
      {compact?<View style={[sidePadding,{flexGrow:1,paddingBottom:insets.bottom+4,flexDirection:landscape?'row':'column',alignItems:'center',justifyContent:'center',gap:6}]}>
        <View style={landscape?{flex:.7,gap:8}:{width:'100%'}}>{center}{landscape&&sectionTabs}
          {landscape&&plus.active&&!!onEditTheme&&<Button3D tone={MUTED_BTN} label="Temalarım" onPress={onEditTheme}/>}
        </View>
        <View style={[{gap:6,maxWidth:540},landscape?{flex:1}:{width:'100%'}]}>
          {!landscape&&sectionTabs}
          <EntryMotion onChangeOnly motionKey={section==='free'&&freeCard?'free':'paid'}>
            {section==='free'&&freeCard?freeCard:paidCard}
          </EntryMotion>
          {!!message&&<EntryMotion from="top" motionKey={message}><Text style={ps.message} accessibilityLiveRegion="polite">{message}</Text></EntryMotion>}
        </View>
      </View>:<View style={[ps.layout,sidePadding,{flexGrow:1,paddingTop:4,paddingBottom:insets.bottom+14}]}>
        <View style={ps.stage}>
          <View style={ps.titleWrap} accessibilityRole="header" accessible accessibilityLabel="DersPDF Plus">
            {wide&&<Sparkle size={34} style={{left:-21*u,top:'35%'}}/>}
            {wide&&<Sparkle size={34} style={{right:-21*u,top:'35%'}}/>}
            <OutlinedTitle size={titleSize} color="#FFD05F">DersPDF Plus</OutlinedTitle>
          </View>
          <View style={ps.row}>
            {!wide&&<View style={ps.colCenter}>{center}</View>}
            <View style={ps.colSide}>{paidCard}</View>
            {wide&&<View style={ps.colCenter}>{center}</View>}
            {freeCard&&<View style={ps.colSide}>{freeCard}</View>}
          </View>
          {!!message&&<EntryMotion from="top" motionKey={message}><Text style={ps.message} accessibilityLiveRegion="polite">{message}</Text></EntryMotion>}
        </View>
      </View>}
      </ScrollView>

      {inviteOpen&&<Modal transparent visible animationType={motion?'fade':'none'} onRequestClose={()=>setInviteOpen(false)}>
        <KeyboardAvoidingView behavior={Platform.OS==='ios'?'padding':'height'} style={{flex:1,justifyContent:'center',
          alignItems:'center',paddingHorizontal:16,paddingTop:insets.top+12,paddingBottom:insets.bottom+12}}>
          <Pressable accessible={false} onPress={()=>setInviteOpen(false)}
            style={[StyleSheet.absoluteFill,{backgroundColor:'rgba(14,9,31,0.66)'}]}/>
          <EntryMotion from="bottom" style={{width:'100%',maxWidth:wide?620:460,maxHeight:'100%',flexShrink:1,
            backgroundColor:'#10344B',borderColor:'#70DCD6',borderWidth:1,borderRadius:20,padding:wide?24:16}}>
            <View accessibilityViewIsModal style={{flexShrink:1,gap:10}}>
              <View style={{flexDirection:'row',alignItems:'center',gap:8}}>
                <Text accessibilityRole="header" style={{flex:1,color:'#D4FBF1',fontSize:20,fontWeight:'800'}}>Arkadaşını davet et</Text>
                <Pressable accessibilityRole="button" accessibilityLabel="Kapat" onPress={()=>setInviteOpen(false)}
                  style={{width:44,height:44,borderRadius:12,backgroundColor:'#1D5067',alignItems:'center',justifyContent:'center'}}>
                  <X size={22} color="#D4FBF1"/>
                </Pressable>
              </View>
              <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" style={{flexShrink:1,flexGrow:0}}
                bounces={false} alwaysBounceVertical={false} overScrollMode="never">
                {plus.inviteRemaining>0&&<PlusStatus plus={plus}/>}
                <InvitePanel plus={plus}/>
              </ScrollView>
            </View>
          </EntryMotion>
        </KeyboardAvoidingView>
      </Modal>}

      {feature&&<PlusFeaturePreview key={feature.id} item={feature} motion={motion} accent={TILE_COLOR[feature.id][0]}
        onClose={()=>setFeature(null)}/>}
    </View>
  </PlusStyleCtx.Provider>;
}

export function PlusThemeEditor({mode,profiles,activeId,onSelect,onDelete,onPreview,onSave}){
  const {c,s}=useTheme();
  const [editing,setEditing]=useState(false);
  const [name,setName]=useState('');
  const [field,setField]=useState('accent');
  const [customs,setCustoms]=useState([]);
  const [picking,setPicking]=useState(false);
  const [pickKey,setPickKey]=useState(0);
  const draft=useRef({});
  const base=themes[mode];
  const active=profiles.find(profile=>profile.id===activeId);
  const trimmed=name.trim();
  const duplicate=profiles.some(profile=>profile.name.toLocaleLowerCase('tr')===trimmed.toLocaleLowerCase('tr'));

  useEffect(()=>()=>onPreview(null),[onPreview]);

  function begin(){
    draft.current={...active?.colors};
    setName('');
    setField('accent');
    setCustoms([]);
    setPicking(false);
    setEditing(true);
  }

  const updateColor=useCallback(color=>{
    if(draft.current[field]===color)return;
    draft.current={...draft.current,[field]:color};
    onPreview(draft.current);
  },[field,onPreview]);

  function stopPreview(){
    onPreview(null);
    setPicking(false);
    setEditing(false);
  }

  function pickSaved(color){
    setPicking(false);
    setPickKey(key=>key+1);
    updateColor(color);
  }
  function addColor(hex){
    setCustoms(list=>list.includes(hex)?list:[...list,hex]);
    setPicking(false);
    setPickKey(key=>key+1);
    updateColor(hex);
  }

  if(editing)return <EntryMotion motionKey="edit" style={{gap:10}}>
    <TextInput value={name} onChangeText={setName} maxLength={28} style={s.input}
      accessibilityLabel="Yeni temanın adı" placeholder="Tema adı" placeholderTextColor={c.muted}/>
    {duplicate&&<Text style={s.meta}>Bu ada sahip bir teman var.</Text>}
    <View style={s.row}>
      <Button title="Vurgu" selected={field==='accent'} onPress={()=>setField('accent')}/>
      <Button title="Arka plan" selected={field==='background'} onPress={()=>setField('background')}/>
    </View>
    <View style={layout.swatchRow}>
      {customs.map(color=><Pressable key={color} accessibilityRole="button" accessibilityLabel={`Kayıtlı renk ${color}`}
        accessibilityState={{selected:draft.current[field]===color}} onPress={()=>pickSaved(color)}
        style={[layout.customSwatch,{backgroundColor:color},draft.current[field]===color&&layout.customSelected]}/>)}
      <Pressable accessibilityRole="button" accessibilityLabel="Yeni renk ekle" onPress={()=>{setPicking(true);setPickKey(key=>key+1);}}
        style={[layout.addSwatch,{borderColor:c.plum,backgroundColor:c.lavender}]}>
        <Plus size={18} color={c.plum}/>
      </Pressable>
    </View>
    <EntryMotion motionKey={picking?"add":field} style={{gap:10}}>
    {picking?<>
      <Text style={s.meta}>Eklemek istediğin rengi seç, sonra kutuya ekle.</Text>
      <VisualColorPicker key={`add-${pickKey}`} initialColor={base.plumBright} saveLabel="Rengi kutuya ekle" onSave={addColor}/>
      <Button title="Renk eklemeyi bırak" quiet onPress={()=>setPicking(false)}/>
    </>:<>
      <VisualColorPicker key={`${field}-${pickKey}`} initialColor={draft.current[field]||(field==='accent'?base.plumBright:base.canvas)} onChange={updateColor}/>
      <View style={s.between}>
        <Button title="Vazgeç" quiet onPress={stopPreview}/>
        <Button title="Yeni temayı kaydet" icon={Check} primary disabled={!trimmed||duplicate} onPress={()=>{
          onSave(trimmed,draft.current);
          stopPreview();
        }}/>
      </View>
    </>}
    </EntryMotion>
  </EntryMotion>;

  return <EntryMotion motionKey="profiles" style={{gap:10}}>
    <Button title="Varsayılan tema" selected={!active} onPress={()=>onSelect(null)}/>
    {profiles.map(profile=><View key={profile.id} style={layout.inline}>
      <View accessibilityElementsHidden style={[layout.themeSwatch,{backgroundColor:profile.colors.accent||base.plumBright}]}/>
      <Button title={profile.name} selected={activeId===profile.id} onPress={()=>onSelect(profile.id)} style={layout.flex}/>
      <Button title="Sil" icon={Trash2} quiet onPress={()=>Alert.alert('Tema silinsin mi?',profile.name,[
        {text:'Vazgeç',style:'cancel'},{text:'Sil',style:'destructive',onPress:()=>onDelete(profile.id)},
      ])}/>
    </View>)}
    <Button title="Yeni tema oluştur" icon={Plus} primary onPress={begin}/>
  </EntryMotion>;
}

const layout=StyleSheet.create({
  flex:{flex:1,minWidth:0},
  shortcut:{flexDirection:'row',alignItems:'center',minHeight:62,gap:10,paddingHorizontal:10,paddingVertical:8,
    borderRadius:17,borderWidth:1.5,borderBottomWidth:4},
  badge:{width:40,height:40,borderRadius:13,alignItems:'center',justifyContent:'center'},
  inline:{flexDirection:'row',alignItems:'center',gap:7},
  themeSwatch:{width:17,height:17,borderRadius:8.5},
  swatchRow:{flexDirection:'row',flexWrap:'wrap',alignItems:'center',gap:8},
  customSwatch:{width:34,height:34,borderRadius:17,borderWidth:2,borderColor:'#FFFFFF'},
  customSelected:{borderWidth:3,borderColor:'#58CC02'},
  addSwatch:{width:34,height:34,borderRadius:17,borderWidth:1.5,borderStyle:'dashed',alignItems:'center',justifyContent:'center'},
});
