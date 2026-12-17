import React,{useEffect,useRef,useState} from 'react';
import { AccessibilityInfo,Animated,Easing,Modal } from 'react-native';

const orientations=['portrait','portrait-upside-down','landscape-left','landscape-right'];

// Keep the content mounted until the transparent overlay has faded out.
export function PlusModal({onClose,children,overlay,onCloseOverlay}){
  const opacity=useRef(new Animated.Value(0)).current;
  const closing=useRef(false);
  const [shown,setShown]=useState(false);
  const [blocked,setBlocked]=useState(false);
  const reduced=useRef(false);
  useEffect(()=>{
    let live=true;
    AccessibilityInfo.isReduceMotionEnabled().then(value=>{if(live)reduced.current=value;}).catch(()=>{});
    const sub=AccessibilityInfo.addEventListener('reduceMotionChanged',value=>{reduced.current=value;});
    return ()=>{live=false;sub.remove();opacity.stopAnimation();};
  },[opacity]);
  function show(){
    if(closing.current)return;
    setShown(true);
    if(reduced.current){opacity.setValue(1);return;}
    Animated.timing(opacity,{toValue:1,duration:210,easing:Easing.out(Easing.cubic),useNativeDriver:true}).start();
  }
  function dismiss(after=onClose){
    if(closing.current)return;
    closing.current=true;
    if(reduced.current||!shown){after();return;}
    setBlocked(true);
    Animated.timing(opacity,{toValue:0,duration:165,easing:Easing.inOut(Easing.quad),useNativeDriver:true})
      .start(({finished})=>{if(finished)after();});
  }
  return <Modal transparent presentationStyle="overFullScreen" statusBarTranslucent animationType="none"
    supportedOrientations={orientations} onShow={show} onRequestClose={()=>overlay?onCloseOverlay():dismiss()}>
    <Animated.View pointerEvents={blocked?'none':'auto'} style={{flex:1,opacity}}>
      {children({close:()=>dismiss(),dismiss,shown})}
      {overlay}
    </Animated.View>
  </Modal>;
}
