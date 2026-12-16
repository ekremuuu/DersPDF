import React,{useEffect,useRef,useState} from 'react';
import { Animated, View } from 'react-native';

const HOLD_MS=330;
const TOUCH_SLOP=9;

export function ShelfDragCard({id,enabled,layouts,onDragging,onDrop,onTap,style,children,actions}){
  const offset=useRef(new Animated.ValueXY()).current;
  const gesture=useRef(null);
  const [dragging,setDragging]=useState(false);

  function finish(event,released){
    const active=gesture.current;
    if(!active)return;
    gesture.current=null;
    clearTimeout(active.hold);
    if(active.dragging){
      offset.setValue({x:0,y:0});
      setDragging(false);
      onDragging(false);
      const source=layouts.current.get(id);
      if(!released||!source)return;
      const x=source.x+source.width/2+event.nativeEvent.pageX-active.x;
      const y=source.y+source.height/2+event.nativeEvent.pageY-active.y;
      for(const [target,rect] of layouts.current){
        if(x>=rect.x&&x<=rect.x+rect.width&&y>=rect.y&&y<=rect.y+rect.height){
          if(target!==id)onDrop(id,target);
          break;
        }
      }
    }else if(released&&!active.moved)onTap();
  }

  useEffect(()=>()=>{layouts.current.delete(id);},[id,layouts]);
  useEffect(()=>()=>{clearTimeout(gesture.current?.hold);if(gesture.current?.dragging)onDragging(false);},[onDragging]);
  useEffect(()=>{
    if(!enabled)finish(null,false);
  },[enabled]);

  return <Animated.View
    onLayout={event=>{layouts.current.set(id,event.nativeEvent.layout);}}
    style={[style,dragging&&{zIndex:20,elevation:12,transform:offset.getTranslateTransform()}]}>
    <View
      onStartShouldSetResponderCapture={enabled?()=>true:undefined}
      onResponderGrant={enabled?event=>{
        const {pageX:x,pageY:y}=event.nativeEvent;
        const active={x,y,dragging:false,moved:false};
        gesture.current=active;
        active.hold=setTimeout(()=>{
          if(gesture.current!==active)return;
          active.dragging=true;
          setDragging(true);
          onDragging(true);
        },HOLD_MS);
      }:undefined}
      onResponderMove={event=>{
        const active=gesture.current;
        if(!active)return;
        const x=event.nativeEvent.pageX-active.x,y=event.nativeEvent.pageY-active.y;
        if(active.dragging)offset.setValue({x,y});
        else if(Math.hypot(x,y)>TOUCH_SLOP){
          active.moved=true;
          clearTimeout(active.hold);
        }
      }}
      onResponderTerminationRequest={()=>!gesture.current?.dragging}
      onResponderRelease={event=>finish(event,true)}
      onResponderTerminate={()=>finish(null,false)}>
      {children}
    </View>
    {actions}
  </Animated.View>;
}
