import React,{useEffect,useMemo,useRef,useState} from 'react';
import { Alert, FlatList, Keyboard, Pressable, ScrollView, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { ArrowRight, Check, ChevronDown, FileText, ChevronLeft, ChevronRight, ChevronUp, Clock3, Lock, Plus, Trash2, Trophy } from 'lucide-react-native';
import { Button, CollapsibleReveal, EntryMotion, haptic, useTheme } from './ui';
import {
  createExam, deleteExam, examSubjectStats, finishExam, getExam, listExams, nextExamName,
  examKeyPage, saveExamAnswers, saveExamKey, scoreExam, setExamKeyPage, startExam
} from './store';

const CHOICES=['A','B','C','D','E'];

function formatClock(sec){
  const s=Math.max(0,Math.floor(sec)),h=Math.floor(s/3600),m=Math.floor((s%3600)/60),r=s%60;
  const pad=n=>String(n).padStart(2,'0');
  return h>0?`${h}:${pad(m)}:${pad(r)}`:`${pad(m)}:${pad(r)}`;
}

function Bubbles({value,onPick,disabled,compact}){
  const {c:tc}=useTheme();
  const size=compact?25:34;
  return <View style={{flexDirection:'row',gap:compact?3:6}}>
    {CHOICES.map(ch=>{
      const on=value===ch;
      return <Pressable key={ch} accessibilityRole="button" accessibilityLabel={`${ch} şıkkı`} accessibilityState={{selected:on}} disabled={disabled} hitSlop={compact?{top:3,bottom:3,left:1,right:1}:undefined}
        onPress={()=>{haptic.pick();onPick(on?'':ch);}}
        style={{width:size,height:size,borderRadius:size/2,alignItems:'center',justifyContent:'center',borderWidth:1.5,borderBottomWidth:compact?3:4,
          backgroundColor:on?tc.plumBright:tc.paper,borderColor:on?tc.plumBright:tc.edge,borderBottomColor:on?tc.plumEdge:tc.btnLip}}>
        <Text style={{color:on?'#FFFFFF':tc.ink,fontWeight:'900',fontSize:compact?11:13}}>{ch}</Text>
      </Pressable>;
    })}
  </View>;
}

// Optik form: her soru için bir satır, şık balonları ve ders etiketi.
const ROW_H=44;
const ROW_H_C=32;

// Optik form: ders sekmeleri + yalnızca seçili dersin satırları. Ders az soruluysa form da küçülür.
const Row=React.memo(function Row({i,value,compact,disabled,pickRef}){
  const {c:tc}=useTheme();
  return <View style={{flexDirection:'row',alignItems:'center',gap:compact?5:10,height:compact?ROW_H_C-4:ROW_H-8}}>
    <Text style={{width:compact?22:30,color:tc.muted,fontWeight:'800',fontSize:compact?12:14,fontVariant:['tabular-nums'],textAlign:compact?'right':'left'}}>{i+1}</Text>
    <Bubbles compact={compact} value={value} disabled={disabled} onPick={v=>pickRef.current(i,v)}/>
  </View>;
},(a,b)=>a.i===b.i&&a.value===b.value&&a.compact===b.compact&&a.disabled===b.disabled);

function SubjectSheet({rows,values,onPick,disabled,embedded,subjects,active,onActive,maxListHeight,compact}){
  const {c:tc,s:ts}=useTheme();
  const sub=subjects[Math.min(active,subjects.length-1)]||{start:0,end:rows.length,name:'Genel'};
  const indices=useMemo(()=>{const out=[];for(let i=sub.start;i<sub.end;i++)out.push(i);return out;},[sub.start,sub.end]);
  const pickRef=useRef(onPick);pickRef.current=onPick;
  const renderRow=i=><Row key={i} i={i} value={values[i]||''} compact={compact} disabled={disabled} pickRef={pickRef}/>;
  // Ders geçişi: ‹ Matematik 3/20 › (tek satır, sekme yok)
  const done=(()=>{let n=0;for(let i=sub.start;i<sub.end;i++)if(values[i])n++;return n;})();
  const multi=subjects.length>1;
  const stepBtn=(dir)=>{
    const disabled=dir<0?active<=0:active>=subjects.length-1;
    const Icon=dir<0?ChevronLeft:ChevronRight;
    return <Pressable accessibilityRole="button" accessibilityLabel={dir<0?'Önceki ders':'Sonraki ders'} disabled={disabled}
      onPress={()=>{haptic.tap();onActive(active+dir);}}
      style={({pressed})=>[{width:compact?30:36,height:compact?30:36,borderRadius:compact?11:14,alignItems:'center',justifyContent:'center',backgroundColor:tc.lavender,borderBottomWidth:3,borderBottomColor:tc.edge,opacity:disabled?0.35:1},pressed&&ts.pressed]}>
      <Icon size={18} color={tc.plum}/>
    </Pressable>;
  };
  const tabs=multi&&<View style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8}}>
    {stepBtn(-1)}
    <View style={{flex:1,alignItems:'center'}}>
      <Text accessibilityRole="header" numberOfLines={1} style={[ts.field,{fontSize:compact?13:15}]}>{sub.name}</Text>
      <Text style={[ts.meta,{fontVariant:['tabular-nums'],fontSize:compact?11:undefined}]}>{compact?`${done}/${sub.end-sub.start}`:`${done} / ${sub.end-sub.start} işaretli · ${active+1}. ders`}</Text>
    </View>
    {stepBtn(1)}
  </View>;
  if(!embedded)return <View style={{gap:8}}>{tabs}{indices.map(renderRow)}</View>;
  // En fazla maxListHeight kadar yer kaplar; daha fazlası listede kayar.
  const rowH=compact?ROW_H_C:ROW_H;
  const listH=Math.min(maxListHeight||rowH*5,indices.length*rowH+8);
  return <View style={{gap:8}}>
    {tabs}
    <FlatList data={indices} keyExtractor={i=>String(i)} renderItem={({item})=>renderRow(item)}
      style={{height:listH}} contentContainerStyle={{gap:compact?4:8,paddingBottom:4}} keyboardShouldPersistTaps="handled"
      initialNumToRender={20} windowSize={7}/>
  </View>;
}

// Gövde: gömülüyken içerik kadar yer kaplar (en fazla maxListHeight); değilken normal akış.
function Frame({view,embedded,scroll,maxHeight,children}){
  const body=<EntryMotion motionKey={view} style={{gap:12}}>{children}</EntryMotion>;
  if(embedded&&scroll)return <ScrollView style={{maxHeight}} contentContainerStyle={{paddingBottom:12}} keyboardShouldPersistTaps="handled">{body}</ScrollView>;
  return body;
}

function buildInsight(result,spent){
  const rows=result.subjects.filter(r=>r.correct+r.wrong+r.blank>0);
  const total=result.correct+result.wrong+result.blank;
  const parts=[];
  if(rows.length>1){
    const rate=r=>r.correct/(r.correct+r.wrong+r.blank);
    const sorted=[...rows].sort((a,b)=>rate(b)-rate(a));
    parts.push(`En güçlü dersin ${sorted[0].subject} (%${Math.round(rate(sorted[0])*100)} doğru), en çok çalışılacak ders ${sorted[sorted.length-1].subject} (%${Math.round(rate(sorted[sorted.length-1])*100)}).`);
  }
  if(result.wrong>0){
    const lost=Math.round(result.wrong/4*100)/100;
    parts.push(`${result.wrong} yanlış netinden ${lost} götürdü. Emin olmadığın soruda boş bırakmak bazen daha kârlı.`);
  }
  if(total&&result.blank/total>0.25)parts.push(`Soruların %${Math.round(result.blank/total*100)}’ini boş bıraktın; vakit yetmediyse sıralamayı gözden geçir.`);
  // Sorular genelde sınav bitince işaretlenir; bu yüzden soru başına süre anlamsız. Dakika başına hız yazılır.
  if(spent>=60000&&total){const perMin=Math.round(total/(spent/60000)*10)/10;parts.push(`Dakikada ortalama ${String(perMin).replace('.',',')} soru çözdün.`);}
  return parts.join(' ');
}

// Yanlış ve boş soruların listesi: işaretlenen şık ile doğru cevap yan yana.
function QuestionReview({answerKey,answers}){
  const {c:tc,s:ts}=useTheme();
  const rows=(answerKey||[]).map((k,i)=>({n:i+1,s:k.s||'',correct:k.a||'',given:(answers||{})[i]||''}))
    .filter(r=>r.correct&&r.given!==r.correct);
  if(!rows.length)return <Text style={ts.meta}>Tüm işaretlediğin sorular doğru.</Text>;
  return <View style={{gap:6}}>
    <Text style={ts.field}>Hatalı ve boş sorular</Text>
    <Text style={ts.meta}>{rows.map(r=>r.n).join(', ')}</Text>
    {rows.map(r=><View key={r.n} style={{flexDirection:'row',alignItems:'center',gap:10,paddingVertical:6,paddingHorizontal:10,borderRadius:12,backgroundColor:tc.paper,borderWidth:1,borderColor:tc.line}}>
      <Text style={[ts.field,{minWidth:52}]}>{`${r.n}.`}</Text>
      <Text style={ts.meta}>{r.given?`İşaretlediğin: ${r.given}`:'Boş bıraktın'}</Text>
      <Text style={[ts.meta,{marginLeft:'auto',color:tc.emeraldBright,fontWeight:'800'}]}>{`Doğru: ${r.correct}`}</Text>
    </View>)}
  </View>;
}

function ResultCard({result,spent=0}){
  const {c:tc,s:ts}=useTheme();
  const total=result.correct+result.wrong+result.blank||1;
  const insight=buildInsight(result,spent);
  return <View style={{gap:12}}>
    <View style={{alignItems:'center',padding:16,borderRadius:22,backgroundColor:tc.plumBright,borderBottomWidth:5,borderBottomColor:tc.plumEdge,gap:2}}>
      <Text style={{color:'#FFFFFF',fontSize:13,fontWeight:'800'}}>NET</Text>
      <Text style={{color:'#FFFFFF',fontSize:44,fontWeight:'900',fontVariant:['tabular-nums']}}>{result.net}</Text>
      <Text style={{color:'#FFFFFF',fontSize:13,fontWeight:'700'}}>{result.correct} doğru · {result.wrong} yanlış · {result.blank} boş{result.unscored>0?` · ${result.unscored} anahtarsız`:''}</Text>
    </View>
    <View style={{gap:8}}>
      {insight&&<View style={{padding:12,borderRadius:16,backgroundColor:tc.lavender,gap:3}}>
        <Text style={ts.field}>Kısa analiz</Text>
        <Text style={ts.meta}>{insight}</Text>
      </View>}
      {result.subjects.map(sub=>{
        const n=sub.correct+sub.wrong+sub.blank||1;
        const subNet=Math.round((sub.correct-sub.wrong/4)*100)/100;
        const pct=Math.round(sub.correct/n*100);
        return <View key={sub.subject} style={{gap:5}}>
          <View style={ts.between}>
            <Text style={ts.field}>{sub.subject}</Text>
            <Text style={[ts.field,{fontVariant:['tabular-nums']}]}>{subNet} net · %{pct}</Text>
          </View>
          <Text style={ts.meta}>{sub.correct} doğru · {sub.wrong} yanlış · {sub.blank} boş</Text>
          <View style={{flexDirection:'row',height:12,borderRadius:6,overflow:'hidden',backgroundColor:tc.badgeTrack}}>
            <View style={{flex:sub.correct,backgroundColor:tc.emeraldBright}}/>
            <View style={{flex:sub.wrong,backgroundColor:tc.rose}}/>
            <View style={{flex:sub.blank,backgroundColor:'transparent'}}/>
          </View>
        </View>;
      })}
    </View>
  </View>;
}

// Bitmiş denemelerin özeti: ortalama, en iyi ve son denemelerin net eğilimi.

// Plus: denemelerin doğru oranı trendi (ham net yerine yüzde; soru sayısı farklı olsa da karşılaştırılır).
// Gerçekten puanlanmış sonuç: soru var ve hiçbir cevabın anahtarı eksik değil. Aksi halde %0 gibi yanıltıcı değerler çıkar.
const isScored=r=>!!r&&(r.correct+r.wrong+r.blank)>0&&!(r.unscored>0);

function ExamTrend({done}){
  const {c:tc,s:ts}=useTheme();
  const rate=r=>{const t=r.correct+r.wrong+r.blank;return t?Math.round(r.correct/t*100):0;};
  const ordered=[...done].filter(e=>isScored(e.result)).sort((a,b)=>(a.finished||0)-(b.finished||0));
  if(!ordered.length)return null;
  const pcts=ordered.map(e=>rate(e.result));
  const last=pcts.slice(-6);
  const avg=Math.round(pcts.reduce((a,b)=>a+b,0)/pcts.length);
  const best=Math.max(...pcts);
  const change=pcts.length>1?pcts[pcts.length-1]-pcts[pcts.length-2]:null;
  return <View style={[ts.card,{gap:10}]}>
    <View style={ts.between}>
      <Text style={ts.field}>Doğru oranı gidişatın</Text>
      {change!==null&&<Text style={[ts.meta,{fontWeight:'800',color:change>=0?tc.emerald:tc.rose}]}>{change>=0?'+':''}{change} puan son denemede</Text>}
    </View>
    <View style={{flexDirection:'row',alignItems:'flex-end',gap:6,height:64}}>
      {last.map((p,i)=><View key={i} style={{flex:1,alignItems:'center',justifyContent:'flex-end',gap:3}}>
        <Text style={[ts.meta,{fontSize:10,fontVariant:['tabular-nums']}]}>%{p}</Text>
        <View style={{width:'100%',height:Math.max(4,Math.round(p*0.4)),borderRadius:6,backgroundColor:i===last.length-1?tc.plumBright:tc.badgeTrack}}/>
      </View>)}
    </View>
    <View style={ts.between}>
      <Text style={ts.meta}>{done.length} deneme</Text>
      <Text style={ts.meta}>Ortalama %{avg}</Text>
      <Text style={ts.meta}>En iyi %{best}</Text>
    </View>
  </View>;
}

// Plus: yalnızca son denemenin sonucu. Soru sayısı denemeden denemeye değiştiği için ham net yerine
// doğru oranı kullanılır; önceki denemeyle fark yüzde puan olarak verilir.
function LastExamCard({done}){
  const {c:tc,s:ts}=useTheme();
  const ordered=[...done].filter(e=>isScored(e.result)).sort((a,b)=>(a.finished||0)-(b.finished||0));
  if(!ordered.length)return null;
  const rate=r=>{const t=r.correct+r.wrong+r.blank;return t?Math.round(r.correct/t*100):0;};
  const last=ordered[ordered.length-1].result;
  const lastTotal=last.correct+last.wrong+last.blank;
  const pct=rate(last);
  const prev=ordered.length>1?ordered[ordered.length-2].result:null;
  const diff=prev?pct-rate(prev):null;
  return <View style={[ts.card,{gap:10}]}>
    <View style={ts.between}>
      <Text style={ts.field}>Son deneme</Text>
      {diff!==null&&<Text style={[ts.meta,{fontWeight:'800',color:diff>=0?tc.emerald:tc.rose}]}>{diff>=0?'+':''}{diff} puan · önceki denemeye göre</Text>}
    </View>
    <View style={{flexDirection:'row',alignItems:'flex-end',gap:10}}>
      <Text style={[ts.field,{fontSize:34,fontVariant:['tabular-nums']}]}>%{pct}</Text>
      <Text style={[ts.meta,{paddingBottom:6}]}>doğru · {last.correct}/{lastTotal} soru (boşlar dahil)</Text>
    </View>
    <View style={{height:10,borderRadius:5,overflow:'hidden',backgroundColor:tc.badgeTrack}}>
      <View style={{width:`${pct}%`,height:10,backgroundColor:tc.emeraldBright}}/>
    </View>
    <Text style={ts.meta}>{last.correct} doğru · {last.wrong} yanlış · {last.blank} boş · net {last.net}</Text>
  </View>;
}

// Saniyelik sayaç yalnızca bu bileşeni yeniden çizer; optik form satırları etkilenmez.
function ExamClock({exam,compact,count,total,onExpire}){
  const {c:tc,s:ts}=useTheme();
  const [now,setNow]=useState(Date.now());
  useEffect(()=>{const id=setInterval(()=>setNow(Date.now()),1000);return ()=>clearInterval(id);},[]);
  const untimed=!exam.minutes;
  const elapsed=exam.started?(now-exam.started)/1000:0;
  const left=untimed?elapsed:exam.minutes*60-elapsed;
  useEffect(()=>{if(!untimed&&left<=0&&onExpire)onExpire();},[untimed,left<=0]);
  const urgent=!untimed&&left<300;
  if(compact)return <View style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:6,paddingHorizontal:8,paddingVertical:6,borderRadius:14,backgroundColor:urgent?tc.roseSoft:tc.lavender}}>
    <Clock3 size={14} color={urgent?tc.rose:tc.plum}/>
    <Text style={[ts.field,{fontVariant:['tabular-nums'],fontSize:15,flex:1}]}>{formatClock(Math.max(0,left))}</Text>
    <Text style={[ts.meta,{fontSize:11,fontVariant:['tabular-nums']}]}>{count}/{total}</Text>
  </View>;
  return <View style={[ts.between,{padding:12,borderRadius:18,backgroundColor:urgent?tc.roseSoft:tc.lavender}]}>
    <View style={ts.row}><Clock3 size={18} color={urgent?tc.rose:tc.plum}/><Text style={[ts.field,{fontVariant:['tabular-nums'],fontSize:20}]}>{formatClock(Math.max(0,left))}</Text></View>
    <Text style={ts.meta}>{count} / {total} işaretli</Text>
  </View>;
}

// Cevap anahtarı PDF'te bir sayfadaysa: düğmeye basınca okuyucuda sayfayı gezip seçersin.
// Kontrol sırasında (canChange=false) sayfa zaten seçiliyse yalnızca "Sayfaya git" gösterilir; yeniden seçtirilmez.
function KeyPageField({page,onPick,onGo,canChange=true}){
  if(page&&!canChange)return <Button title={`Anahtar sayfasına git · Sayfa ${page}`} icon={FileText} primary onPress={onGo}/>;
  return <View style={{gap:8}}>
    <Button title={page?`Cevap anahtarı: Sayfa ${page} · Değiştir`:'Cevap anahtarı sayfasını seç'} icon={FileText} onPress={onPick}/>
    {!!page&&!!onGo&&<Button title="Anahtar sayfasına git" quiet onPress={onGo}/>}
  </View>;
}

export function ExamPanel({plus,onNeedPlus,onGoPage,onPickKeyPage,bookId='',bookTitle='',bookSubject='',bookTag='',embedded=false,maxListHeight=ROW_H*5,onMode,resultsOnly=false}){
  const {c:tc,s:ts}=useTheme();
  const {height:winHeight}=useWindowDimensions();
  // Bu PDF'te devam eden bir deneme varsa ilk çizimden itibaren doğrudan optik formda başla (liste hiç görünmesin).
  const [initialRun]=useState(()=>bookId?listExams().find(e=>e.book_id===bookId&&e.status==='running')||null:null);
  const [view,setView]=useState(initialRun?'run':'list'); // list | create | run | key | result
  const [exams,setExams]=useState(()=>listExams().filter(e=>!bookId||e.book_id===bookId));
  const [current,setCurrent]=useState(initialRun);
  const [answers,setAnswers]=useState(initialRun?.answers||{});
  const [keyRows,setKeyRows]=useState([]);
  const refresh=()=>setExams(listExams().filter(e=>!bookId||e.book_id===bookId));

  // Oluşturma formu
  const [name,setName]=useState(()=>nextExamName());
  const [timed,setTimed]=useState(true);
  const [minutes,setMinutes]=useState('40');
  // Kitabın dersi biliniyorsa (+ Alanı değilse) Ders alanı hazır gelir.
  const defaultSubject=bookSubject&&bookSubject!=='+'?bookSubject:'';
  const defaultTag=defaultSubject?(bookTag||'').trim():'';
  const [examTag,setExamTag]=useState(defaultTag);
  const [keyPage,setKeyPage]=useState('');
  const [newKeyPage,setNewKeyPage]=useState('');
  const [sections,setSections]=useState([{subject:defaultSubject,count:''}]);

  const finishing=useRef(false);
  const untimed=!!current&&!current.minutes;
  const onExpire=()=>{
    if(view==='run'&&current&&!finishing.current){
      finishing.current=true;
      Alert.alert('Süre doldu','Cevaplarını kaydettim. Şimdi cevap anahtarını girip puanlayabilirsin.');
      goKey(current);
    }
  };

  const rows=useMemo(()=>current?current.key:[],[current]);
  // Dersler: ardışık aynı ders grubu olarak
  const subjects=useMemo(()=>{
    const out=[];
    rows.forEach((r,i)=>{
      const name=r.s||'Genel';
      const last=out[out.length-1];
      if(last&&last.name===name)last.end=i+1;else out.push({name,start:i,end:i+1});
    });
    return out;
  },[rows]);
  const [subIdx,setSubIdx]=useState(0);
  const [collapsed,setCollapsed]=useState(false);
  // Okuyucuda çözerken: dar, dikey bir yan panel. Kurulum ve sonuç ekranları normal alt panelde.
  const dock=embedded&&(view==='run'||view==='key');
  useEffect(()=>{if(onMode)onMode(dock?'dock':embedded?'side':'sheet');},[dock,embedded]);
  useEffect(()=>{setSubIdx(0);},[current?.id]);

  function addSection(){setSections(s=>[...s,{subject:'',count:''}]);}
  function create(){
    const mins=Number(minutes);
    const key=[];
    for(const sec of sections){
      const n=Number(sec.count);
      if(!sec.subject.trim()||!n)continue;
      // Denemenin alt kategorisi (tek değer) varsa ders etiketine eklenir: "Matematik › TYT".
      const label=examTag.trim()?`${sec.subject.trim()} › ${examTag.trim()}`:sec.subject.trim();
      for(let i=0;i<Math.min(n,200);i++)key.push({a:'',s:label});
    }
    if(!name.trim()){Alert.alert('Ad gerekli','Denemeye bir ad ver.');return;}
    if(timed&&(!mins||mins<1)){Alert.alert('Süre geçersiz','En az 1 dakika gir ya da süresiz seç.');return;}
    if(!key.length){Alert.alert('Soru yok','En az bir ders ve soru sayısı ekle.');return;}
    Keyboard.dismiss();haptic.success();
    const id=createExam({name:name.trim(),minutes:timed?mins:0,key,bookId});
    if(newKeyPage)setExamKeyPage(id,newKeyPage);
    setNewKeyPage('');
    setName(nextExamName());setExamTag(defaultTag);setSections([{subject:defaultSubject,count:''}]);
    refresh();
    open(getExam(id));
  }

  function open(exam){
    finishing.current=false;
    setCurrent(exam);setAnswers(exam.answers||{});
    if(exam.status==='done')setView('result');
    else if(exam.status==='running')setView('run');
    else setView('ready');
  }
  function begin(){
    startExam(current.id);
    const exam=getExam(current.id);
    finishing.current=false;
    setCurrent(exam);setView('run');
  }
  function pick(i,v){
    const next={...answers,[i]:v};
    if(!v)delete next[i];
    setAnswers(next);
    saveExamAnswers(current.id,next);
  }
  function goKey(exam){
    saveExamAnswers(exam.id,answers);
    const fresh=getExam(exam.id);
    setCurrent(fresh);setKeyRows(fresh.key.map(k=>k.a||''));setView('key');
    // Kayıtlı anahtar sayfası varsa okuyucu doğrudan oraya gider.
    const saved=examKeyPage(fresh.id);
    setKeyPage(saved?String(saved):'');
    if(saved&&onGoPage)onGoPage(Number(saved));
  }
  function changeKeyPage(v){
    setKeyPage(v);
    if(current)setExamKeyPage(current.id,v);
  }
  // Okuyucuda sayfayı seçtirir (panel gizlenir, seçince geri gelir).
  function pickKeyPageInReader(done){
    if(onPickKeyPage)onPickKeyPage(p=>done(String(p)));
  }
  function goKeyPage(){
    const n=Number(keyPage);
    if(n>0&&onGoPage)onGoPage(n);
  }
  function pickKey(i,v){
    const next=[...keyRows];next[i]=v;setKeyRows(next);
    saveExamKey(current.id,current.key.map((k,idx)=>({...k,a:next[idx]||''})));
  }
  function score(){
    const missing=keyRows.filter(v=>!v).length;
    const run=()=>{
      saveExamKey(current.id,current.key.map((k,idx)=>({...k,a:keyRows[idx]||''})));
      finishExam(current.id);
      const done=getExam(current.id);
      refresh();setCurrent(done);setView('result');haptic.success();
    };
    if(missing){
      Alert.alert('Anahtar eksik',`${missing} sorunun doğru cevabı girilmedi. Bunları işaretlediysen doğru/yanlış sayılamaz, net hesabına girmez; boş bıraktıysan boş sayılır. Yine de puanla?`,
        [{text:'Vazgeç',style:'cancel'},{text:'Puanla',onPress:run}]);
    }else run();
  }
  function remove(exam){
    Alert.alert('Deneme silinsin mi?',exam.name,[{text:'Vazgeç',style:'cancel'},{text:'Sil',style:'destructive',onPress:()=>{deleteExam(exam.id);refresh();if(current?.id===exam.id){setCurrent(null);setView('list');}}}]);
  }
  const back=()=>{Keyboard.dismiss();refresh();setView('list');setCurrent(null);};

  const stats=useMemo(()=>examSubjectStats(),[exams]);

  if(view==='create')return <Frame view={view} embedded={embedded} scroll={true} maxHeight={maxListHeight}>
    <Button title="Geri" icon={ChevronLeft} quiet onPress={back}/>
    <TextInput style={ts.input} accessibilityLabel="Deneme adı" placeholder="Ad (örn. TYT Deneme 3, Mat. branş testi)" placeholderTextColor={tc.muted}
      value={name} onChangeText={setName} maxLength={40}/>
    {!!bookId&&<Text style={ts.meta}>Bu deneme açık PDF'e bağlanır. Soruları PDF'ten okuyup optik forma işaretlersin.</Text>}
    <View style={ts.row}>
      <Button title="Süreli" selected={timed} icon={Clock3} onPress={()=>setTimed(true)}/>
      <Button title="Süresiz" selected={!timed} onPress={()=>setTimed(false)}/>
    </View>
    <CollapsibleReveal open={timed} contentStyle={ts.row}>
      <TextInput style={[ts.input,{width:90,textAlign:'center'}]} accessibilityLabel="Süre, dakika" keyboardType="number-pad" maxLength={3}
        value={minutes} onChangeText={v=>setMinutes(v.replace(/\D/g,''))}/>
      <Text style={ts.meta}>dakika</Text>
    </CollapsibleReveal>
    <Text style={ts.field}>Konu / Etiket (ops.)</Text>
    <TextInput style={ts.input} accessibilityLabel="Konu veya etiket" placeholder="örn. TYT, Problemler" placeholderTextColor={tc.muted}
      value={examTag} onChangeText={setExamTag} maxLength={24}/>
    {!!bookId&&!!onPickKeyPage&&<>
      <Text style={ts.field}>Cevap anahtarı sayfası (ops.)</Text>
      <KeyPageField page={newKeyPage} onPick={()=>pickKeyPageInReader(setNewKeyPage)} onGo={()=>{const n=Number(newKeyPage);if(n>0&&onGoPage)onGoPage(n);}}/>
    </>}
    <Text style={ts.field}>Dersler ve soru sayıları</Text>
    {sections.map((sec,i)=><View key={i} style={ts.row}>
      <TextInput style={[ts.input,{flex:1,minWidth:130}]} accessibilityLabel="Ders adı" placeholder="Ders" placeholderTextColor={tc.muted}
        value={sec.subject} onChangeText={v=>setSections(s=>s.map((x,j)=>j===i?{...x,subject:v}:x))} maxLength={24}/>
      <TextInput style={[ts.input,{width:76,textAlign:'center'}]} accessibilityLabel="Soru sayısı" keyboardType="number-pad" maxLength={3} placeholder="Soru" placeholderTextColor={tc.muted}
        value={sec.count} onChangeText={v=>setSections(s=>s.map((x,j)=>j===i?{...x,count:v.replace(/\D/g,'')}:x))}/>
      {sections.length>1&&<Button title="" icon={Trash2} quiet onPress={()=>setSections(s=>s.filter((_,j)=>j!==i))}/>}
    </View>)}
    <Button title="Ders ekle" icon={Plus} onPress={addSection}/>
    <Button title="Denemeyi oluştur" icon={Check} primary onPress={create}/>
  </Frame>;

  if(view==='ready'&&current)return <Frame view={view} embedded={embedded} scroll={true} maxHeight={maxListHeight}>
    <Button title="Geri" icon={ChevronLeft} quiet onPress={back}/>
    <Text style={ts.title}>{current.name}</Text>
    <Text style={ts.meta}>{current.key.length} soru · {current.minutes?`${current.minutes} dakika`:'süresiz'}</Text>
    <Text style={ts.bodyText}>{current.minutes?'Başlatınca süre işlemeye başlar. Cevaplarını optik formda işaretlersin, süre bitince cevap anahtarını girip puanlarsın.':'Başlatınca kronometre çalışır. Cevaplarını optik formda işaretlersin, bitirince cevap anahtarını girip puanlarsın.'}</Text>
    <Button title="Sınavı başlat" icon={ArrowRight} primary size="large" onPress={begin}/>
  </Frame>;

  if(dock&&view==='run'&&current)return <View style={{gap:8}}>
    <ExamClock compact exam={current} count={Object.keys(answers).length} total={current.key.length} onExpire={onExpire}/>
    <SubjectSheet compact rows={rows} values={answers} onPick={pick} embedded subjects={subjects} active={subIdx} onActive={setSubIdx} maxListHeight={maxListHeight}/>
    <Button title="Bitir" icon={Check} primary onPress={()=>Alert.alert('Sınav bitsin mi?','Cevap anahtarı girişine geçeceksin.',[{text:'Devam et',style:'cancel'},{text:'Bitir',onPress:()=>{finishing.current=true;goKey(current);}}])}/>
  </View>;

  if(dock&&view==='key'&&current)return <View style={{gap:8}}>
    <Text style={[ts.field,{textAlign:'center'}]}>Doğru cevaplar</Text>
    {!!bookId&&!!onPickKeyPage&&<KeyPageField page={keyPage} canChange={false} onPick={()=>pickKeyPageInReader(changeKeyPage)} onGo={goKeyPage}/>}
    <SubjectSheet compact rows={rows} values={keyRows} onPick={pickKey} embedded subjects={subjects} active={subIdx} onActive={setSubIdx} maxListHeight={maxListHeight}/>
    <Button title="Puanla" icon={Trophy} primary onPress={score}/>
  </View>;

  if(view==='run'&&current)return <Frame view={view} embedded={embedded} scroll={false}>
    <ExamClock exam={current} count={Object.keys(answers).length} total={current.key.length} onExpire={onExpire}/>
    <View style={{flexDirection:'row',justifyContent:'flex-end'}}>
      <Pressable accessibilityRole="button" accessibilityLabel={collapsed?'Optik formu aç':'Optik formu küçült'} onPress={()=>{haptic.tap();setCollapsed(v=>!v);}}
        style={({pressed})=>[{flexDirection:'row',alignItems:'center',gap:4,paddingHorizontal:10,paddingVertical:6,borderRadius:12,backgroundColor:tc.lavender},pressed&&ts.pressed]}>
        {collapsed?<ChevronUp size={16} color={tc.plum}/>:<ChevronDown size={16} color={tc.plum}/>}
        <Text style={[ts.meta,{fontWeight:'800',color:tc.plum}]}>{collapsed?'Aç':'Küçült'}</Text>
      </Pressable>
    </View>
    <CollapsibleReveal open={!collapsed}>
      <SubjectSheet rows={rows} values={answers} onPick={pick} embedded={embedded} subjects={subjects} active={subIdx} onActive={setSubIdx} maxListHeight={maxListHeight}/>
    </CollapsibleReveal>
    <Button title="Sınavı bitir" icon={Check} primary onPress={()=>Alert.alert('Sınav bitsin mi?','Cevap anahtarı girişine geçeceksin.',[{text:'Devam et',style:'cancel'},{text:'Bitir',onPress:()=>{finishing.current=true;goKey(current);}}])}/>
  </Frame>;

  if(view==='key'&&current)return <Frame view={view} embedded={embedded} scroll={false}>
    <Text style={ts.title}>Cevap anahtarı</Text>
    <Text style={ts.meta}>Kitapçıktaki doğru cevapları işaretle. Her dokunuş kaydedilir.</Text>
    {!!bookId&&!!onPickKeyPage&&<KeyPageField page={keyPage} canChange={false} onPick={()=>pickKeyPageInReader(changeKeyPage)} onGo={goKeyPage}/>}
    <SubjectSheet rows={rows} values={keyRows} onPick={pickKey} embedded={embedded} subjects={subjects} active={subIdx} onActive={setSubIdx} maxListHeight={maxListHeight}/>
    <Button title="Puanla" icon={Trophy} primary onPress={score}/>
  </Frame>;

  if(view==='result'&&current&&current.result)return <Frame view={view} embedded={embedded} scroll={true} maxHeight={maxListHeight}>
    <Button title="Geri" icon={ChevronLeft} quiet onPress={back}/>
    <Text style={ts.title}>{current.name}</Text>
    <ResultCard result={current.result} spent={current.spent||0}/>
    <Text style={ts.meta}>Süre: {formatClock((current.spent||0)/1000)}{current.minutes?` / ${current.minutes} dk`:''}</Text>
    <QuestionReview answerKey={current.key} answers={current.answers}/>
  </Frame>;

  // Liste
  const ListBox=embedded?View:ScrollView;
  const done=exams.filter(e=>e.status==='done');
  const shown=resultsOnly?done:exams;
  // Gömülü panelde liste kaydırılabilir ve ekran yüksekliğine sığar; alt kenardan taşmaz.
  return <Frame view={view} embedded={embedded} scroll={true} maxHeight={Math.round(winHeight*0.6)}>
    {!resultsOnly&&<Button title="Yeni deneme" icon={Plus} primary onPress={()=>setView('create')}/>}
    {done.length>0&&plus&&<LastExamCard done={done}/>}
    {done.length>0&&plus&&<ExamTrend done={done}/>}
    {resultsOnly&&shown.length===0&&<View style={{alignItems:'center',gap:10,paddingVertical:14}}>
      <View style={{width:56,height:56,borderRadius:20,backgroundColor:tc.lavender,alignItems:'center',justifyContent:'center'}}><Trophy size={26} color={tc.plum}/></View>
      <Text style={[ts.field,{textAlign:'center'}]}>Henüz sonuç yok</Text>
      <Text style={[ts.meta,{textAlign:'center'}]}>Denemeyi PDF'in içinden başlat: okuyucuda Araçlar'dan "Denemeye bağla" de. Bitirdiğin denemelerin netleri burada görünür.</Text>
    </View>}
    {!resultsOnly&&exams.length===0&&<View style={{alignItems:'center',gap:10,paddingVertical:14}}>
      <View style={{width:56,height:56,borderRadius:20,backgroundColor:tc.lavender,alignItems:'center',justifyContent:'center'}}><Trophy size={26} color={tc.plum}/></View>
      <Text style={[ts.field,{textAlign:'center'}]}>Henüz deneme yok</Text>
      <Text style={[ts.meta,{textAlign:'center'}]}>Süreli ya da süresiz bir deneme oluştur, optik formda işaretle, anahtarı girince netini gör. PDF'ten çözmek için okuyucuda Araçlar'dan "Denemeye bağla" de.</Text>
    </View>}
    <ListBox style={embedded?{gap:10}:{maxHeight:300,flexGrow:0}} contentContainerStyle={{gap:10}} nestedScrollEnabled>
      {shown.map(e=><Pressable key={e.id} accessibilityRole="button" onPress={()=>open(e)} onLongPress={()=>remove(e)}
        style={({pressed})=>[{flexDirection:'row',alignItems:'center',gap:12,padding:12,borderRadius:20,backgroundColor:tc.paper,borderWidth:1.5,borderColor:tc.line,borderBottomWidth:5,borderBottomColor:tc.edge},pressed&&ts.pressed]}>
        <View style={{width:44,height:44,borderRadius:15,backgroundColor:e.status==='done'?tc.emeraldBright:tc.lavender,alignItems:'center',justifyContent:'center'}}>
          {e.status==='done'?<Text style={{color:'#FFFFFF',fontWeight:'900'}}>{isScored(e.result)?e.result.net:'—'}</Text>:<Clock3 size={20} color={tc.plum}/>}
        </View>
        <View style={{flex:1,minWidth:0,gap:2}}>
          <Text numberOfLines={1} style={ts.field}>{e.name}</Text>
          <Text numberOfLines={1} style={ts.meta}>{e.key.length} soru · {e.minutes?`${e.minutes} dk`:'süresiz'}{e.book_id?' · PDF\'e bağlı':''} · {e.status==='done'?'Tamamlandı':e.status==='running'?'Devam ediyor':'Hazır'}</Text>
        </View>
        <ArrowRight size={18} color={tc.muted}/>
      </Pressable>)}
    </ListBox>
    {done.length>0&&(plus?<View style={[ts.card,{gap:10}]}>
      <Text style={ts.field}>Ders bazlı performans</Text>
      {stats.map(sub=>{
        const n=sub.correct+sub.wrong+sub.blank||1;
        const pct=Math.round(sub.correct/n*100);
        return <View key={sub.subject} style={{gap:5}}>
          <View style={ts.between}><Text style={ts.bodyText}>{sub.subject}</Text><Text style={ts.meta}>%{pct} doğru · {sub.exams} deneme</Text></View>
          <Text style={ts.meta}>{sub.correct} doğru · {sub.wrong} yanlış · {sub.blank} boş</Text>
          <View style={{height:10,borderRadius:5,overflow:'hidden',backgroundColor:tc.badgeTrack}}><View style={{width:`${pct}%`,height:10,backgroundColor:tc.emeraldBright}}/></View>
        </View>;
      })}
    </View>:<Pressable accessibilityRole="button" onPress={onNeedPlus} style={[ts.card,{flexDirection:'row',alignItems:'center',gap:10}]}>
      <Lock size={18} color={tc.plum}/>
      <View style={{flex:1}}><Text style={ts.field}>Ders bazlı istatistik</Text><Text style={ts.meta}>Hangi derste güçlendiğini DersPDF Plus ile gör.</Text></View>
    </Pressable>)}
    {exams.length>0&&<Text style={ts.meta}>Silmek için bir denemeye uzun bas.</Text>}
  </Frame>;
}
