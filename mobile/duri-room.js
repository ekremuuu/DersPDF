import React,{useState} from 'react';
import { Pressable, Text, View } from 'react-native';
import Svg,{Circle,Ellipse,Path,Rect} from 'react-native-svg';
import { Lock, Star } from 'lucide-react-native';
import { Button, EntryMotion, haptic, Mascot, useTheme } from './ui';
import { buyDuriItem, duriItems, duriPoints, equipDuriItem } from './store';
import { Accessory, DURI_ITEMS, DURI_SLOTS } from './duri-items';
import { refreshOutfit, useOutfit } from './duri-outfit';

// Duri'nin odası: duvar, pencere, halı. Duri halının üstünde kıyafetleriyle durur.
function RoomScene(){
  return <Svg width="100%" height="100%" viewBox="0 0 300 150" preserveAspectRatio="xMidYMid slice">
    <Rect width="300" height="150" fill="#EADFFB"/>
    <Rect y="108" width="300" height="42" fill="#CDB6F0"/>
    <Rect x="196" y="22" width="74" height="62" rx="10" fill="#BDE7FF" stroke="#8B5CF6" strokeWidth="4"/>
    <Path d="M233 22V84M196 53H270" stroke="#8B5CF6" strokeWidth="3"/>
    <Circle cx="214" cy="38" r="7" fill="#FFC83D"/>
    <Rect x="32" y="30" width="46" height="34" rx="6" fill="#FFFFFF" stroke="#8B5CF6" strokeWidth="3"/>
    <Path d="M40 58L52 44L60 52L66 46L72 58Z" fill="#58CC02"/>
    <Ellipse cx="150" cy="128" rx="76" ry="14" fill="#7C3AED" fillOpacity="0.35"/>
    <Ellipse cx="150" cy="126" rx="62" ry="10" fill="#A78BFA"/>
    <Rect x="256" y="92" width="22" height="30" rx="4" fill="#B45309"/>
    <Circle cx="267" cy="86" r="14" fill="#58CC02"/><Circle cx="258" cy="92" r="9" fill="#46A302"/>
  </Svg>;
}

function ItemPreview({id}){
  const {c:tc}=useTheme();
  return <View style={{width:64,height:64,borderRadius:20,backgroundColor:tc.lavender,alignItems:'center',justifyContent:'center'}}>
    <Svg width={56} height={56} viewBox="0 0 80 80"><Accessory id={id}/></Svg>
  </View>;
}

export function DuriRoomPanel({plus,onNeedPlus}){
  const {c:tc,s:ts}=useTheme();
  const outfit=useOutfit();
  const [points,setPoints]=useState(()=>duriPoints());
  const [owned,setOwned]=useState(()=>duriItems());
  const [slot,setSlot]=useState('head');
  const [note,setNote]=useState('');

  const reload=()=>{setPoints(duriPoints());setOwned(duriItems());refreshOutfit();};
  const row=id=>owned.find(o=>o.id===id);

  function buy(item){
    if(item.plus&&!plus){onNeedPlus();return;}
    if(points<item.price){haptic.tap();setNote(`${item.price-points} puan daha lazım. Çalıştıkça puan kazanırsın.`);return;}
    if(buyDuriItem(item.id,item.slot,item.price)){
      haptic.success();setNote('');
      equipDuriItem(item.id,item.slot,true);
      reload();
    }
  }
  function toggle(item){
    if(item.plus&&!plus){onNeedPlus();return;}
    haptic.pick();
    equipDuriItem(item.id,item.slot,!row(item.id).equipped);
    reload();
  }

  const items=DURI_ITEMS.filter(i=>i.slot===slot);
  return <View style={{gap:14}}>
    <View style={{height:170,borderRadius:24,overflow:'hidden',borderWidth:1.5,borderBottomWidth:5,borderColor:tc.line,borderBottomColor:tc.edge}}>
      <View style={{position:'absolute',left:0,right:0,top:0,bottom:0}}><RoomScene/></View>
      <View style={{flex:1,alignItems:'center',justifyContent:'flex-end',paddingBottom:14}}><Mascot size={118} mood="cheer"/></View>
      <View style={{position:'absolute',top:10,left:10,flexDirection:'row',alignItems:'center',gap:6,paddingHorizontal:12,paddingVertical:6,borderRadius:16,backgroundColor:tc.sun,borderBottomWidth:3,borderBottomColor:tc.sunEdge}}>
        <Star size={15} color="#291D35" fill="#291D35"/>
        <Text style={{color:'#291D35',fontWeight:'900',fontSize:14,fontVariant:['tabular-nums']}}>{points}</Text>
      </View>
    </View>
    <Text style={ts.meta}>Puan kazan: çalıştığın her dakika +1, çözdüğün Takıldım sorusu +10, bitirdiğin deneme +15, tekrar adımı +5.</Text>
    <View style={ts.row}>
      {DURI_SLOTS.map(sl=><Button key={sl.id} title={sl.label} selected={slot===sl.id} onPress={()=>{haptic.pick();setSlot(sl.id);setNote('');}}/>)}
    </View>
    {!!note&&<EntryMotion from="top" motionKey={note}><Text style={[ts.meta,{color:tc.rose,fontWeight:'800'}]}>{note}</Text></EntryMotion>}
    <EntryMotion motionKey={slot} style={{gap:10}}>
      {items.map(item=>{
        const r=row(item.id),has=!!r,on=has&&!!r.equipped,locked=item.plus&&!plus;
        return <View key={item.id} style={{flexDirection:'row',alignItems:'center',gap:12,padding:10,borderRadius:20,backgroundColor:tc.paper,borderWidth:1.5,borderColor:on?tc.plumBright:tc.line,borderBottomWidth:5,borderBottomColor:on?tc.plumEdge:tc.edge}}>
          <ItemPreview id={item.id}/>
          <View style={{flex:1,minWidth:0,gap:3}}>
            <Text numberOfLines={1} style={ts.field}>{item.name}</Text>
            <View style={{flexDirection:'row',alignItems:'center',gap:5}}>
              {locked&&<Lock size={12} color={tc.plum}/>}
              <Text style={ts.meta}>{has?(on?'Üzerinde':'Sende'):item.plus?`${item.price} puan · Plus`:`${item.price} puan`}</Text>
            </View>
          </View>
          {has?<Button title={on?'Çıkar':'Giy'} selected={on} onPress={()=>toggle(item)}/>
            :<Button title="Al" primary disabled={false} onPress={()=>buy(item)}/>}
        </View>;
      })}
    </EntryMotion>
  </View>;
}
