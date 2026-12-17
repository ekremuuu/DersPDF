import React,{memo,useCallback,useEffect,useRef,useState} from 'react';
import { FlatList, Image, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Button, CollapsibleReveal, EntryMotion, LiquidGlass, c, s } from './ui';
import { FONT_FAMILIES, NOTE_COLORS, SHAPE_COLORS } from './preview-model';
import { AlignCenter, AlignLeft, AlignRight, Bold, BookOpen, Check, FileText, Info, Italic, ListTree, Minus, Plus, Search, Trash2, Underline, X } from 'lucide-react-native';

// Sayfa küçük resmi: yalnızca kendi resmi, aktifliği ya da numarası değişince yeniden çizilir.
const ThumbCell=memo(function ThumbCell({num,uri,active,onGo}){
  return <Pressable onPress={()=>onGo(num)} style={[st.sideThumb,active&&st.sideThumbActive]}>
    {uri?<Image source={{uri}} style={{width:'100%',height:'100%'}} resizeMode="cover" fadeDuration={0}/>:
    <View style={st.thumbFallback}><Text style={st.thumbFallbackTxt}>{num}</Text></View>}
    <View style={[st.thumbBadge,active&&st.thumbBadgeActive]}>
      <Text style={[st.thumbBadgeTxt,active&&{color:'#291D35'}]}>{num}</Text>
    </View>
  </Pressable>;
});

export function SidebarDrawer({
  tab,setTab,onClose,page,total,thumbs,pageNumbers,onViewableItemsChanged,viewabilityConfig,
  onGoPage,docInfo,onGoDest,searchQuery,setSearchQuery,onSearch,searchResults,onPickSearchPage,annotationCount,bookName,insets
}){
  const [jumpInput,setJumpInput]=useState(String(page||1));
  // Hücreler sabit bir geri çağrı kullanır; sayfa değişince liste baştan çizilmez.
  const goRef=useRef(onGoPage);goRef.current=onGoPage;
  const goPage=useCallback(n=>goRef.current?.(n),[]);
  useEffect(()=>{if(page)setJumpInput(String(page));},[page]);

  return <View style={[st.sidebarOverlay,{paddingTop:insets.top+8,paddingBottom:insets.bottom+8,paddingLeft:insets.left+8}]}>
    <LiquidGlass enter="left" style={st.sidebarCard}>
      <View style={st.head}>
        <Text style={st.title}>Kenar Çubuğu</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Kenar çubuğunu kapat" onPress={onClose} style={st.iconClose}>
          <X size={17} color="#FAF5FF"/>
        </Pressable>
      </View>

      <View style={st.tabsRow}>
        {[
          {id:'thumbs',label:'Sayfalar',Icon:BookOpen},
          {id:'outline',label:'İçindekiler',Icon:ListTree},
          {id:'search',label:'Ara',Icon:Search},
          {id:'info',label:'Bilgi',Icon:Info}
        ].map(({id,label,Icon})=>{
          const sel=tab===id;
          return <Pressable key={id} accessibilityRole="tab" accessibilityState={{selected:sel}}
            onPress={()=>setTab(id)} style={[st.tabBtn,sel&&st.tabBtnActive]}>
            <Icon size={14} color={sel?c.apricot:'#E2D6EA'}/>
            <Text style={[st.tabText,sel&&st.tabTextActive]}>{label}</Text>
          </Pressable>;
        })}
      </View>

      <EntryMotion onChangeOnly motionKey={tab} style={{flex:1}}>
      {tab==='thumbs'&&<View style={{flex:1,gap:8}}>
        <View style={st.jumpRow}>
          <TextInput style={st.darkInput} keyboardType="number-pad" value={jumpInput} onChangeText={setJumpInput} placeholder="Sayfa" placeholderTextColor="#B5A3C4"
            onSubmitEditing={()=>{const n=parseInt(jumpInput,10);if(n>=1&&n<=total)onGoPage(n);}}/>
          <Pressable onPress={()=>{const n=parseInt(jumpInput,10);if(n>=1&&n<=total)onGoPage(n);}} style={st.goBtn}>
            <Text style={st.goBtnText}>Git</Text>
          </Pressable>
        </View>
        <FlatList
          data={pageNumbers}
          numColumns={2}
          keyExtractor={item=>String(item)}
          columnWrapperStyle={{gap:8}}
          contentContainerStyle={{gap:8,paddingBottom:12}}
          initialNumToRender={8}
          maxToRenderPerBatch={6}
          updateCellsBatchingPeriod={60}
          windowSize={5}
          removeClippedSubviews
          extraData={page}
          onViewableItemsChanged={onViewableItemsChanged}
          viewabilityConfig={viewabilityConfig}
          renderItem={({item})=><ThumbCell num={item} uri={thumbs[item]} active={item===page} onGo={goPage}/>}
        />
      </View>}

      {tab==='outline'&&<ScrollView contentContainerStyle={{gap:6,paddingBottom:12}}>
        {!docInfo?.outline?.length?<Text style={st.muted}>Bu belgede içindekiler başlığı bulunmuyor.</Text>:
        docInfo.outline.map((o,idx)=><Pressable key={idx} onPress={()=>onGoDest(o.dest)} style={st.listRow}>
          <FileText size={14} color={c.apricot}/>
          <Text numberOfLines={2} style={st.listText}>{o.title}</Text>
        </Pressable>)}
      </ScrollView>}

      {tab==='search'&&<View style={{flex:1,gap:8}}>
        <View style={st.jumpRow}>
          <TextInput style={[st.darkInput,{flex:1}]} value={searchQuery} onChangeText={setSearchQuery} placeholder="Belgede ara…" placeholderTextColor="#B5A3C4" onSubmitEditing={onSearch}/>
          <Pressable onPress={onSearch} style={st.goBtn}><Text style={st.goBtnText}>Ara</Text></Pressable>
        </View>
        <ScrollView contentContainerStyle={{gap:6,paddingBottom:12}}>
          {searchResults===null?<Text style={st.muted}>Aramak istediğin kelimeyi yazıp Ara’ya bas.</Text>:
          !searchResults.length?<Text style={st.muted}>Eşleşme bulunamadı.</Text>:
          searchResults.map((res,i)=><Pressable key={`${res.page}-${i}`} onPress={()=>onPickSearchPage(res.page)} style={st.listRow}>
            <View style={{flex:1,gap:2}}>
              <Text style={st.resPage}>Sayfa {res.page}</Text>
              <Text numberOfLines={2} style={st.listText}>{res.snippet}</Text>
            </View>
          </Pressable>)}
        </ScrollView>
      </View>}

      {tab==='info'&&<ScrollView contentContainerStyle={{gap:10,paddingBottom:12}}>
        {[
          ['Dosya',bookName],
          ['Başlık',docInfo?.title||'—'],
          ['Yazar',docInfo?.author||'—'],
          ['Sayfa Sayısı',String(total||docInfo?.pages||0)],
          ['Sayfa Boyutu',docInfo?.width?`${docInfo.width} × ${docInfo.height} pt`:'—'],
          ['Not & Çizimler',`${annotationCount} öğe`],
          ['Oluşturucu',docInfo?.creator||'—']
        ].map(([k,v])=><View key={k} style={st.infoRow}>
          <Text style={st.muted}>{k}</Text>
          <Text style={st.infoVal}>{v}</Text>
        </View>)}
      </ScrollView>}
      </EntryMotion>
    </LiquidGlass>
  </View>;
}

function AnnotationEditor({title,input,onCancel,onDelete,onSave,disabled,children}){
  const focusTimer=useRef(null);
  useEffect(()=>()=>clearTimeout(focusTimer.current),[]);
  function focusInput(){
    if(!input)return;
    if(Platform.OS==='android'){
      // Wait for the dialog window to take focus before requesting the keyboard.
      focusTimer.current=setTimeout(()=>input.current?.focus(),300);
    }else input.current?.focus();
  }
  return <Modal transparent animationType="fade" presentationStyle="overFullScreen"
    supportedOrientations={['portrait','portrait-upside-down','landscape-left','landscape-right']}
    hardwareAccelerated onRequestClose={onCancel} onShow={focusInput}>
    <KeyboardAvoidingView behavior={Platform.OS==='ios'?'padding':undefined} style={st.modalBackdrop}>
      <EntryMotion style={st.modalCard} accessibilityViewIsModal>
        <View style={st.modalHead}>
          <Text accessibilityRole="header" style={s.field}>{title}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Vazgeç" onPress={onCancel} style={st.modalClose}>
            <X size={18} color={c.plum}/>
          </Pressable>
        </View>
        <ScrollView style={st.modalFields} contentContainerStyle={st.modalContent}
          keyboardShouldPersistTaps="always" keyboardDismissMode="none">
          {children}
        </ScrollView>
        <View style={st.modalActions}>
          {onDelete&&<Button title="Sil" icon={Trash2} quiet onPress={onDelete}/>}
          <Button title="Kaydet" icon={Check} primary disabled={disabled} onPress={onSave}/>
        </View>
      </EntryMotion>
    </KeyboardAvoidingView>
  </Modal>;
}

function AnnotationColors({choices,selected,onSelect}){
  return <View style={s.row}>
    {choices.map(({hex,label})=><Pressable key={hex} accessibilityRole="button" accessibilityLabel={label}
      accessibilityState={{selected:hex===selected}} onPress={()=>onSelect(hex)} style={[st.swatch,hex===selected&&st.swatchSel]}>
      <View style={[st.swatchDot,{backgroundColor:hex==='transparent'?'#FFFFFF':hex,borderStyle:hex==='transparent'?'dashed':'solid'}]}/>
    </Pressable>)}
  </View>;
}

function FormatButton({icon:Icon,label,selected,onPress}){
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{selected}}
    onPress={onPress} style={[st.miniBtn,selected&&st.miniBtnSel]}><Icon size={17} color={c.plum}/></Pressable>;
}

const TEXT_BACKGROUNDS=[
  {hex:'transparent',label:'Şeffaf'},{hex:'#fffdf7',label:'Krem'},
  {hex:'#f3eefa',label:'Lavanta'},{hex:'#fef08a',label:'Sarı'},{hex:'#dbeafe',label:'Mavi'},
];

export function TextBoxModal({draftItem,onSave,onCancel,onDelete}){
  const input=useRef(null);
  const [draft,setDraft]=useState(()=>({text:'',color:'#1f1b24',bg:'transparent',fontSize:15,fontFamily:'sans',align:'left',...draftItem}));
  const [format,setFormat]=useState(false);
  const update=patch=>setDraft(prev=>({...prev,...patch}));
  const {text,color,bg,fontSize,fontFamily,align,bold,italic,underline}=draft;
  return <AnnotationEditor title="Metin kutusu" input={input} onCancel={onCancel} onDelete={onDelete}
    disabled={!text?.trim()} onSave={()=>onSave(draft)}>
    <TextInput ref={input} accessibilityLabel="PDF metni" style={[s.input,st.annotationInput,{
      color,backgroundColor:bg==='transparent'?(String(color).toLowerCase()==='#ffffff'?'#241d30':'#FFFFFF'):bg,
      fontSize:Math.min(22,fontSize),fontWeight:bold?'700':'400',fontStyle:italic?'italic':'normal',textAlign:align,
      textDecorationLine:underline?'underline':'none',fontFamily:fontFamily==='mono'?'monospace':fontFamily==='serif'?Platform.select({ios:'Georgia',default:'serif'}):undefined,
    }]} multiline disableFullscreenUI placeholder="PDF’ye yaz…" placeholderTextColor={c.muted} value={text} onChangeText={value=>update({text:value})}/>
    <Button title={format?'Biçimi gizle':'Metni biçimlendir'} quiet selected={format} onPress={()=>setFormat(value=>!value)}/>
    <CollapsibleReveal open={format} contentStyle={{gap:10}}>
      <View style={s.row}>
        <FormatButton icon={Minus} label="Yazıyı küçült" onPress={()=>update({fontSize:Math.max(10,fontSize-2)})}/>
        <Text style={s.field}>{fontSize} pt</Text>
        <FormatButton icon={Plus} label="Yazıyı büyüt" onPress={()=>update({fontSize:Math.min(36,fontSize+2)})}/>
        <FormatButton icon={Bold} label="Kalın" selected={!!bold} onPress={()=>update({bold:!bold})}/>
        <FormatButton icon={Italic} label="İtalik" selected={!!italic} onPress={()=>update({italic:!italic})}/>
        <FormatButton icon={Underline} label="Altı çizili" selected={!!underline} onPress={()=>update({underline:!underline})}/>
      </View>
      <View style={s.row}>
        {[['left','Sola hizala',AlignLeft],['center','Ortala',AlignCenter],['right','Sağa hizala',AlignRight]].map(([value,label,icon])=>
          <FormatButton key={value} icon={icon} label={label} selected={value===align} onPress={()=>update({align:value})}/>)}
        {FONT_FAMILIES.map(font=><Button key={font.id} title={font.label} selected={fontFamily===font.id} onPress={()=>update({fontFamily:font.id})}/>)}
      </View>
      <Text style={s.meta}>Yazı rengi</Text>
      <AnnotationColors choices={SHAPE_COLORS.filter(choice=>choice.hex!=='transparent')} selected={color} onSelect={value=>update({color:value})}/>
      <Text style={s.meta}>Kutu zemini</Text>
      <AnnotationColors choices={TEXT_BACKGROUNDS} selected={bg} onSelect={value=>update({bg:value})}/>
    </CollapsibleReveal>
  </AnnotationEditor>;
}

export function NoteModal({draftItem,isNew,onSave,onCancel,onDelete}){
  const input=useRef(null);
  const [text,setText]=useState(draftItem.text||'');
  const [color,setColor]=useState(draftItem.color||'#fef08a');
  return <AnnotationEditor title={isNew?'Yeni yapışkan not':'Yapışkan not'} input={isNew?input:null} onCancel={onCancel} onDelete={onDelete}
    disabled={!text.trim()} onSave={()=>onSave({...draftItem,text,color})}>
    <TextInput ref={input} accessibilityLabel="Not metni" style={[s.input,st.annotationInput,{backgroundColor:color,color:'#291D35'}]}
      multiline disableFullscreenUI placeholder="Notunu yaz…" placeholderTextColor="#5E506A" value={text} onChangeText={setText}/>
    <AnnotationColors choices={NOTE_COLORS} selected={color} onSelect={setColor}/>
  </AnnotationEditor>;
}

const st=StyleSheet.create({
  sidebarOverlay:{position:'absolute',top:0,bottom:0,left:0,width:292,maxWidth:'86%',zIndex:40},
  sidebarCard:{flex:1,borderRadius:24,padding:12,gap:10},
  head:{flexDirection:'row',alignItems:'center',justifyContent:'space-between'},
  title:{color:'#FAF5FF',fontSize:15,fontWeight:'800'},
  iconClose:{width:34,height:34,borderRadius:17,backgroundColor:'rgba(255,255,255,0.12)',alignItems:'center',justifyContent:'center'},
  tabsRow:{flexDirection:'row',gap:4},
  tabBtn:{flex:1,paddingVertical:7,paddingHorizontal:4,borderRadius:12,alignItems:'center',gap:3,backgroundColor:'rgba(255,255,255,0.08)'},
  tabBtnActive:{backgroundColor:'rgba(107,33,168,0.75)',borderWidth:1,borderColor:'rgba(255,197,158,0.65)'},
  tabText:{color:'#D8C7E6',fontSize:10,fontWeight:'700'},
  tabTextActive:{color:'#FAF5FF'},
  jumpRow:{flexDirection:'row',gap:6,alignItems:'center'},
  darkInput:{minWidth:64,height:38,borderRadius:11,paddingHorizontal:10,backgroundColor:'rgba(255,255,255,0.12)',color:'#FAF5FF',fontSize:13,borderWidth:1,borderColor:'rgba(255,255,255,0.18)'},
  goBtn:{height:38,paddingHorizontal:12,borderRadius:11,backgroundColor:c.apricot,justifyContent:'center'},
  goBtnText:{color:'#291D35',fontSize:12,fontWeight:'800'},
  sideThumb:{flex:1,height:112,borderRadius:8,overflow:'hidden',backgroundColor:'#FAF8F5',borderWidth:2,borderColor:'transparent'},
  sideThumbActive:{borderColor:c.apricot},
  thumbFallback:{flex:1,alignItems:'center',justifyContent:'center',backgroundColor:'#EFE7F4'},
  thumbFallbackTxt:{color:c.plum,fontWeight:'700'},
  thumbBadge:{position:'absolute',bottom:4,alignSelf:'center',backgroundColor:'#261D30C8',paddingHorizontal:7,paddingVertical:1,borderRadius:8},
  thumbBadgeActive:{backgroundColor:c.apricot},
  thumbBadgeTxt:{color:'#FAF5FF',fontSize:10,fontWeight:'700'},
  muted:{color:'#D8C7E6',fontSize:12,lineHeight:18},
  listRow:{flexDirection:'row',alignItems:'center',gap:8,padding:9,borderRadius:12,backgroundColor:'rgba(255,255,255,0.08)'},
  listText:{color:'#FAF5FF',fontSize:12,fontWeight:'600',flexShrink:1},
  resPage:{color:c.apricot,fontSize:11,fontWeight:'800'},
  infoRow:{paddingBottom:8,borderBottomWidth:1,borderColor:'rgba(255,255,255,0.12)',gap:2},
  infoVal:{color:'#FAF5FF',fontSize:13,fontWeight:'600'},
  modalBackdrop:{...StyleSheet.absoluteFill,backgroundColor:'rgba(20,12,30,0.68)',alignItems:'center',justifyContent:'center',paddingHorizontal:12,paddingVertical:10,flex:1},
  modalCard:{width:'100%',maxWidth:480,maxHeight:'100%',flexShrink:1,borderRadius:24,backgroundColor:c.paper,borderWidth:1.5,borderBottomWidth:4,borderColor:c.line,borderBottomColor:c.edge,padding:12,gap:8},
  modalFields:{flexGrow:0,flexShrink:1},
  modalContent:{gap:8,paddingBottom:4},
  annotationInput:{minHeight:78,textAlignVertical:'top'},
  modalHead:{flexDirection:'row',alignItems:'center',justifyContent:'space-between'},
  modalClose:{width:36,height:36,borderRadius:18,backgroundColor:c.lavender,alignItems:'center',justifyContent:'center'},
  swatch:{width:34,height:34,borderRadius:17,alignItems:'center',justifyContent:'center',borderWidth:2,borderColor:'transparent'},
  swatchSel:{borderColor:c.plum,backgroundColor:c.violet},
  swatchDot:{width:22,height:22,borderRadius:11,borderWidth:1,borderColor:'rgba(77,48,96,0.28)'},
  miniBtn:{minWidth:36,height:36,paddingHorizontal:8,borderRadius:12,backgroundColor:c.lavender,borderWidth:1,borderBottomWidth:3,borderColor:c.edge,alignItems:'center',justifyContent:'center'},
  miniBtnSel:{backgroundColor:c.violet,borderColor:c.plum},
  modalActions:{flexDirection:'row',justifyContent:'flex-end',flexWrap:'wrap',gap:8,paddingTop:4},
});
