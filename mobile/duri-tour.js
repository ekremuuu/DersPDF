import React,{useEffect,useRef,useState} from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowRight, ChevronLeft, X } from 'lucide-react-native';
import { Button, EntryMotion, Mascot, useTheme } from './ui';

export const DURI_TOUR_VERSION=5;
export const DURI_TOUR=[
  {id:'pdf',title:'PDF ekle',text:'Çalışmaya başlamak için bir PDF yeter. Bu düğmeyle telefonundaki dosyayı kitaplığa alırsın.',
    action:'Dosya seçiciyi aç',panel:'book',detail:'Dersi ve varsa konu etiketini buradan seç. Dersinden emin değilsen + Alanı’nı kullanabilirsin. Kaydedersen PDF kitaplığında görünür.'},
  {id:'notebooks',title:'Kitaplarım ve defterlerim',text:'Bu sekmeyle kitaplarını ve defterlerini ayırıyorsun. Defterlerim’e geçip “Defter oluştur” ile çizgili, kareli ya da noktalı bir defter açabilirsin. Defterler PDF olarak kaydolur, istediğin zaman not alabilirsin.'},
  {id:'exams',title:'Deneme sonuçların',text:'Denemeyi PDF’inin içinden başlatırsın: okuyucuda Araçlar’dan “Denemeye bağla” de, sağdaki optik formda işaretle. Bitirdiğin denemelerin netleri burada toplanır.'},
  {id:'room',title:'Duri’nin odası',text:'Çalıştıkça puan kazanırsın. Puanlarla Duri’ye şapka, gözlük, atkı, bandana ya da madalya alıp giydirebilirsin. Ana ekranda Duri’ye dokunursan seni şaşırtabilir.'},
  {id:'recap',title:'Çalışma özetin',text:'Haftalık, aylık ve yıllık özetini burada görürsün. Hangi ders ne kadar sürdü, hangi saatte verimlisin, geçen döneme göre nasılsın?'},
  {id:'performance',title:'Bugünkü performans',text:'Büyük sayı bugün çalıştığın süre. Alttaki satır bu haftanı ve geçen haftayla farkını gösteriyor.'},
  {id:'categories',title:'Kategorileri yönet',text:'Kitap raflarını bu düğmeden düzenliyorsun. Dersler ve konu etiketleri burada.',
    action:'Kategorileri aç',panel:'categories',detail:'Dersler kitap raflarını oluşturur. Konu / Etiketler ise ders içindeki ayrımlardır; örneğin TYT veya Problemler etiketini birden çok derste kullanabilirsin.'},
  {id:'program',title:'Programım',text:'Takvim simgesi kurulum sihirbazını tekrar açar. Çalışacağın dersleri veya günlük planını topluca düzenlemek istediğinde buraya gel.'},
  {id:'settings',title:'Koçluk ayarları ve tema',text:'Yandaki ayar düğmesinden Duri’nin boşta kalma kontrolünü, kalem kısayolunu ve görünümü yönetiyorsun. Son durağımıza uğrayalım.',
    action:'Ayarları aç',panel:'settings',detail:'Görünüm bölümü temaları açar. Akıllı Sayaç bölümünden mola kontrolünü ayarlarsın. Bu turu da Duri ile uygulama turu düğmesinden tekrar başlatabilirsin.'},
];

export function DuriTourOverlay({step,index,targetRef,onTarget,onBack,onNext,onClose}){
  const {c,s}=useTheme();
  const viewport=useRef(null);
  const [frame,setFrame]=useState(null);
  const [spot,setSpot]=useState(null);
  const insets=useSafeAreaInsets();
  const {width,height}=useWindowDimensions();

  useEffect(()=>{
    if(!frame)return;
    let disposed=false;
    setSpot(null);
    function measure(){
      viewport.current?.measureInWindow((originX,originY)=>{
        if(disposed)return;
        targetRef.current?.measureInWindow((x,y,w,h)=>{
          if(disposed||w<1||h<1)return;
          const left=Math.max(0,x-originX-5),top=Math.max(0,y-originY-5);
          const right=Math.min(frame.width,x-originX+w+5),bottom=Math.min(frame.height,y-originY+h+5);
          if(right<=left||bottom<=top)return;
          setSpot(old=>old?.left===left&&old.top===top&&old.right===right&&old.bottom===bottom?old:{left,top,right,bottom});
        });
      });
    }
    const timers=[0,90,210,390].map(delay=>setTimeout(measure,delay));
    return ()=>{disposed=true;timers.forEach(clearTimeout);};
  },[frame,targetRef,width,height]);

  const shade={backgroundColor:'rgba(15,8,24,0.58)'};
  const placeAbove=spot&&frame&&spot.top>frame.height-spot.bottom;
  const focus=spot&&{left:spot.left,top:spot.top,width:spot.right-spot.left,height:spot.bottom-spot.top};
  return <View ref={viewport} collapsable={false} onLayout={({nativeEvent:{layout}})=>{
    setFrame(old=>old?.width===layout.width&&old.height===layout.height?old:{width:layout.width,height:layout.height});
  }} accessibilityViewIsModal style={[StyleSheet.absoluteFill,styles.overlay]}>
    {spot?<>
      <View style={[styles.shade,shade,{top:0,left:0,right:0,height:spot.top}]}/>
      <View style={[styles.shade,shade,{top:spot.top,left:0,width:spot.left,height:focus.height}]}/>
      <View style={[styles.shade,shade,{top:spot.top,left:spot.right,right:0,height:focus.height}]}/>
      <View style={[styles.shade,shade,{top:spot.bottom,left:0,right:0,bottom:0}]}/>
      <Pressable accessibilityRole="button" accessibilityLabel={`${step.title} · tur hedefi`}
        onPress={step.action?onTarget:onNext} style={[styles.shade,styles.focus,focus,{borderColor:c.apricot}]}/>
    </>:<View style={[StyleSheet.absoluteFill,shade]}/>}
    <View pointerEvents="box-none" style={[styles.cardPosition,placeAbove?{top:insets.top+10}:{bottom:insets.bottom+10}]}>
      <EntryMotion style={[styles.card,{backgroundColor:c.paper,borderColor:c.edge,borderBottomColor:c.btnLip,boxShadow:c.cardShadow,
        maxHeight:frame?Math.max(124,frame.height*(frame.height<430?0.55:0.46)):undefined}]}>
        <View style={styles.header}>
          <Mascot size={43} mood="curious" gesture="nod" reactionKey={step.id}/>
          <View style={styles.heading}>
            <Text style={s.meta}>Duri ile tur · {index+1}/{DURI_TOUR.length}</Text>
            <Text accessibilityRole="header" style={s.field}>{step.title}</Text>
          </View>
          <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Turu kapat" style={[styles.close,{backgroundColor:c.lavender}]}>
            <X size={18} color={c.plum}/>
          </Pressable>
        </View>
        <ScrollView style={styles.message} keyboardShouldPersistTaps="handled">
          <Text style={s.bodyText} accessibilityLiveRegion="polite">{step.text}</Text>
        </ScrollView>
        <View style={s.row}>
          {index>0&&<Button title="Geri" icon={ChevronLeft} quiet onPress={onBack}/>}
          {step.action&&<Button title="Bu adımı geç" quiet onPress={onNext}/>}
          <Button title={step.action||'Devam et'} icon={ArrowRight} primary onPress={step.action?onTarget:onNext}/>
        </View>
      </EntryMotion>
    </View>
  </View>;
}

export function DuriTourDetail({step,message=step.detail,onNext,isLast}){
  const {s}=useTheme();
  return <View style={s.card}>
    <View style={styles.header}>
      <Mascot size={44} mood="cheer" gesture="nod" reactionKey={message}/>
      <Text style={[s.bodyText,styles.heading]} accessibilityLiveRegion="polite">{message}</Text>
    </View>
    <Button title={isLast?'Turu bitir':'Tura devam et'} icon={ArrowRight} primary onPress={onNext}/>
  </View>;
}

const styles=StyleSheet.create({
  overlay:{zIndex:82,elevation:18},
  shade:{position:'absolute'},
  focus:{borderWidth:3,borderRadius:18},
  cardPosition:{position:'absolute',left:12,right:12,alignItems:'center'},
  card:{width:'100%',maxWidth:505,padding:12,gap:8,borderRadius:22,borderWidth:1.5,borderBottomWidth:4},
  header:{flexDirection:'row',alignItems:'center',gap:9},
  heading:{flex:1,minWidth:0},
  close:{width:42,height:42,borderRadius:13,alignItems:'center',justifyContent:'center'},
  message:{flexGrow:0,flexShrink:1},
});
