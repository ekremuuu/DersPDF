import {recordCrash} from './diagnostics';
import React,{startTransition,useCallback,useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react';
import { Alert, Animated, AppState, Linking, BackHandler, Easing, Keyboard, PanResponder, Platform, Pressable, ScrollView, StatusBar, StyleSheet, Switch, Text, TextInput, View, useWindowDimensions, Vibration } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';
import { loadReaderHtml,readPdfChunk,cacheThumbnail,missingThumbnails } from './reader-source';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import * as Picker from 'expo-document-picker';
import { useQrShare } from './local-share';
import { TransferProgress } from './book-transfer';
import QRCode from 'react-native-qrcode-svg';
import { PDFDocument, StandardFonts, degrees, rgb } from 'pdf-lib';
import {
  addQuestion, bookmarksFor, cancelSession, checkpoint, checkpointAt, creditSession, extendSession, fileFor, openQuestions, toggleBookmark,
  assertShareable, markBookUsed, readerState, restoreBookFile, saveInkRaw, savePage, saveRotations, saveSettings, solveQuestion, startSession,
  logDuriEvent, addReviewTopic, activeReviewCount, listReviews, runningExamForBook
} from './store';
import { scheduleReview } from './notify';
import { Button, CollapsibleReveal, Cover, EntryMotion, LiquidGlass, SurfaceWash, c, haptic, s, useMotionEnabled, useTheme } from './ui';
import { DragSlider, DuriLoading, DuriSpeech, InkPreviewCard, VisualColorPicker } from './reader-widgets';
import { duriLine, nextDuriVariant, rollEasterEgg } from './duri-dialogue';
import {
  HIGHLIGHT_COLORS, PEN_COLORS, SHAPE_COLORS, STROKE_STYLES,
  countAnnotations, exportAnnotatedPdf, normalizeAnnotations
} from './preview-model';
import { ExamPanel } from './exam-panel';
import { Scratchpad } from './scratchpad';
import { NoteModal, SidebarDrawer, TextBoxModal } from './PreviewSheets';
import { READER_TOUR_SETTING, READER_TOUR_VERSION, ReaderTourOffer, ReaderTourOverlay, readerTourSteps } from './reader-tour';
import {
  ArrowLeft, ArrowUpRight, Bell, Bluetooth, Check, ChevronDown, ChevronLeft, ChevronRight,
  Circle, Clipboard, Columns2, Copy, Eraser, File as FileIcon, FileWarning, Highlighter,
  Compass, Grip, Hand, HelpCircle, LayoutGrid, Lasso, Minus, MousePointer, Move, Palette, PanelLeft, Pause, PenLine, PenTool, Pin, Play, QrCode, Trophy, Redo2,
  RotateCcw, RotateCw, Bookmark, Save, Scan, Share2, Shapes, SlidersHorizontal,
  Square, Strikethrough, Timer, Trash2, Type, Underline, Undo2, Wand2,
  X, ZoomIn, ZoomOut, Crop, NotebookPen, Repeat, Moon, Sun, History
} from 'lucide-react-native';

const INK_ACTION_SIZE=44;
const INK_TRAY_WIDE_WIDTH=636;
const INK_TRAY_ROW_GAP=4;
const INK_TRAY_PADDING=4;

function formatClock(sec){
  const h=Math.floor(sec/3600),m=Math.floor((sec%3600)/60),ss=sec%60;
  const pad=n=>String(n).padStart(2,'0');
  return h>0?`${h}:${pad(m)}:${pad(ss)}`:`${pad(m)}:${pad(ss)}`;
}

function chooseDuriLine(kind){
  // Okuyucuda daha da nadir: boşta kalma sorusunda ve mola dönüşlerinde gizli sürpriz çıkabilir.
  const egg=['idleCheck','pausedReturn','stillHere','timerReturn','welcomeBack'].includes(kind)?rollEasterEgg(0.01):null;
  return egg||duriLine(kind,nextDuriVariant(kind));
}

const sliderAccent=hex=>(!hex||hex==='transparent'||hex.toLowerCase()==='#1f1b24')?c.apricot:hex;

function ColorGrid({colors,selected,onSelect}){
  return <View style={r.colorGrid}>
    {colors.map(({hex,label})=><Pressable key={hex} accessibilityRole="button" accessibilityLabel={label}
      accessibilityState={{selected:selected===hex}} onPress={()=>onSelect(hex)}
      style={[r.swatchOuter,selected===hex&&r.swatchActive]}>
      <View style={[r.swatchDot,{backgroundColor:hex==='transparent'?'#FFFFFF':hex,borderStyle:hex==='transparent'?'dashed':'solid'}]}/>
    </Pressable>)}
  </View>;
}

function DraggableOverlay({children,preferredPosition,width,bounds,defaultPoint,onPositionChange,zIndex=38}){
  const position=useRef(new Animated.ValueXY()).current;
  const frame=useRef({height:0,origin:null});
  const limits=useRef(null);
  limits.current={...bounds,width};

  function clamp(point){
    const {left,top,right,bottom,width:panelWidth}=limits.current;
    return {
      x:Math.max(left,Math.min(right-panelWidth,point.x)),
      y:Math.max(top,Math.min(bottom-frame.current.height,point.y)),
    };
  }

  function reposition(height){
    frame.current.height=height;
    const point=preferredPosition.current||defaultPoint||{x:bounds.right-width,y:bounds.top+100};
    position.setValue(clamp(point));
  }

  useLayoutEffect(()=>{reposition(frame.current.height);},[bounds.left,bounds.right,bounds.top,bounds.bottom,width,defaultPoint?.x,defaultPoint?.y]);

  const drag=useMemo(()=>PanResponder.create({
    onStartShouldSetPanResponder:()=>true,
    onPanResponderGrant:()=>{
      position.stopAnimation(point=>{frame.current.origin=point;});
    },
    onPanResponderMove:(_event,{dx,dy})=>{
      const start=frame.current.origin;
      if(start)position.setValue(clamp({x:start.x+dx,y:start.y+dy}));
    },
    onPanResponderRelease:(_event,{dx,dy})=>{
      const start=frame.current.origin;
      if(!start)return;
      const point=clamp({x:start.x+dx,y:start.y+dy});
      preferredPosition.current=point;
      onPositionChange?.(point);
      position.setValue(point);
      frame.current.origin=null;
    },
    onPanResponderTerminate:()=>{
      position.stopAnimation(point=>{preferredPosition.current=clamp(point);});
      frame.current.origin=null;
    },
  }),[position,preferredPosition,onPositionChange]);

  return <Animated.View onLayout={({nativeEvent})=>reposition(nativeEvent.layout.height)}
    style={[r.movableInkPanel,{zIndex,width,transform:position.getTranslateTransform()}]}>
    {children(drag.panHandlers)}
  </Animated.View>;
}

function MovableInkPanel({children,title,onClose,maxHeight,...dragProps}){
  return <DraggableOverlay {...dragProps}>{handlers=><LiquidGlass enter="fade" style={[r.popCard,r.inkPopover,{maxHeight,minWidth:0}]}>
      <View style={r.panelHeading}>
        <View {...handlers} style={r.gripArea}>
          <Grip size={17} color="#E0C9EF"/>
          <Text numberOfLines={1} style={r.popTitle}>{title}</Text>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Paneli kapat" onPress={onClose} style={r.popClose}>
          <X size={15} color="#FAF5FF"/>
        </Pressable>
      </View>
      {children}
    </LiquidGlass>}</DraggableOverlay>;
}

function ReaderToolRow({icon:Icon,title,description,selected,onPress,targetRef}){
  return <Pressable ref={targetRef} collapsable={false} accessibilityRole="button" accessibilityLabel={title} accessibilityHint={description}
    accessibilityState={{selected}} onPress={onPress}
    style={({pressed})=>[r.toolMenuItem,selected&&r.shapeTileActive,pressed&&r.pressed]}>
    <View style={r.toolMenuIcon}><Icon size={18} color={selected?c.apricot:'#F5E8FF'}/></View>
    <View style={r.toolMenuText}><Text style={r.popLabel}>{title}</Text><Text style={r.popMeta}>{description}</Text></View>
    <ChevronRight size={15} color="#D8C7E6"/>
  </Pressable>;
}

function ReaderToolTile({icon:Icon,title,description,selected,onPress,targetRef}){
  return <Pressable ref={targetRef} collapsable={false} accessibilityRole="button" accessibilityLabel={title} accessibilityHint={description}
    accessibilityState={{selected}} onPress={onPress}
    style={({pressed})=>[r.toolTile,selected&&r.shapeTileActive,pressed&&r.pressed]}>
    <Icon size={19} color={selected?c.apricot:'#F5E8FF'}/>
    <Text numberOfLines={2} style={r.toolTileLabel}>{title}</Text>
  </Pressable>;
}

// Her saniye tüm okuyucuyu yeniden çizmemek için sayaç metinleri kendi durumunu tutar.
function LiveClock({subs,valueRef,style,render}){
  const [v,setV]=useState(valueRef.current);
  useEffect(()=>{
    const fn=x=>setV(x);
    subs.current.add(fn);setV(valueRef.current);
    return ()=>{subs.current.delete(fn);};
  },[]);
  return <Text style={style}>{render?render(v):formatClock(v)}</Text>;
}

function ExamChip({exam,onPress,style,textStyle,color}){
  const [now,setNow]=useState(Date.now());
  useEffect(()=>{const id=setInterval(()=>setNow(Date.now()),1000);return ()=>clearInterval(id);},[]);
  const untimed=!exam.minutes;
  const sec=untimed?(now-exam.started)/1000:exam.minutes*60-(now-exam.started)/1000;
  const label=!untimed&&sec<=0?'Süre doldu':formatClock(Math.max(0,Math.floor(sec)));
  return <Pressable accessibilityRole="button" accessibilityLabel="Optik formu aç" onPress={onPress} style={style}>
    <Trophy size={14} color={color}/><Text style={textStyle}>{label}</Text>
  </Pressable>;
}

export default function Reader({book,back,returningFromDuriBreak,onDuriReturn,plusActive=false,questionFocus=null,onQuestionStep,onQuestionSolved,settings={idleMinutes:5,responseSeconds:10,idleCheckEnabled:true,pencilQuickToggle:true}}){
  const {c:rc}=useTheme();
  const inkPageStr=useRef({}),pageSaveTimer=useRef(null),pageRef=useRef(0);
  const web=useRef(null), initial=useRef(null), annotationsRef=useRef({v:2,pages:{}}), rotationsRef=useRef({}), timer=useRef(null);
  const pdfSession=useRef(null),recoveries=useRef(0),recoveryResetTimer=useRef(null);
  const thumbCache=useRef(new Map()),thumbFlush=useRef(null);
  const generation=useRef(0),leaving=useRef(false);
  const pendingTools=useRef(null);
  const pillTimer=useRef(null), autoTimer=useRef(null), savedTimer=useRef(null), modeToastTimer=useRef(null);
  const prevDrawToolRef=useRef('pen');
  const prevToolBeforeTextRef=useRef('select');

  const [webKey,setWebKey]=useState(0),[source,setSource]=useState(null),[page,setPage]=useState(0),[total,setTotal]=useState(0);
  const [pagePainted,setPagePainted]=useState(false);
  const [error,setError]=useState('');
  const [missingFile,setMissingFile]=useState(false);
  const [loadAttempt,setLoadAttempt]=useState(0);
  const [choosingPdf,setChoosingPdf]=useState(false);
  const [tools,setTools]=useState(false),[markupOpen,setMarkupOpen]=useState(false);
  const [activeTool,setActiveTool]=useState('select');
  const [fingerDraw,setFingerDraw]=useState(()=>settings.readerFingerDraw!==false);
  const [openDropdown,setOpenDropdown]=useState(null);
  const [customColor,setCustomColor]=useState(false);
  const [customColors,setCustomColors]=useState(()=>Array.isArray(settings.readerCustomColors)?settings.readerCustomColors:[]);
  const [jumpDraft,setJumpDraft]=useState('');
  const [keyboardInset,setKeyboardInset]=useState(0);

  // Tool settings remembered across pages
  // Kalem ayarları ayarlar tablosunda saklanır; kitap ve uygulama değişince aynı kalır.
  const [toolProps,setToolProps]=useState(()=>({
    penColor:'#ac315d',penThickness:2.8,penOpacity:1,penStyle:'solid',
    hiColor:'#facc15',hiThickness:14,hiOpacity:0.36,
    shapeStroke:'#6b21a8',shapeFill:'transparent',shapeThickness:2.5,shapeOpacity:1,shapeStyle:'solid',
    eraserSize:20,
    ...(settings.readerToolProps&&typeof settings.readerToolProps==='object'?settings.readerToolProps:{})
  }));
  const toolSaveTimer=useRef(null);
  const [bookmarks,setBookmarks]=useState(()=>bookmarksFor(book.id));
  const [duriDismissed,setDuriDismissed]=useState(null);

  // View, sidebar, search, info
  const [viewMode,setViewMode]=useState('continuous');
  const [fitMode,setFitMode]=useState('fit-width');
  const [zoom,setZoom]=useState(1);
  const zoomRef=useRef(1);
  const [sidebarOpen,setSidebarOpen]=useState(false);
  const [sidebarTab,setSidebarTab]=useState('thumbs');
  const [thumbs,setThumbs]=useState({});
  const [docInfo,setDocInfo]=useState(null);
  const [searchQuery,setSearchQuery]=useState('');
  const [searchResults,setSearchResults]=useState(null);

  // Annotation editing modals & selection state
  const [canUndo,setCanUndo]=useState(false),[canRedo,setCanRedo]=useState(false);
  const [selectedInfo,setSelectedInfo]=useState({page:0,item:null});
  const [hasClipboard,setHasClipboard]=useState(false);
  const [textSel,setTextSel]=useState(null);
  const [sketchCandidate,setSketchCandidate]=useState(null);
  const [editingText,setEditingText]=useState(null);
  const [editingNote,setEditingNote]=useState(null);
  const [savedToast,setSavedToast]=useState(false);
  const [modeToast,setModeToast]=useState(null);
  const [questionToast,setQuestionToast]=useState(false);
  const [pendingSolve,setPendingSolve]=useState(null);
  const [attemptInfo,setAttemptInfo]=useState(null);
  const [cropInfo,setCropInfo]=useState(null);
  const [cropBusy,setCropBusy]=useState(false);
  const cropWithInk=useRef(true);
  const [pageTone,setPageTone]=useState(()=>settings.readerPageTone||'normal');
  const [qrLink,setQrLink]=useState(null);
  const [examOpen,setExamOpen]=useState(false);
  const [runningExam,setRunningExam]=useState(()=>runningExamForBook(book.id));
  // Panel bir kez açılınca hep bağlı kalır (gizlenir): böylece kaydırma konumu ve adım korunur.
  const [examMounted,setExamMounted]=useState(false);
  const motion=useMotionEnabled();
  const [scratchOpen,setScratchOpen]=useState(false);
  const [scratchMounted,setScratchMounted]=useState(false);
  const [scratchSize,setScratchSize]=useState({w:330,h:270});
  const scratchPos=useRef(null);
  const scratchAnim=useRef(new Animated.Value(0)).current;
  useEffect(()=>{
    if(!motion){
      scratchAnim.setValue(scratchOpen?1:0);
      if(!scratchOpen)setScratchMounted(false);
      return;
    }
    if(scratchOpen){
      Animated.spring(scratchAnim,{toValue:1,damping:22,stiffness:260,mass:0.8,useNativeDriver:true}).start();
    }else if(scratchMounted){
      Animated.timing(scratchAnim,{toValue:0,duration:150,easing:Easing.inOut(Easing.quad),useNativeDriver:true})
        .start(({finished})=>{if(finished)setScratchMounted(false);});
    }
  },[scratchOpen,scratchMounted,motion,scratchAnim]);
  function toggleScratch(){setScratchMounted(true);setScratchOpen(v=>!v);}
  const [examMode,setExamMode]=useState('side'); // 'dock': dar yan optik, 'side': geniş yan panel (oluştur/liste/sonuç), 'sheet': alt panel
  const examAnim=useRef(new Animated.Value(0)).current;
  useEffect(()=>{
    Animated.spring(examAnim,{toValue:examOpen?1:0,damping:22,stiffness:260,mass:0.8,useNativeDriver:true}).start();
  },[examOpen]);
  function openExam(){
    // Devam eden deneme varsa ilk karede yan panel (dock) seçili olsun; alt panel hiç görünmesin.
    setExamMode(runningExamForBook(book.id)?'dock':'side');
    setExamMounted(true);setExamOpen(true);
  }
  function closeExam(){setExamOpen(false);setRunningExam(runningExamForBook(book.id));}
  // Cevap anahtarı sayfasını okuyucuda seçtirir: deneme paneli gizlenir, üstte net bir seçim çubuğu çıkar.
  const [keyPick,setKeyPick]=useState(null);
  const isNotebook=book.kind==='notebook';
  function startKeyPagePick(done){
    setKeyPick({done});
    setExamOpen(false);
    setTools(true);setOpenDropdown(null);
  }
  function finishKeyPagePick(choose){
    const pick=keyPick;
    setKeyPick(null);
    setExamOpen(true);
    if(choose&&pick&&page>0)pick.done(page);
  }
  const [infoToast,setInfoToast]=useState('');
  const infoToastTimer=useRef(null);
  function showInfo(text){
    setInfoToast(text);clearTimeout(infoToastTimer.current);
    infoToastTimer.current=setTimeout(()=>setInfoToast(''),2200);
  }

  // Takıldım düğmesi: 4 sn dokunulmazsa yarı saydam olur, dokunuşla geri gelir. Konumu kalıcı saklanır.
  const questionFabWidth=124;
  const questionFabPosition=useRef(settings.readerQuestionFabPosition||null);
  const saveQuestionFabPosition=useCallback(point=>saveSettings({readerQuestionFabPosition:point}),[]);
  const [questionFabFaded,setQuestionFabFaded]=useState(false);
  const questionFabOpacity=useRef(new Animated.Value(1)).current;
  const questionFabIdle=useRef(null);
  function wakeQuestionFab(){
    setQuestionFabFaded(false);
    clearTimeout(questionFabIdle.current);
    questionFabIdle.current=setTimeout(()=>setQuestionFabFaded(true),4000);
  }
  useEffect(()=>{wakeQuestionFab();return ()=>clearTimeout(questionFabIdle.current);},[]);
  useEffect(()=>{
    // İşaretleme modu açıkken düğme hiç solmaz.
    if(activeTool==='stuck'){clearTimeout(questionFabIdle.current);setQuestionFabFaded(false);}
    else wakeQuestionFab();
  },[activeTool]);
  useEffect(()=>{
    Animated.timing(questionFabOpacity,{toValue:questionFabFaded&&activeTool!=='stuck'?0.38:1,duration:360,useNativeDriver:true}).start();
  },[questionFabFaded,activeTool]);
  const questionToastTimer=useRef(null);
  const focusedQuestion=questionFocus?questionFocus.list[questionFocus.index]:null;

  // Duri okuyucu turu: ana ekran turundan ayrı ayarda saklanır
  const [tourSeen,setTourSeen]=useState(()=>settings[READER_TOUR_SETTING]===READER_TOUR_VERSION);
  const [tourOffer,setTourOffer]=useState(false);
  const [tour,setTour]=useState(null);
  const tourRefs=useRef({}).current;
  const tref=name=>el=>{tourRefs[name]=el;};

  // Study timer state
  const secondsRef=useRef(0),clockSubs=useRef(new Set());
  const setSeconds=useCallback(v=>{secondsRef.current=v;clockSubs.current.forEach(fn=>fn(v));},[]);
  const inkSaveTimer=useRef(null),lastCheckpointRef=useRef(0);
  const [running,setRunning]=useState(false),[pauseReason,setPauseReason]=useState(null);
  const paused=!!pauseReason;
  const [general,setGeneral]=useState(false);
  const [timerPinned,setTimerPinned]=useState(()=>settings.readerTimerPinned===true);
  const [showDeviceClock,setShowDeviceClock]=useState(()=>settings.readerDeviceClock===true);
  const [deviceTime,setDeviceTime]=useState(()=>new Date());
  const [alarmMinutes,setAlarmMinutes]=useState(()=>settings.readerAlarmMinutes||0);
  const [alarmDraft,setAlarmDraft]=useState(()=>settings.readerAlarmMinutes?String(settings.readerAlarmMinutes):'');
  const [alarmAutoPause,setAlarmAutoPause]=useState(()=>settings.readerAlarmAutoPause!==false);
  const [alarmTarget,setAlarmTarget]=useState(()=>alarmMinutes?alarmMinutes*60:null);
  const [alarmReached,setAlarmReached]=useState(false);
  const [timerDetails,setTimerDetails]=useState(false);
  const alarmConfig=useRef({minutes:alarmMinutes,autoPause:alarmAutoPause,target:alarmTarget});
  const [idlePrompt,setIdlePrompt]=useState(null),[pendingIdleMs,setPendingIdleMs]=useState(0),[idleCredited,setIdleCredited]=useState(false);
  const idleCreditPending=useRef(0);
  const idleSegmentRef=useRef(null);
  const [autoBanner,setAutoBanner]=useState(false);
  const [duriCheckLine,setDuriCheckLine]=useState('');
  const [duriPause,setDuriPause]=useState(null);
  const [duriAutoLine,setDuriAutoLine]=useState('');
  const [duriReturnLine,setDuriReturnLine]=useState('');
  const duriReturnTimer=useRef(null);
  const duriBreakPending=useRef(returningFromDuriBreak);
  const backgroundBreakPending=useRef(false);
  const sawPausedReturn=useRef(false);

  // Share state
  const shareRequest=useRef(null);
  const [sharing,setSharing]=useState(false),[marked,setMarked]=useState(true),[busy,setBusy]=useState(false);
  const qrShare=useQrShare();
  const link=qrShare.link;
  const [shareProgress,setShareProgress]=useState(null);
  const [scrollBadge,setScrollBadge]=useState(false);

  const runningRef=useRef(false), pausedRef=useRef(null), idlePromptRef=useRef(null);
  const lastActivityRef=useRef(Date.now()), accumulatedMsRef=useRef(0);
  const inkStreakRef=useRef(null), autoSuppressUntil=useRef(0);
  const settingsRef=useRef(settings), generalRef=useRef(general), bookRef=useRef(book);
  const questionFocusRef=useRef(questionFocus);
  settingsRef.current=settings; generalRef.current=general; bookRef.current=book; questionFocusRef.current=questionFocus;

  const insets=useSafeAreaInsets();
  const {width,height}=useWindowDimensions();
  const chromeAnim=useRef(new Animated.Value(0)).current;
  const topBarAnim=useRef(new Animated.Value(0)).current;
  const pagePillAnim=useRef(new Animated.Value(0)).current;
  const shareAnim=useRef(new Animated.Value(0)).current;
  const pulseAnim=useRef(new Animated.Value(1)).current;
  const backAction=useRef(null);
  const inkPanelPosition=useRef(null);
  const inkTrayPosition=useRef(null);
  const timerPosition=useRef(settings.readerTimerPosition||null);
  const clockPosition=useRef(settings.readerClockPosition||null);
  const saveTimerPosition=useCallback(point=>saveSettings({readerTimerPosition:point}),[]);
  const saveClockPosition=useCallback(point=>saveSettings({readerClockPosition:point}),[]);
  const pagerSwipe=useRef(null);
  const pagerResponder=useMemo(()=>PanResponder.create({
    onMoveShouldSetPanResponderCapture:(_event,{dx,dy})=>!!pagerSwipe.current&&Math.abs(dx)>12&&Math.abs(dx)>Math.abs(dy)*1.4,
    onPanResponderRelease:(_event,{dx})=>{if(Math.abs(dx)>=32)pagerSwipe.current?.(dx<0?1:-1);},
  }),[]);

  const command=m=>web.current?.injectJavaScript('window.command&&window.command('+JSON.stringify(m)+');true;');
  // Araç çubuğu kapalıyken (ya da kaydırma aracındayken) kalemle sürükleyince sayfa kayar.
  const penPanOn=!markupOpen||activeTool==='pan';
  useEffect(()=>{command({type:'penPan',enabled:penPanOn});},[penPanOn]);

  useEffect(()=>{
    if(!showDeviceClock)return;
    setDeviceTime(new Date());
    const interval=setInterval(()=>setDeviceTime(new Date()),10000);
    return ()=>clearInterval(interval);
  },[showDeviceClock]);

  useEffect(()=>{
    if(Platform.OS!=='ios'||openDropdown!=='jump')return;
    const show=Keyboard.addListener('keyboardWillShow',event=>setKeyboardInset(event.endCoordinates.height));
    const hide=Keyboard.addListener('keyboardWillHide',()=>setKeyboardInset(0));
    return ()=>{show.remove();hide.remove();setKeyboardInset(0);};
  },[openDropdown]);

  function sessionScope(){
    const b=bookRef.current;
    if(generalRef.current)return {subject:'Genel',tag:''};
    return {subject:b.subject,tag:b.tag||''};
  }

  function clearDuriReturn(){
    clearTimeout(duriReturnTimer.current);
    setDuriReturnLine('');
  }

  function showDuriReturn(kind){
    clearTimeout(duriReturnTimer.current);
    setDuriReturnLine(chooseDuriLine(kind));
    duriReturnTimer.current=setTimeout(()=>setDuriReturnLine(''),4000);
  }

  function greetDuriReturn(kind){
    backgroundBreakPending.current=false;
    if(duriBreakPending.current){
      duriBreakPending.current=false;
      onDuriReturn?.();
    }
    showDuriReturn(kind);
  }

  function beginSession(backdateMs=0){
    if(timer.current||!pageRef.current||error||!book.counts)return;
    inkStreakRef.current=null;
    const {subject,tag}=sessionScope();
    const resuming=pausedRef.current||backgroundBreakPending.current||duriBreakPending.current;
    timer.current=startSession(subject,tag,Date.now()-backdateMs,book.id);
    runningRef.current=true;pausedRef.current=null;idlePromptRef.current=null;lastActivityRef.current=Date.now();
    idleCreditPending.current=0;idleSegmentRef.current=null;
    setRunning(true);setPauseReason(null);setIdlePrompt(null);setPendingIdleMs(0);setIdleCredited(false);setAlarmReached(false);
    setSeconds(elapsedAt(Date.now()));
    if(resuming)greetDuriReturn('timerReturn');
  }

  function elapsedMsAt(now){
    const current=timer.current;
    return accumulatedMsRef.current+(current?Math.max(0,now-current.start):0);
  }

  function elapsedAt(now){
    return Math.floor(elapsedMsAt(now)/1000);
  }

  function finishSegment(reason=null,end=idlePromptRef.current!==null?lastActivityRef.current:Date.now()){
    inkStreakRef.current=null;
    if(timer.current){
      checkpointAt(timer.current.id,Math.max(timer.current.start,end));
      accumulatedMsRef.current=elapsedMsAt(end);
      timer.current=null;
    }
    runningRef.current=false;pausedRef.current=reason;idlePromptRef.current=null;
    setRunning(false);setPauseReason(reason);setIdlePrompt(null);setAutoBanner(false);
    setSeconds(elapsedAt(end));
    clearDuriReturn();
  }

  function endStudy(){
    finishSegment();
    accumulatedMsRef.current=0;
    idleCreditPending.current=0;idleSegmentRef.current=null;
    setSeconds(0);
    setPendingIdleMs(0);
    setIdleCredited(false);
    setAlarmReached(false);
    setStudyAlarmTarget(alarmConfig.current.minutes?alarmConfig.current.minutes*60:null);
    inkStreakRef.current=null;
  }

  function setStudyAlarmTarget(target){
    alarmConfig.current.target=target;
    setAlarmTarget(target);
  }

  function changeStudyAlarm(minutes){
    saveSettings({readerAlarmMinutes:minutes});
    alarmConfig.current.minutes=minutes;
    setAlarmMinutes(minutes);
    setAlarmDraft(minutes?String(minutes):'');
    setAlarmReached(false);
    const now=idlePromptRef.current!==null?lastActivityRef.current:Date.now();
    setStudyAlarmTarget(minutes?elapsedAt(now)+minutes*60:null);
  }

  function checkStudyAlarm(elapsed,now){
    const {target,autoPause}=alarmConfig.current;
    if(target===null||elapsed<target)return;
    setStudyAlarmTarget(null);
    if(autoPause)finishSegment('alarm',now);
    Vibration.vibrate(500);
    setAlarmReached(true);
  }

  function undoAutoStart(){
    if(timer.current){cancelSession(timer.current.id);timer.current=null;}
    runningRef.current=false;pausedRef.current=null;idlePromptRef.current=null;
    setRunning(false);setPauseReason(null);setIdlePrompt(null);setAutoBanner(false);
    setSeconds(elapsedAt(Date.now()));
    inkStreakRef.current=null;autoSuppressUntil.current=Date.now()+60000;
  }

  function confirmStillWorking(){
    lastActivityRef.current=Date.now();
    idlePromptRef.current=null;
    setIdlePrompt(null);
    greetDuriReturn('stillHere');
  }

  function creditIdleStretch(){
    const duration=idleCreditPending.current;
    if(!duration)return;
    idleCreditPending.current=0;
    const {subject,tag}=sessionScope();
    // Aynı çalışma tek oturum olarak kalsın: kapanan satır uzatılır; satır yoksa yeni kayıt açılır.
    if(idleSegmentRef.current!==null)extendSession(idleSegmentRef.current,duration);
    else creditSession(subject,tag,duration,book.id);
    idleSegmentRef.current=null;
    accumulatedMsRef.current+=duration;
    setSeconds(elapsedAt(Date.now()));setIdleCredited(true);setPendingIdleMs(0);
  }

  // Çizim JSON'u büyük olabilir: her vuruşta eşzamanlı SQLite yazmak JS iş parçacığını dondurur.
  function saveInkSoon(){
    clearTimeout(inkSaveTimer.current);
    inkSaveTimer.current=setTimeout(flushInk,2500);
  }
  // Kayıt metni sayfa sayfa önbellekten birleştirilir: tüm çizimleri baştan JSON'a çevirmek yerine yalnızca değişenler.
  function inkJson(){
    const a=annotationsRef.current||{},cache=inkPageStr.current,parts=[];
    for(const k of Object.keys(a.pages||{})){
      let sv=cache[k];
      if(sv===undefined){sv=JSON.stringify(a.pages[k]);cache[k]=sv;}
      parts.push(JSON.stringify(k)+':'+sv);
    }
    return '{"v":2,"pages":{'+parts.join(',')+'},"archive":'+JSON.stringify(a.archive||{})+'}';
  }
  function flushInk(){
    if(inkSaveTimer.current==null)return;
    clearTimeout(inkSaveTimer.current);inkSaveTimer.current=null;
    saveInkRaw(book.id,inkJson());
  }
  function persistAll(showToast=false){
    flushInk();
    flushTools();
    if(pageRef.current>0)savePage(book.id,pageRef.current);
    if(showToast){
      setSavedToast(true);
      clearTimeout(savedTimer.current);
      savedTimer.current=setTimeout(()=>setSavedToast(false),1500);
    }
  }

  // WebView süreci ölürse (bellek) bozuk sayfada kalmak yerine WebView'ı sıfırdan kur; sayfa ve çizimler 'ready'de geri yüklenir.
  // Çöken okuyucu bir sonraki denemede (ve sonraki açılışlarda) daha az bellek kullanır.
  function bumpLite(){
    const next=Math.min(2,(settingsRef.current?.readerLite||0)+1);
    if(next!==(settingsRef.current?.readerLite||0)){
      settingsRef.current={...settingsRef.current,readerLite:next};
      saveSettings({readerLite:next});
    }
  }

  function resetThumbnails(){
    clearTimeout(thumbFlush.current);
    thumbFlush.current=null;
    thumbCache.current.clear();
    setThumbs({});
    setSidebarOpen(false);
  }

  function recoverWeb(reason='load'){
    if(leaving.current||webKey!==generation.current)return;
    if(reason==='render-process'||reason==='web-content-process')recordCrash('PDF görüntüleme işlemi sonlandı',reason);
    const session=pdfSession.current;
    if(__DEV__)console.warn('PDF reader restarting',reason,session?.marked?'after first paint':'during open','lite',settingsRef.current?.readerLite||0);
    generation.current++;
    resetThumbnails();
    clearTimeout(recoveryResetTimer.current);
    pdfSession.current=null;
    persistAll(false);
    bumpLite();
    if(recoveries.current>=2){
      setError('Okuyucu PDF’yi yüklerken kapandı. Tekrar deneyebilirsin.');
      return;
    }
    recoveries.current++;
    setPagePainted(false);
    setPage(0);
    setWebKey(generation.current);
  }

  function releasePdf(){
    leaving.current=true;
    pdfSession.current=null;
    command({type:'dispose'});
  }

  function leave(){
    if(leaving.current)return;
    persistAll(false);releasePdf();finishSegment();back();
  }

  useEffect(()=>{
    if(!error)return;
    persistAll(false);
    if(timer.current)finishSegment('error');
    setOpenDropdown(null);
    setMarkupOpen(false);
    setSidebarOpen(false);
    setPage(0);
  },[error]);

  backAction.current=()=>{
    if(tour){finishTour();return true;}
    if(tourOffer){skipTourOffer();return true;}
    if(sharing){closeShare();return true;}
    if(editingText){setEditingText(null);return true;}
    if(editingNote){setEditingNote(null);return true;}
    if(sidebarOpen){setSidebarOpen(false);return true;}
    if(openDropdown){setOpenDropdown(null);return true;}
    if(markupOpen){setMarkupOpen(false);selectTool('select');return true;}
    leave();return true;
  };

  async function chooseMissingPdf(){
    setChoosingPdf(true);
    try{
      const result=await Picker.getDocumentAsync({type:'application/pdf',copyToCacheDirectory:Platform.OS!=='android'});
      if(result.canceled)return;
      restoreBookFile(book.id,result.assets[0].uri);
      setMissingFile(false);
      setError('');
      setLoadAttempt(attempt=>attempt+1);
    }catch(e){
      Alert.alert('PDF geri yüklenemedi',e.message);
    }finally{
      setChoosingPdf(false);
    }
  }

  useEffect(()=>{
    let live=true;
    const pdf=fileFor(book.id);
    (async()=>{
      const state=readerState(book.id);
      let rawInk={};
      try{rawInk=JSON.parse(state.ink||'{}');}catch{}
      annotationsRef.current=normalizeAnnotations(rawInk);inkPageStr.current={};
      try{rotationsRef.current=JSON.parse(state.rotations||'{}')||{};}
      catch{rotationsRef.current={};}
      if(!pdf.exists||!pdf.size)throw Error('PDF dosyası boş veya okunamıyor.');
      const html=await loadReaderHtml();
      if(!live)return;
      const focusItem=questionFocusRef.current?.list[questionFocusRef.current.index];
      const startPage=focusItem&&focusItem.bookId===book.id?focusItem.page:state.page;
      initial.current={
        type:'load',page:startPage,annotations:annotationsRef.current,rotations:rotationsRef.current,
        questions:openQuestions(book.id).map(q=>({id:q.id,page:q.page,nx:q.nx,ny:q.ny})),
        length:pdf.size,
        top:insets.top+62,bottom:insets.bottom+72
      };
      if(live)setSource({html});
    })().catch(e=>{
      if(!live)return;
      const missing=!pdf.exists;
      setMissingFile(missing);
      setError(missing?'Bu kitabın PDF dosyası bulunamadı. Aynı PDF’yi yeniden seçerek kaldığın yerden devam edebilirsin.':e.message);
    });
    return ()=>{live=false;pdfSession.current=null;};
  },[book.id,loadAttempt]);

  useEffect(()=>{
    const interval=setInterval(()=>{
      if(!runningRef.current||!timer.current)return;
      const now=Date.now(),cfg=settingsRef.current||{};
      const idleMs=Math.max(1,cfg.idleMinutes||5)*60000,respSec=Math.max(3,cfg.responseSeconds||10);
      if(idlePromptRef.current!==null){
        const next=idlePromptRef.current-1;
        if(next<=0){
          const activeEnd=lastActivityRef.current;
          idleSegmentRef.current=timer.current?.id??null;
          finishSegment('idle',activeEnd);
          idleCreditPending.current=idleMs;
          setPendingIdleMs(idleMs);setIdleCredited(false);
          sawPausedReturn.current=false;
          setDuriPause({line:chooseDuriLine('timerPaused'),returned:false});
        }else{idlePromptRef.current=next;setIdlePrompt(next);}
        return;
      }
      if(now-lastCheckpointRef.current>=10000){lastCheckpointRef.current=now;checkpoint(timer.current.id);}
      const elapsed=elapsedAt(now);
      setSeconds(elapsed);
      if(cfg.idleCheckEnabled!==false&&now-lastActivityRef.current>=idleMs){
        setDuriCheckLine(chooseDuriLine('idleCheck'));
        idlePromptRef.current=respSec;setIdlePrompt(respSec);
      }else{
        checkStudyAlarm(elapsed,now);
      }
    },1000);

    const sub=AppState.addEventListener('change',st=>{
      if(st!=='background')return;
      persistAll(false);
      if(runningRef.current){
        backgroundBreakPending.current=true;
        finishSegment('background');
      }
    });
    const hw=BackHandler.addEventListener('hardwareBackPress',()=>backAction.current());
    return ()=>{
      clearTimeout(thumbFlush.current);thumbCache.current.clear();
      clearTimeout(infoToastTimer.current);clearTimeout(questionToastTimer.current);
      clearTimeout(recoveryResetTimer.current);
      flushTools();
      clearInterval(interval);clearTimeout(pillTimer.current);clearTimeout(autoTimer.current);clearTimeout(savedTimer.current);
      clearTimeout(modeToastTimer.current);clearTimeout(duriReturnTimer.current);
      clearTimeout(pageSaveTimer.current);
      if(pageRef.current>0)savePage(book.id,pageRef.current);
      sub.remove();hw.remove();if(timer.current)checkpoint(timer.current.id);
      if(inkSaveTimer.current!=null){clearTimeout(inkSaveTimer.current);inkSaveTimer.current=null;saveInkRaw(book.id,inkJson());}
    };
  },[book.id]);

  const barVisible=tools||markupOpen||!!error||!page;
  const topBarVisible=(tools||!!error||!page)&&!sharing;

  // Tur yalnızca arayüzü açıp kapatır. WebView'a çizim komutu ve sayaç komutu göndermez,
  // tam ekran katman dokunuşları da PDF'e ulaştırmaz; öğrencinin PDF'ine iz kalmaz.
  function markTourSeen(){
    saveSettings({[READER_TOUR_SETTING]:READER_TOUR_VERSION});
    setTourSeen(true);
  }
  function skipTourOffer(){setTourOffer(false);markTourSeen();}
  function startTour(){
    const steps=readerTourSteps({fingerDraw,counts:!!book.counts,plus:plusActive});
    setTourOffer(false);setOpenDropdown(null);setSidebarOpen(false);
    setTour({index:0,steps,prev:{markupOpen,tools}});
  }
  function finishTour(){
    const prev=tour?.prev;
    setTour(null);setOpenDropdown(null);
    if(prev){setMarkupOpen(prev.markupOpen);setTools(prev.tools);}
    markTourSeen();
  }
  // Takıldığım sorular arasında gezinme. Farklı PDF'e geçerken okuyucu kapanır gibi
  // oturum ve kayıt tamamlanır, sonra üst bileşen yeni kitabı açar.
  useEffect(()=>{
    if(!questionFocus||!pdfSession.current)return;
    const item=questionFocus.list[questionFocus.index];
    if(item&&item.bookId===book.id){
      const focusZoom=markZoom(item);
      if(focusZoom!==null){zoomRef.current=focusZoom;setZoom(focusZoom);}
      command({type:'focusMark',page:item.page,nx:item.nx,ny:item.ny,...(focusZoom!==null?{zoom:focusZoom}:{})});
    }
  },[questionFocus?.list,questionFocus?.index]);

  // Takıldım sorusunun kaydedilen zoomu (yoksa null: mevcut zoom korunur).
  function markZoom(item){
    return item&&typeof item.zoom==='number'?Math.max(0.5,Math.min(4,item.zoom)):null;
  }

  function stepQuestion(delta){
    if(!questionFocus||leaving.current)return;
    const next=questionFocus.index+delta;
    if(next<0||next>=questionFocus.list.length)return;
    const item=questionFocus.list[next];
    if(item.bookId!==book.id){releasePdf();persistAll(false);finishSegment();}
    onQuestionStep?.(next);
  }

  // Çözüldü kaydı üst bileşende yazılır; işaretler de burada yeniden çizilir.
  function markSolved(id,reason=''){
    if(questionFocus){
      const remaining=questionFocus.list.filter(item=>item.id!==id);
      const next=remaining[Math.min(questionFocus.index,remaining.length-1)];
      if(next&&next.bookId!==book.id){releasePdf();persistAll(false);finishSegment();}
    }
    onQuestionSolved?.(id,reason);
    command({type:'questions',list:openQuestions(book.id).map(q=>({id:q.id,page:q.page,nx:q.nx,ny:q.ny}))});
  }
  function solveCurrentQuestion(){
    // Pin ile aynı akış: isteğe bağlı neden seçimi ve Vazgeç ile onay; yanlışlıkla tek dokunuşla çözülmez.
    if(focusedQuestion){setPendingSolve({id:focusedQuestion.id,page:focusedQuestion.page});}
  }
  function confirmSolvePending(){
    if(!pendingSolve)return;
    const id=pendingSolve.id;
    setPendingSolve(null);
    markSolved(id);
  }
  // Takıldım düğmesi: bir dokunuşta bir soru işaretlemeye hazırlanır, tekrar basınca iptal olur.
  function armQuestionTool(){
    haptic.pick();
    if(activeTool==='stuck')selectTool('select');
    else selectTool('stuck');
  }

  function changeTone(tone){
    setPageTone(tone);saveSettings({readerPageTone:tone});
    command({type:'tone',tone});
  }

  // PDF'teki QR kod: yalnızca https/http bağlantıları, alan adı gösterilip onaylanınca açılır.
  function handleQr(text){
    const value=String(text||'').trim();
    const match=value.match(/^(https?):\/\/([^\/?#\s]+)/i);
    if(!match){showInfo('Bu QR kod bir bağlantı içermiyor.');return;}
    setQrLink({url:value,host:match[2].replace(/^www\./i,'')});
  }
  function openQrLink(){
    const url=qrLink?.url;setQrLink(null);
    if(!url)return;
    Linking.openURL(url).catch(()=>showInfo('Bağlantı açılamadı.'));
  }

  // Akıllı tekrar: ücretsizde 3 aktif konu, Plus'ta sınırsız
  // Tekrar planı: kullanıcı ilk hatırlatmanın zamanını seçer. Sonrası konu adımlarıyla devam eder.
  async function planReviewIn(days){
    setOpenDropdown(null);
    if(!plusActive&&activeReviewCount()>=3){showInfo('Ücretsizde 3 konu planlanabilir. Plus ile sınırsız.');return;}
    const title=`${book.name} · Sayfa ${page}`;
    const id=addReviewTopic(book.id,page,title,days);
    const item=listReviews().find(r=>r.id===id);
    const scheduled=item?await scheduleReview({id,title},item.due):false;
    const when=days===1?'yarın':`${days} gün sonra`;
    showInfo(scheduled?`Sayfa ${page} için ${when} hatırlatacağım.`:'Tekrar planlandı. Bildirim izni kapalı, ana ekrandan görebilirsin.');
  }

  // Yer imi: bulunduğun sayfayı işaretler ya da kaldırır.
  function toggleMark(){
    if(!page)return;
    haptic.pick();
    const next=toggleBookmark(book.id,page);
    setBookmarks(next);
    showInfo(next.includes(page)?`Sayfa ${page} yer imlerine eklendi.`:`Sayfa ${page} yer imlerinden çıkarıldı.`);
  }

  // Temiz tekrar ve denemeler
  function startRetry(){
    setOpenDropdown(null);
    command({type:'retryStart',page});
    logDuriEvent('retry_started',{});
  }
  function openAttempts(){
    setOpenDropdown(null);
    command({type:'compare',on:true,page,ghost:true});
  }
  function setAttemptView(patch){
    if(!attemptInfo)return;
    const next={...attemptInfo,...patch};
    command({type:'compare',on:true,page:next.page,index:next.index,ghost:next.ghost});
  }

  // Soru kırpma ve paylaşma
  async function finishCropShare(b64){
    try{
      const bytes=Uint8Array.from(atob(b64),ch=>ch.charCodeAt(0));
      const file=new File(Paths.cache,book.id+(cropWithInk.current?'-soru-cizimli':'-soru')+'.png');
      file.writeSync(bytes);
      await Sharing.shareAsync(file.uri,{mimeType:'image/png',UTI:'public.png'});
    }catch(e){Alert.alert('Soru paylaşılamadı',e.message);}
    finally{
      setCropBusy(false);setCropInfo(null);
      command({type:'cropClear'});selectTool('select');
    }
  }
  function shareCrop(withInk){
    cropWithInk.current=withInk;
    setCropBusy(true);
    command({type:'cropExport',withInk});
  }
  function cancelCrop(){
    setCropInfo(null);command({type:'cropClear'});selectTool('select');
  }

  function stepTour(delta){
    if(!tour)return;
    const next=tour.index+delta;
    if(next<0)return;
    if(next>=tour.steps.length){finishTour();return;}
    setTour({...tour,index:next});
  }

  useEffect(()=>{
    if(tour||tourOffer||tourSeen||sharing||!!error||page<1)return;
    const id=setTimeout(()=>setTourOffer(true),1200);
    return ()=>clearTimeout(id);
  },[tour,tourOffer,tourSeen,sharing,error,page]);

  useEffect(()=>{
    if(!tour)return;
    const ui=tour.steps[tour.index].ui;
    if(ui.mode==='tray')setMarkupOpen(true);else setTools(true);
    setOpenDropdown(ui.dropdown||null);
  },[tour?.index]);

  useEffect(()=>{
    Animated.spring(chromeAnim,{toValue:barVisible&&!sharing?1:0,damping:22,stiffness:250,mass:0.8,useNativeDriver:true}).start();
  },[barVisible,sharing]);

  useEffect(()=>{
    Animated.spring(topBarAnim,{toValue:topBarVisible?1:0,damping:22,stiffness:250,mass:0.8,useNativeDriver:true}).start();
  },[topBarVisible]);

  useEffect(()=>{
    if(!sharing){shareAnim.setValue(0);return;}
    Animated.spring(shareAnim,{toValue:1,damping:21,stiffness:240,mass:0.85,useNativeDriver:true}).start();
  },[sharing]);

  useEffect(()=>{
    Animated.timing(pagePillAnim,{toValue:scrollBadge&&!barVisible&&!sharing&&page>0?1:0,duration:180,easing:Easing.out(Easing.cubic),useNativeDriver:true}).start();
  },[scrollBadge,barVisible,sharing,page]);

  useEffect(()=>{
    if(!running){pulseAnim.setValue(1);return;}
    const loop=Animated.loop(Animated.sequence([
      Animated.timing(pulseAnim,{toValue:0.3,duration:750,useNativeDriver:true}),
      Animated.timing(pulseAnim,{toValue:1,duration:750,useNativeDriver:true})
    ]));
    loop.start();return ()=>loop.stop();
  },[running]);

  function selectTool(nextTool,nextFinger=fingerDraw){
    if(nextTool==='textbox'&&activeTool!=='textbox')prevToolBeforeTextRef.current=activeTool||'select';
    if(nextTool&&nextTool!=='pan'&&nextTool!=='select'&&nextTool!=='lasso'&&nextTool!=='textbox')prevDrawToolRef.current=nextTool;
    setActiveTool(nextTool);
    setOpenDropdown(null);
    setTextSel(null);
    command({type:'tool',tool:nextTool,fingerDraw:nextFinger});
  }

  function togglePanMode(){
    haptic.pick();
    if(activeTool==='pan'){
      selectTool(prevDrawToolRef.current||'pen');
      setModeToast(null);
      return;
    }
    selectTool('pan');
    setModeToast('pan');
    clearTimeout(modeToastTimer.current);
    modeToastTimer.current=setTimeout(()=>setModeToast(null),1900);
  }

  function toggleFingerDraw(){
    const enabled=!fingerDraw;
    haptic.pick();
    saveSettings({readerFingerDraw:enabled});
    setFingerDraw(enabled);
    if((enabled&&activeTool==='select')||activeTool==='pan')selectTool(prevDrawToolRef.current||'pen',enabled);
    else command({type:'tool',tool:activeTool,fingerDraw:enabled});
    setModeToast(enabled?'finger':'pen');
    clearTimeout(modeToastTimer.current);
    modeToastTimer.current=setTimeout(()=>setModeToast(null),1900);
  }

  function flushTools(){
    if(!pendingTools.current)return;
    clearTimeout(toolSaveTimer.current);
    saveSettings({readerToolProps:pendingTools.current});
    pendingTools.current=null;
  }

  function updateToolProps(patch){
    const next={...(pendingTools.current||toolProps),...patch};
    pendingTools.current=next;
    setToolProps(next);
    command({type:'props',props:next});
    // Kaydırıcı sürüklenirken her adımda yazmamak için kısa bir gecikmeyle kaydet.
    clearTimeout(toolSaveTimer.current);
    toolSaveTimer.current=setTimeout(flushTools,400);
  }

  function applyView(nextMode=viewMode,nextFit=fitMode,nextZoom=zoomRef.current){
    const z=Math.max(0.5,Math.min(4.0,Math.round(nextZoom*100)/100));
    zoomRef.current=z;
    setViewMode(nextMode);setFitMode(nextFit);setZoom(z);
    command({type:'view',viewMode:nextMode,fitMode:nextFit,zoom:z});
  }

  function handleActivity(kind){
    const now=Date.now();
    lastActivityRef.current=now;
    if(idlePromptRef.current!==null){
      confirmStillWorking();
    }else if(pausedRef.current==='idle'&&!sawPausedReturn.current){
      sawPausedReturn.current=true;
      setDuriPause({line:chooseDuriLine('pausedReturn'),returned:true});
    }else if(duriBreakPending.current||backgroundBreakPending.current){
      greetDuriReturn('welcomeBack');
    }
    const canStartFromInk=!pausedRef.current||pausedRef.current==='manual';
    if(kind==='ink'&&bookRef.current.counts&&!runningRef.current&&canStartFromInk&&now>autoSuppressUntil.current){
      const streak=inkStreakRef.current;
      if(!streak||now-streak.last>20000){
        inkStreakRef.current={start:now,last:now,strokes:1};
      }else{
        streak.strokes+=1;streak.last=now;
        if(streak.strokes>=2&&now-streak.start>=58000){
          beginSession(now-streak.start);setDuriAutoLine(chooseDuriLine('autoStart'));setAutoBanner(true);
          clearTimeout(autoTimer.current);autoTimer.current=setTimeout(()=>setAutoBanner(false),6000);
        }
      }
    }
  }

  async function readPdfBlock({request,offset,length,session}){
    const active=pdfSession.current;
    if(!active||active.id!==session||!Number.isSafeInteger(request)||request<=active.request)return;
    active.request=request;
    try{
      const data=await readPdfChunk(fileFor(book.id),active.length,offset,length);
      if(pdfSession.current!==active||active.request!==request)return;
      command({type:'pdfBlock',request,offset,data});
    }catch(error){
      if(__DEV__)console.warn('PDF disk read failed:',error.message);
      if(pdfSession.current===active&&active.request===request){
        pdfSession.current=null;
        setError('PDF dosyası okunamadı. Tekrar deneyebilirsin.');
      }
    }
  }

  // Dijital kalem ekrana değince Duri araç çubuğunu açmayı teklif eder; "Hayır" bu okuma oturumunda tekrar sormaz.
  const [pencilPrompt,setPencilPrompt]=useState(false);
  const pencilAsk=useRef({asked:false,busy:false});
  function askPencilTools(force=false){
    const st=pencilAsk.current;
    if(markupOpen||(st.asked&&!force)||st.busy||tour)return;
    st.busy=true;setPencilPrompt(true);
  }
  // Kalemle kısa dokunuşlar: ilk dokunuşta teklif eder (daha önce "Hayır" dediysen sormaz);
  // 6 saniye içinde 2 dokunuşta ise her durumda teklif eder.
  function notePencilTap(){
    if(markupOpen||tour)return;
    const st=pencilAsk.current;
    const now=Date.now();
    st.taps=(st.taps||[]).filter(ts=>now-ts<6000).concat(now);
    if(st.taps.length>=2){st.taps=[];askPencilTools(true);return;}
    askPencilTools();
  }
  function answerPencil(open){
    const st=pencilAsk.current;
    st.busy=false;setPencilPrompt(false);
    if(open){setMarkupOpen(true);setTools(false);selectTool(prevDrawToolRef.current||'pen');}
    else st.asked=true;
  }
  function message(event){
    if(webKey!==generation.current)return;
    let m;
    try{m=JSON.parse(event.nativeEvent.data);}catch{return;}
    if(!m||typeof m.type!=='string'||(leaving.current&&m.type!=='ink'))return;
    if(m.type==='ready'){
      // WebView yeniden başlarsa (ör. Android render süreci) açılıştaki sayfa ve çizimler değil,
      // şu anki sayfa ve çizimler yüklenmeli.
      const base=initial.current;
      if(!base||pdfSession.current?.id===m.session)return;
      pdfSession.current={id:m.session,length:base.length,request:0};
      const focus=questionFocusRef.current;
      const target=focus?.list[focus.index];
      const start=pageRef.current||(target?.bookId===book.id?target.page:base.page);
      // Takıldım sorusu açılırken o soruyu işaretlediğin yakınlık ve konum korunur.
      const focusZoom=target?.bookId===book.id?markZoom(target):null;
      if(focusZoom!==null){zoomRef.current=focusZoom;setZoom(focusZoom);}
      const focusMarkNow=target?.bookId===book.id?{page:target.page,nx:target.nx,ny:target.ny}:null;
      const lite=(Platform.OS==='ios'&&recoveries.current>0)?2:settingsRef.current?.readerLite||0;
      command({...base,session:m.session,lite,page:start,...(focusZoom!==null?{zoom:focusZoom}:{}),focus:focusMarkNow,annotations:annotationsRef.current,rotations:rotationsRef.current,
        questions:openQuestions(book.id).map(q=>({id:q.id,page:q.page,nx:q.nx,ny:q.ny}))});
      command({type:'props',props:toolProps});
      command({type:'penPan',enabled:penPanOn});
      command({type:'tool',tool:activeTool,fingerDraw});
      command({type:'tone',tone:pageTone});
    }
    if(m.type==='pdfBlock'){readPdfBlock(m);return;}
    if(m.type==='page'){
      pageRef.current=m.page;
      startTransition(()=>{setPage(m.page);setTotal(m.total);});
      // Hızlı kaydırmada her sayfa için eşzamanlı SQLite yazmak yerine durunca bir kez yaz.
      clearTimeout(pageSaveTimer.current);
      pageSaveTimer.current=setTimeout(()=>savePage(book.id,m.page),800);
    }
    if(m.type==='scroll'){setScrollBadge(true);clearTimeout(pillTimer.current);pillTimer.current=setTimeout(()=>setScrollBadge(false),1400);}
    if(m.type==='drawstart'){setOpenDropdown(null);}
    if(m.type==='pencilTap'){notePencilTap();}
    if(m.type==='attempts'){
      if(m.empty){showInfo(m.count?'Bu sayfada önce temiz tekrarı başlat.':'Bu sayfada önceki çözüm yok.');}
      else if(!m.page)setAttemptInfo(null);
      else setAttemptInfo({page:m.page,count:m.count,index:m.index,ghost:!!m.ghost});
    }
    if(m.type==='qr'){handleQr(m.text);}
    if(m.type==='cropSelected'){setCropInfo({page:m.page});}
    if(m.type==='cropCleared'){setCropInfo(null);}
    if(m.type==='cropData'){finishCropShare(m.b64);}
    if(m.type==='questionTap'){wakeQuestionFab();setPendingSolve({id:m.id,page:m.page});}
    if(m.type==='scroll')wakeQuestionFab();
    if(m.type==='stuck'){
      addQuestion(book.id,m.page,m.nx,m.ny,typeof m.zoom==='number'?m.zoom:null);
      logDuriEvent('question_marked',{});
      command({type:'questions',list:openQuestions(book.id).map(q=>({id:q.id,page:q.page,nx:q.nx,ny:q.ny}))});
      selectTool('select');
      setQuestionToast(true);clearTimeout(questionToastTimer.current);
      questionToastTimer.current=setTimeout(()=>setQuestionToast(false),1600);
    }
    if(m.type==='activity')handleActivity(m.kind);
    if(m.type==='ink'){
      if(m.delta){
        const cur=annotationsRef.current||{v:2,pages:{}};
        const pages={...(cur.pages||{})};
        for(const k of Object.keys(m.changed||{})){pages[k]=JSON.parse(m.changed[k]);inkPageStr.current[k]=m.changed[k];}
        for(const k of m.removed||[]){delete pages[k];delete inkPageStr.current[k];}
        annotationsRef.current={...cur,v:2,pages,...(m.archive!==undefined?{archive:m.archive}:{})};
      }else annotationsRef.current=m.data;
      saveInkSoon();if(link)qrShare.stop();
      if(typeof m.canUndo==='boolean')setCanUndo(m.canUndo);
      if(typeof m.canRedo==='boolean')setCanRedo(m.canRedo);
    }
    if(m.type==='rotations'){rotationsRef.current=m.rotations||{};saveRotations(book.id,rotationsRef.current);}
    if(m.type==='zoom'&&typeof m.zoom==='number'){zoomRef.current=m.zoom;setZoom(m.zoom);}
    if(m.type==='selection')setSelectedInfo({page:m.page||0,item:m.item||null,group:m.group||null});
    if(m.type==='textSelected')setTextSel({page:m.page,text:m.text,rects:m.rects});
    if(m.type==='sketchCandidate')setSketchCandidate({page:m.page,id:m.id,candidate:m.candidate});
    if(m.type==='editItem'){
      setOpenDropdown(null);
      if(m.item?.type==='textbox')setEditingText({page:m.page,item:m.item,isNew:!!m.isNew});
      else if(m.item?.type==='note')setEditingNote({page:m.page,item:m.item,isNew:!!m.isNew});
    }
    if(m.type==='toolChanged')setActiveTool(m.tool||'select');
    if(m.type==='documentRendered'||m.type==='docInfo'){
      const session=pdfSession.current;
      if(session&&!session.marked){
        markBookUsed(book.id);
        session.marked=true;
        setPagePainted(true);
      }
      // Okuyucu 30 sn sorunsuz kalırsa çökme sayacı sıfırlanır; hemen çöküp yeniden başlayan bir döngü ise yine 2'de durur.
      clearTimeout(recoveryResetTimer.current);
      recoveryResetTimer.current=setTimeout(()=>{recoveries.current=0;},30000);
      if(m.type==='docInfo')setDocInfo(m);
    }
    if(m.type==='searchResults')setSearchResults(m.results||[]);
    if(m.type==='thumb'){
      // Küçük resimler toplu işlenir: her biri için tüm okuyucuyu yeniden çizme.
      const cache=thumbCache.current;
      cacheThumbnail(cache,m.page,m.uri);
      if(!thumbFlush.current)thumbFlush.current=setTimeout(()=>{
        thumbFlush.current=null;
        startTransition(()=>setThumbs(Object.fromEntries(cache)));
      },180);
    }
    if(m.type==='pageError'){
      if(m.page===pageRef.current)showInfo(`Sayfa ${m.page} görüntülenemedi.`);
    }
    if(m.type==='error'){
      if(!m.fatal&&pageRef.current)showInfo(m.message);
      else setError(/invalid pdf structure|invalid pdf format/i.test(m.message)
        ?'PDF eksik veya bozuk olabilir. Dosyayı yeniden indirip kitaplığa eklemeyi dene.'
        :m.message||'Belge okunamadı. Tekrar deneyebilirsin.');
    }
    if(m.type==='controls'){lastActivityRef.current=Date.now();setTools(v=>!v);setOpenDropdown(null);}
  }

  function closeShare(){
    qrShare.stop();
    shareRequest.current?.abort();
    shareRequest.current=null;
    setBusy(false);
    setShareProgress(null);
    setSharing(false);
  }

  async function share(qr){
    if(shareRequest.current)return;
    if(!qr)qrShare.stop();
    const request=qr?qrShare.begin():new AbortController();
    shareRequest.current=request;
    const {signal}=request;
    const checkCancelled=()=>{if(signal.aborted)throw Error('İptal edildi.');};
    setBusy(true);
    if(qr)setShareProgress({});
    let annotatedCopy=null;
    try{
      let file=fileFor(book.id);
      const hasAnns=countAnnotations(annotationsRef.current)>0||Object.values(rotationsRef.current||{}).some(Boolean);
      if(marked&&hasAnns){
        // Hazırlık: yüklemeden önce yüzde göster. Sayfa işleme %10–%80, kaydetme %90.
        const prepLabel='Çizimler hazırlanıyor';
        setShareProgress({received:0,total:100,label:prepLabel});
        const doc=await PDFDocument.load(await file.bytes());
        checkCancelled();
        setShareProgress({received:10,total:100,label:prepLabel});
        await exportAnnotatedPdf(doc,annotationsRef.current,rotationsRef.current,{StandardFonts,degrees,rgb,
          onProgress:(done,all)=>{
            checkCancelled();
            setShareProgress({received:Math.round(10+70*done/Math.max(1,all)),total:100,label:prepLabel});
          }});
        setShareProgress({received:90,total:100,label:'Dosya kaydediliyor'});
        const bytes=await doc.save();
        // Çizimli kopya kalıcı belgeler klasörüne yazılır (önbellek yerine); paylaşım bitince silinir.
        checkCancelled();
        annotatedCopy=new File(Paths.document,book.id+'-'+Date.now()+'-cizimli.pdf');
        annotatedCopy.writeSync(bytes);
        file=annotatedCopy;
        setShareProgress(qr?{}:null);
      }
      assertShareable(file);
      if(qr){
        await qrShare.publish(file,book.name,({bytesSent,totalBytes})=>{
          if(!signal.aborted)setShareProgress({received:bytesSent,total:totalBytes});
        },signal);
        checkCancelled();
      }else await Sharing.shareAsync(file.uri,{mimeType:'application/pdf',UTI:'com.adobe.pdf'});
    }catch(e){
      if(!signal.aborted){
        if(qr)qrShare.stop();
        Alert.alert('Paylaşım tamamlanamadı',e.message);
      }
    }finally{
      try{if(annotatedCopy?.exists)annotatedCopy.delete();}catch{}
      if(shareRequest.current===request){
        shareRequest.current=null;
        setBusy(false);
        setShareProgress(null);
      }
    }
  }

  useEffect(()=>{
    if(!sidebarOpen&&pdfSession.current)command({type:'thumbs',pages:[]});
  },[sidebarOpen]);
  const pageNumbers=useMemo(()=>sidebarOpen?Array.from({length:total},(_,i)=>i+1):[],[sidebarOpen,total]);
  const onViewableItemsChanged=useRef(({viewableItems})=>{
    if(!viewableItems?.length)return;
    command({type:'thumbs',pages:missingThumbnails(thumbCache.current,viewableItems)});
  }).current;
  const viewabilityConfig=useRef({itemVisiblePercentThreshold:20}).current;

  function toolBtn(Icon,label,active,onPress,{disabled=false,badge=false,dropdown=false,accent=false,ink=false,title,expanded,target}={}){
    return <Pressable ref={target?tref(target):undefined} collapsable={false} hitSlop={3} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{selected:active,disabled,expanded}} disabled={disabled} onPress={onPress}
      style={({pressed})=>[r.toolBtn,ink&&r.inkAction,title&&r.inkActionLabeled,active&&r.toolBtnActive,accent&&r.accentBtn,pressed&&r.pressed,disabled&&r.disabled]}>
      <Icon size={17} color={accent?'#291D35':active?c.apricot:'#FAF5FF'} strokeWidth={2.1}/>
      {title&&<Text numberOfLines={1} style={[r.inkActionLabel,active&&r.inkActionLabelActive]}>{title}</Text>}
      {dropdown&&<ChevronDown size={11} color={active?c.apricot:'#D8C7E6'}/>}
      {badge&&<View style={r.dot}/>}
    </Pressable>;
  }

  function inkButton(Icon,label,tool,color){
    const active=activeTool===tool;
    const expanded=active&&openDropdown==='props';
    return <Pressable ref={tref(tool)} collapsable={false} accessibilityRole="button" accessibilityLabel={label}
      accessibilityHint={active?'Araç ayarlarını açar veya kapatır':'Çizim aracını seçer'} accessibilityState={{selected:active,expanded}}
      onPress={()=>{
        if(active)setOpenDropdown(expanded?null:'props');
        else selectTool(tool);
      }} style={({pressed})=>[r.inkButton,active&&r.inkButtonActive,expanded&&r.inkButtonExpanded,pressed&&r.pressed]}>
      <View style={r.inkToolGlyph}>
        <Icon size={19} color="#FAF5FF" strokeWidth={2.2}/>
        {active&&<ChevronDown size={11} color={c.apricot} style={expanded&&r.chevronUp}/>}
      </View>
      <View style={[r.inkIndicator,{backgroundColor:active?color:'transparent'}]}/>
    </Pressable>;
  }

  const isShapeActive=['rect','circle','arrow','line','freeform'].includes(activeTool);
  const placementHint=activeTool==='crop'&&!cropInfo?'Paylaşmak istediğin bölgeyi parmağınla sürükleyerek seç.':activeTool==='stuck'?'Takıldığın soruya dokun. Yalnızca bu yer kaydedilir.':activeTool==='textbox'?'Metin kutusunun yerini seçmek için sayfaya dokun.':activeTool==='note'?'Notu bırakmak istediğin yere dokun.':activeTool==='lasso'?'Birlikte seçmek istediğin çizim ve yazıların etrafını parmağınla ya da kalemle daire gibi çiz.':isShapeActive?'Boyutunu çizmek için sürükle. Hazır boyut için sayfaya dokun.':null;
  const isTextMarkActive=['text-highlight','underline','strikethrough'].includes(activeTool);
  const isHighlighter=activeTool==='highlighter'||activeTool==='text-highlight';
  const ActiveShapeIcon=activeTool==='circle'?Circle:activeTool==='arrow'?ArrowUpRight:activeTool==='line'?Minus:activeTool==='freeform'?Shapes:Square;
  const ActiveTextMarkIcon=activeTool==='underline'?Underline:activeTool==='strikethrough'?Strikethrough:Highlighter;
  const paletteField=isShapeActive?'shapeStroke':isHighlighter?'hiColor':'penColor';
  const paletteColors=paletteField==='hiColor'?HIGHLIGHT_COLORS:PEN_COLORS;
  const colorChoices=[...paletteColors,...customColors.filter(hex=>!paletteColors.some(color=>color.hex===hex)).map(hex=>({hex,label:'Kayıtlı özel renk'}))];
  const paletteColor=toolProps[paletteField];
  const panelBounds={left:insets.left+10,top:insets.top+10,right:width-insets.right-10,bottom:height-insets.bottom-10};
  const inkTrayTop=topBarVisible?Math.min(panelBounds.bottom-56,panelBounds.top+52):panelBounds.top;
  const inkTrayBounds={...panelBounds,top:inkTrayTop};
  const readerWidth=panelBounds.right-panelBounds.left;
  const wideTrayLimit=fingerDraw?INK_TRAY_WIDE_WIDTH:564;
  const inkTrayWidth=Math.min(wideTrayLimit,readerWidth);
  const splitInkTray=inkTrayWidth<wideTrayLimit;
  const trayDefault={x:panelBounds.left+(readerWidth-inkTrayWidth)/2,y:inkTrayTop};
  const trayHeight=2*(INK_TRAY_PADDING+1)+(splitInkTray?INK_ACTION_SIZE*2+INK_TRAY_ROW_GAP:INK_ACTION_SIZE);
  const trayPoint=inkTrayPosition.current||trayDefault;
  const trayX=Math.max(panelBounds.left,Math.min(panelBounds.right-inkTrayWidth,trayPoint.x));
  const trayY=Math.max(inkTrayTop,Math.min(panelBounds.bottom-trayHeight,trayPoint.y));
  const belowTray=trayY+trayHeight+8;
  const spaceBelow=panelBounds.bottom-belowTray;
  const spaceAbove=trayY-inkTrayTop-8;
  const panelBelow=spaceBelow>=176||spaceBelow>=spaceAbove;
  const inkPanelWidth=Math.min(316,readerWidth);
  const inkPanelProps={preferredPosition:inkPanelPosition,width:inkPanelWidth,
    maxHeight:Math.max(120,panelBelow?spaceBelow:spaceAbove),bounds:inkTrayBounds,
    defaultPoint:{x:trayX+(inkTrayWidth-inkPanelWidth)/2,y:panelBelow?belowTray:inkTrayTop},onClose:()=>setOpenDropdown(null)};
  const historyAndTools=markupOpen&&<>
    <Pressable accessibilityRole="button" accessibilityLabel="Renk paleti"
      accessibilityState={{expanded:openDropdown==='palette'}}
      onPress={()=>{setCustomColor(false);setOpenDropdown(d=>d==='palette'?null:'palette');}}
      style={({pressed})=>[r.paletteButton,openDropdown==='palette'&&r.inkButtonActive,pressed&&r.pressed]}>
      <View style={[r.paletteChip,{backgroundColor:paletteColor}]}/><ChevronDown size={10} color="#F8EFFA"/>
    </Pressable>
    {toolBtn(Undo2,'Geri al',false,()=>command({type:'undo'}),{disabled:!canUndo,ink:true,target:'history'})}
    {toolBtn(Redo2,'İleri al',false,()=>command({type:'redo'}),{disabled:!canRedo,ink:true})}
    {toolBtn(LayoutGrid,'Diğer işaretleme araçları',openDropdown==='inkMenu',()=>setOpenDropdown(d=>d==='inkMenu'?null:'inkMenu'),
      {ink:true,title:'Araçlar',expanded:openDropdown==='inkMenu',target:'tools'})}
  </>;
  const zoomBy=delta=>applyView(viewMode,fitMode,zoomRef.current+delta);
  const clock=formatClock(secondsRef.current);
  const subjectLabel=book.subject==='+'?'+ Alanı':[book.subject,book.tag].filter(Boolean).join(' › ');
  const idleMinLabel=Math.max(1,settings?.idleMinutes||5);
  const nextAlarmMinutes=Number(alarmDraft);
  const validAlarmMinutes=Number.isInteger(nextAlarmMinutes)&&nextAlarmMinutes>=1&&nextAlarmMinutes<=180;
  const pageStep=viewMode==='two-page'?2:1;
  const firstPage=viewMode==='two-page'&&page%2===0?page-1:page;
  const lastPage=Math.min(total,firstPage+pageStep-1);
  const pageCountLabel=`${firstPage===lastPage?firstPage:`${firstPage}–${lastPage}`} / ${total}`;
  function jumpToPage(){
    const target=Number(jumpDraft);
    if(!Number.isInteger(target)||target<1||target>total)return;
    Keyboard.dismiss();
    command({type:'page',page:target});
    setOpenDropdown(null);
  }
  function flipPage(direction){
    const next=firstPage+direction*pageStep;
    if(next>=1&&next<=total)command({type:'page',page:next});
  }
  pagerSwipe.current=pageStep===2?flipPage:null;
  const showTimer=page>0&&!!book.counts&&!sharing&&openDropdown!=='timer'&&(timerPinned||(running&&!barVisible));
  const timerTop=insets.top+(topBarVisible?58:10);
  const duriEventRaw=pencilPrompt?'pencil':idlePrompt!==null?'check':pauseReason==='idle'?'paused':autoBanner&&running?'auto':duriReturnLine&&!paused?'return':null;
  // Kullanıcı balonu kapattıysa aynı olay bitene kadar gösterilmez. "check" (boşta kalma sorusu) kapatılamaz.
  const duriEvent=duriEventRaw&&duriEventRaw!==duriDismissed?duriEventRaw:null;
  useEffect(()=>{if(!duriEventRaw)setDuriDismissed(null);},[duriEventRaw]);
  function dismissDuri(){
    setDuriDismissed(duriEventRaw);
    setAutoBanner(false);
    setDuriReturnLine('');
  }
  const duriLineText=duriEvent==='pencil'?"Dijital kalemi algıladım. Kalem araç çubuğunu açayım mı?":duriEvent==='check'?duriCheckLine:duriEvent==='paused'?duriPause?.line:duriEvent==='auto'?duriAutoLine:duriEvent==='return'?duriReturnLine:null;

  return <View style={r.screen}>
    <StatusBar hidden/>
    <View style={StyleSheet.absoluteFill} accessibilityElementsHidden={sharing} importantForAccessibility={sharing?'no-hide-descendants':'auto'}>
      {error?<View style={r.feedback}>
        <FileWarning size={32} color={c.apricot}/>
        <Text style={r.label}>PDF açılamadı</Text>
        <Text style={r.detail}>{error}</Text>
        {missingFile&&<Button title="PDF’yi yeniden seç" icon={FileIcon} primary style={{alignSelf:'center'}} disabled={choosingPdf} onPress={chooseMissingPdf}/>}
        {!missingFile&&<Button title="Tekrar dene" primary style={{alignSelf:'center'}} onPress={()=>{
          persistAll(false);
          setWebKey(++generation.current);resetThumbnails();
          recoveries.current=0;setPagePainted(false);setPage(0);setError('');setLoadAttempt(attempt=>attempt+1);setSource(null);
        }}/>}
      </View>:
      source?<WebView key={webKey} ref={web} source={source} originWhitelist={['*']} javaScriptEnabled onMessage={message}
        androidLayerType="hardware" textZoom={100} setSupportMultipleWindows={false} cacheEnabled
        contentInsetAdjustmentBehavior="never" setBuiltInZoomControls={false} setDisplayZoomControls={false} nestedScrollEnabled overScrollMode="never"
        onShouldStartLoadWithRequest={req=>req.url==='about:blank'||req.url.startsWith('data:text/html')} style={r.screen}
        onRenderProcessGone={()=>recoverWeb('render-process')} onContentProcessDidTerminate={()=>recoverWeb('web-content-process')} onError={()=>recoverWeb()}/>:null}
      {!error&&!pagePainted&&<View pointerEvents="none" style={r.feedback}>
        <DuriLoading/>
      </View>}
    </View>

    {/* Floating Page Pill during scroll */}
    {page>0&&<Animated.View pointerEvents="none" style={[r.floatingBadge,{top:insets.top+10,left:insets.left+12,opacity:pagePillAnim}]}>
      <LiquidGlass style={r.pillGlass}><Text style={r.floatingBadgeText}>{pageCountLabel}</Text></LiquidGlass>
    </Animated.View>}

    {/* Ambient Timer Pill when Chrome hidden */}
    {showTimer&&<DraggableOverlay preferredPosition={timerPosition} width={132} bounds={panelBounds} zIndex={28}
      defaultPoint={{x:panelBounds.right-132,y:timerTop}} onPositionChange={saveTimerPosition}>
      {handlers=>
      <EntryMotion from="fade" style={r.timerChip}>
        <View {...handlers} style={r.timerGrip}><Grip size={12} color="#9C8BAE"/></View>
        <View style={[r.timerDot,{backgroundColor:running?'#34D399':paused?'#FBBF24':'#7C6C92'}]}/>
        <Pressable accessibilityRole="button" accessibilityLabel={`Çalışma sayacı, ${clock}`}
          onPress={()=>{setTools(true);setOpenDropdown('timer');}} style={r.timerTap}>
          <LiveClock subs={clockSubs} valueRef={secondsRef} style={r.timerText}/>
        </Pressable>
        {timerPinned&&toolBtn(running?Pause:Play,running?'Sayacı duraklat':paused?'Sayaca devam et':'Sayacı başlat',false,
          ()=>running?finishSegment('manual'):beginSession())}
      </EntryMotion>}
    </DraggableOverlay>}
    {showDeviceClock&&page>0&&!sharing&&<DraggableOverlay preferredPosition={clockPosition} width={100} bounds={panelBounds} zIndex={28}
      defaultPoint={{x:panelBounds.left,y:timerTop}} onPositionChange={saveClockPosition}>
      {handlers=><EntryMotion from="fade" style={r.timerChip}>
        <View {...handlers} style={r.timerGrip}><Grip size={12} color="#9C8BAE"/></View>
        <Text style={r.timerText}>{deviceTime.toLocaleTimeString('tr-TR',{hour:'2-digit',minute:'2-digit'})}</Text>
      </EntryMotion>}
    </DraggableOverlay>}

    {/* TOP APPLE PREVIEW WINDOW BAR */}
    <Animated.View pointerEvents={topBarVisible?'box-none':'none'} style={[r.topWrap,{top:insets.top+8,left:insets.left+10,right:insets.right+10,opacity:topBarAnim,transform:[{translateY:topBarAnim.interpolate({inputRange:[0,1],outputRange:[-20,0]})}]}]}>
      <View style={r.topBar}>
        <LiquidGlass style={r.leftCluster}>
          {toolBtn(ArrowLeft,'Kitaplık',false,leave)}
          {toolBtn(PanelLeft,'Kenar çubuğu',sidebarOpen,()=>{
            setSidebarOpen(v=>!v);setOpenDropdown(null);
          },{disabled:!page})}
          <View style={r.titleWrap}>
            <Text numberOfLines={1} style={r.name}>{book.name}</Text>
            {page>0&&<Text numberOfLines={1} style={r.subName}>{pageCountLabel} · %{Math.round(zoom*100)}</Text>}
          </View>
        </LiquidGlass>

        <LiquidGlass style={r.rightCluster}>
          {toolBtn(Scan,'Görünüm, yakınlaştırma ve döndürme',openDropdown==='view',()=>setOpenDropdown(d=>d==='view'?null:'view'),{disabled:!page})}
          {!!book.counts&&toolBtn(Timer,'Çalışma sayacı',openDropdown==='timer'||running||paused,()=>setOpenDropdown(d=>d==='timer'?null:'timer'),{disabled:!page||!!error,badge:running||paused,target:'timer'})}
          {toolBtn(PenTool,'İşaretleme araç çubuğu',markupOpen,()=>{
            const next=!markupOpen;setMarkupOpen(next);setOpenDropdown(null);setTools(!next);
            // Kalem çubuğu açılınca çizim aracı kendiliğinden seçilir; ayrıca kalemi seçmeye gerek kalmaz.
            if(!next)selectTool('select');
            else if(activeTool==='select'||activeTool==='text-select'||activeTool==='pan')selectTool(prevDrawToolRef.current||'pen');
          },{disabled:!page})}
          {!isNotebook&&toolBtn(Trophy,'Deneme',false,()=>{setOpenDropdown(null);openExam();},{disabled:!page})}
          {toolBtn(Share2,'Paylaş',false,()=>{persistAll(false);setSharing(true);},{disabled:!page})}
        </LiquidGlass>
      </View>

    </Animated.View>
    {markupOpen&&!sharing&&<DraggableOverlay preferredPosition={inkTrayPosition} width={inkTrayWidth} bounds={inkTrayBounds}
      defaultPoint={trayDefault} zIndex={39}>
      {handlers=>{
        const inputModeControl=<Pressable ref={tref('mode')} collapsable={false} accessibilityRole="switch"
          accessibilityLabel={fingerDraw?'Çizim modu: Parmak ve kalem':'Çizim modu: Yalnızca kalem'}
          accessibilityState={{checked:fingerDraw}}
          accessibilityHint={fingerDraw?'Yalnızca dokunmatik kalemle çizim moduna geçer':'Parmakla çizim moduna geçer'}
          onPress={toggleFingerDraw}
          style={({pressed})=>[r.modeSwitch,inkTrayWidth<344&&r.modeSwitchCompact,pressed&&r.pressed]}>
          <View style={[r.modeSegment,fingerDraw?r.modeSegmentFingerActive:r.modeSegmentIdle]}>
            <Hand size={14} color={fingerDraw?c.apricot:'#9C8BAE'} strokeWidth={2.2}/>
            {fingerDraw&&inkTrayWidth>=344&&<Text numberOfLines={1} style={[r.modeSegLabel,{color:c.apricot}]}>Parmak</Text>}
          </View>
          <View style={[r.modeSegment,!fingerDraw?r.modeSegmentPenActive:r.modeSegmentIdle]}>
            <PenTool size={14} color={!fingerDraw?'#BAE6FD':'#9C8BAE'} strokeWidth={2.2}/>
            {!fingerDraw&&inkTrayWidth>=344&&<Text numberOfLines={1} style={[r.modeSegLabel,{color:'#E0F2FE'}]}>Kalem</Text>}
          </View>
        </Pressable>;

        return <EntryMotion from="fade" style={r.inkTray}>
          <View style={r.inkTrayRow}>
            <View {...handlers} style={r.widgetGrip}><Grip size={14} color="#C8AED9"/></View>
            {inkButton(PenLine,'Kalem','pen',toolProps.penColor==='#1f1b24'?'#D5CAE2':toolProps.penColor)}
            {inkButton(Highlighter,'Fosforlu kalem','highlighter',toolProps.hiColor)}
            {inkButton(Eraser,'Silgi','eraser','#E3CFDA')}
            {fingerDraw&&<Pressable ref={tref('pan')} collapsable={false} accessibilityRole="button" accessibilityLabel="Kaydırma modu"
              accessibilityState={{selected:activeTool==='pan'}}
              accessibilityHint={activeTool==='pan'?'Önceki çizim aracına döner':'Kalem çubuğunu kapatmadan sayfaları tek parmakla kaydırmanı sağlar'}
              onPress={togglePanMode}
              style={({pressed})=>[r.inkAction,r.panBtn,inkTrayWidth>=316&&r.panBtnLabeled,activeTool==='pan'&&r.panBtnActive,pressed&&r.pressed]}>
              <Move size={16} color={activeTool==='pan'?'#BAE6FD':'#FAF5FF'} strokeWidth={2.2}/>
              {inkTrayWidth>=316&&<Text numberOfLines={1} style={[r.inkActionLabel,activeTool==='pan'&&{color:'#E0F2FE'}]}>Kaydır</Text>}
            </Pressable>}
            {!splitInkTray&&inputModeControl}
            {!splitInkTray&&historyAndTools}
            {toolBtn(X,'Kalem çubuğunu kapat',false,()=>{setMarkupOpen(false);selectTool('select');setTools(true);},{ink:true})}
          </View>
          {splitInkTray&&<View style={[r.inkTrayRow,r.inkTraySecondRow]}>{inputModeControl}{historyAndTools}</View>}
        </EntryMotion>;
      }}
    </DraggableOverlay>}

    {/* DROPDOWNS & INSPECTOR POPOVERS */}
    {barVisible&&markupOpen&&!sharing&&openDropdown==='inkMenu'&&<MovableInkPanel {...inkPanelProps} title="İşaretleme araçları">
      <ScrollView style={r.toolsScroll} contentContainerStyle={r.toolGroups} showsVerticalScrollIndicator={false}>
        {[
          ['Çiz ve yaz',[
            [Type,'Metin kutusu','Sayfaya sadece yazı yaz',activeTool==='textbox',()=>selectTool('textbox'),'textbox'],
            [ActiveShapeIcon,'Şekiller','Kutu, daire, çizgi veya ok',isShapeActive,()=>setOpenDropdown('shapes'),'shapes'],
          ]],
          ['Seç',[
            [MousePointer,'Öğe seç','Kalemle tek öğeyi seç, taşı veya düzenle. Parmak sayfayı kaydırır',activeTool==='select',()=>selectTool('select')],
            [Lasso,'Lasso ile seç','Çizim ve yazıların etrafını daire gibi çevir, hepsini birlikte taşı',activeTool==='lasso',()=>selectTool('lasso')],
            [Crop,'Kırp','Bir bölgeyi seç, çizimli veya temiz paylaş',activeTool==='crop',()=>selectTool('crop')],
          ]],
          ['Çalış',[
            ...(isNotebook?[]:[[Trophy,'Denemeye bağla','Bu PDF için optik form, süre ve net hesabı',false,()=>{setOpenDropdown(null);openExam();}]]),
            [Bookmark,bookmarks.includes(page)?'Yer imini kaldır':'Sayfayı yer imine ekle','Bu sayfayı yer imlerine ekle ya da çıkar',bookmarks.includes(page),toggleMark],
            [Repeat,'Tekrar planla','Bu sayfayı kaç gün sonra hatırlatayım?',openDropdown==='review',()=>setOpenDropdown('review')],
            [Bookmark,'Yer imlerim',bookmarks.length?`${bookmarks.length} yer imi`:'Henüz yer imi yok',openDropdown==='bookmarks',()=>setOpenDropdown('bookmarks')],
            ...(plusActive?[
              [NotebookPen,'Karalama','Kenarda karala, sayfaya göre kaydolur. PDF’e işlemez',scratchOpen,()=>{setOpenDropdown(null);toggleScratch();}],
              ...(isNotebook?[]:[
                [RotateCcw,'Temiz tekrar','Eski çözümü saklayıp sayfayı baştan çöz',false,startRetry],
                [History,'Eski denemeler','Eski çözümü soluk göster, karşılaştır',false,openAttempts],
              ]),
            ]:[]),
          ]],
          ['Ayarlar',[
            [SlidersHorizontal,'Araç ayarları','Renk, kalınlık ve diğer seçenekler',false,()=>setOpenDropdown('props')],
            [Scan,'Görünüm','Yakınlaştırma, sığdırma ve döndürme',false,()=>setOpenDropdown('view')],
            ...(book.counts?[[Timer,'Sayaç','Çalışma süreni izle',false,()=>setOpenDropdown('timer')]]:[]),
            [Compass,'Tur','Düğmelerin ne işe yaradığını gör',false,startTour],
          ]],
        ].map(([group,list])=><View key={group} style={r.toolGroup}>
          <Text style={r.toolGroupTitle}>{group}</Text>
          <View style={r.toolTiles}>
            {list.map(([icon,title,description,selected,onPress,target])=><ReaderToolTile key={title} {...{icon,title,description,selected,onPress}}
              targetRef={target?tref(target):undefined}/>)}
          </View>
        </View>)}
      </ScrollView>
    </MovableInkPanel>}

    {barVisible&&markupOpen&&!sharing&&openDropdown==='palette'&&<MovableInkPanel {...inkPanelProps}
      title={paletteField==='hiColor'?'Fosfor renkleri':paletteField==='shapeStroke'?'Şekil renkleri':'Kalem renkleri'}>
        <ScrollView automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled" style={{flexGrow:0,flexShrink:1}} contentContainerStyle={{gap:8}}>
          <ColorGrid colors={colorChoices} selected={paletteColor} onSelect={hex=>updateToolProps({[paletteField]:hex})}/>
          <View style={r.gridWrap}>
            <Pressable accessibilityRole="button" accessibilityState={{expanded:customColor}} onPress={()=>setCustomColor(v=>!v)} style={r.shapeTile}>
              <Palette size={15} color="#FAF5FF"/><Text style={r.shapeLbl}>Özel renk</Text>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={()=>setOpenDropdown('props')} style={r.shapeTile}>
              <SlidersHorizontal size={15} color="#FAF5FF"/><Text style={r.shapeLbl}>Araç ayarları</Text>
            </Pressable>
          </View>
          {customColor&&<EntryMotion from="top"><VisualColorPicker onSave={hex=>{
            const updated=[hex,...customColors.filter(color=>color!==hex)].slice(0,12);
            saveSettings({readerCustomColors:updated});
            setCustomColors(updated);updateToolProps({[paletteField]:hex});setCustomColor(false);
          }}/></EntryMotion>}
        </ScrollView>
    </MovableInkPanel>}

    {barVisible&&!sharing&&openDropdown==='review'&&<MovableInkPanel {...inkPanelProps} title="Tekrar planla">
      <ScrollView style={r.toolsScroll} contentContainerStyle={r.toolMenuList}>
        <Text style={r.popMeta}>İlk hatırlatma bu aralıkta gelir, sonrası adım adım devam eder.</Text>
        {[[1,'Yarın','Ertesi gün sabah 9’da hatırlat'],[3,'3 gün sonra','Kısa aralıklı tekrar'],[7,'1 hafta sonra','Daha uzun aralıklı tekrar']].map(([days,title,description])=>
          <ReaderToolRow key={days} icon={Repeat} title={title} description={description} selected={false} onPress={()=>planReviewIn(days)}/>)}
      </ScrollView>
    </MovableInkPanel>}

    {barVisible&&!sharing&&openDropdown==='bookmarks'&&<MovableInkPanel {...inkPanelProps} title="Yer imlerim">
      <ScrollView style={r.toolsScroll} contentContainerStyle={r.toolMenuList}>
        {bookmarks.length===0&&<Text style={r.popMeta}>Üst çubuktaki yer imi düğmesiyle bulunduğun sayfayı buraya ekleyebilirsin.</Text>}
        {bookmarks.map(p=><ReaderToolRow key={p} icon={Bookmark} title={`Sayfa ${p}`} description="Dokunup bu sayfaya git" selected={p===page}
          onPress={()=>{setOpenDropdown(null);command({type:'page',page:p});}}/>)}
      </ScrollView>
    </MovableInkPanel>}

    {barVisible&&markupOpen&&!sharing&&openDropdown==='shapes'&&<MovableInkPanel {...inkPanelProps} title="Şekiller">
      <ScrollView style={r.toolsScroll} contentContainerStyle={r.toolMenuList}>
        <View style={r.gridWrap}>
          {[
            ['rect','Dikdörtgen',Square],
            ['circle','Daire',Circle],
            ['arrow','Ok',ArrowUpRight],
            ['line','Çizgi',Minus],
            ['freeform','Serbest',Shapes],
          ].map(([id,label,Icon])=><Pressable key={id} accessibilityRole="button" accessibilityLabel={label}
            accessibilityState={{selected:activeTool===id}} onPress={()=>selectTool(id)}
            style={({pressed})=>[r.shapeChoice,r.shapeTile,activeTool===id&&r.shapeTileActive,pressed&&r.pressed]}>
            <Icon size={23} color={activeTool===id?c.apricot:'#FAF5FF'}/>
            <Text style={r.shapeLbl}>{label}</Text>
          </Pressable>)}
        </View>
        <Text style={r.popMeta}>Yerleştirmek için dokun veya boyutunu çizmek için sürükle.</Text>
        <Pressable accessibilityRole="button" onPress={()=>setOpenDropdown('inkMenu')} style={r.shapeTile}>
          <ChevronLeft size={16} color="#FAF5FF"/><Text style={r.shapeLbl}>Araçlara dön</Text>
        </Pressable>
      </ScrollView>
    </MovableInkPanel>}

    {/* TOOL SETTINGS POPOVER (Pen, Sketch, Highlighter, Shapes, Eraser) */}
    {barVisible&&!sharing&&openDropdown==='props'&&<MovableInkPanel {...inkPanelProps}
      title={activeTool==='eraser'?'Silgi ayarları':isHighlighter?'Fosforlu kalem ayarları':isShapeActive?'Şekil özellikleri':'Kalem ayarları'}>

        <ScrollView style={{flexGrow:0,flexShrink:1}} contentContainerStyle={{gap:10}}>
        {activeTool==='eraser'?<>
          <InkPreviewCard mode="eraser" eraserSize={toolProps.eraserSize}/>
          <DragSlider label="Silgi boyutu" valueText={`${Math.round(toolProps.eraserSize)} px`}
            value={toolProps.eraserSize} min={6} max={48} step={1} accent="#E3CFDA"
            onChange={eraserSize=>updateToolProps({eraserSize})}/>
        </>:isHighlighter?<>
          <InkPreviewCard mode="stroke" color={toolProps.hiColor} thickness={toolProps.hiThickness} opacity={toolProps.hiOpacity}/>
          {activeTool==='highlighter'&&<DragSlider label="Kalınlık" valueText={`${Math.round(toolProps.hiThickness)} pt`}
            value={toolProps.hiThickness} min={6} max={32} step={1} accent={toolProps.hiColor}
            onChange={hiThickness=>updateToolProps({hiThickness})}/>}
          <DragSlider label="Opaklık" valueText={`%${Math.round(toolProps.hiOpacity*100)}`}
            value={toolProps.hiOpacity} min={0.15} max={0.85} step={0.05} accent={toolProps.hiColor}
            onChange={hiOpacity=>updateToolProps({hiOpacity})}/>
        </>:isShapeActive?<>
          <InkPreviewCard mode="shape" color={toolProps.shapeStroke} fill={toolProps.shapeFill}
            thickness={toolProps.shapeThickness} opacity={toolProps.shapeOpacity} styleId={toolProps.shapeStyle}/>
          <DragSlider label="Çizgi kalınlığı" valueText={`${Number(toolProps.shapeThickness).toFixed(1)} pt`}
            value={toolProps.shapeThickness} min={0.8} max={12} step={0.2} accent={sliderAccent(toolProps.shapeStroke)}
            onChange={shapeThickness=>updateToolProps({shapeThickness})}/>
          <DragSlider label="Opaklık" valueText={`%${Math.round(toolProps.shapeOpacity*100)}`}
            value={toolProps.shapeOpacity} min={0.15} max={1} step={0.05} accent={sliderAccent(toolProps.shapeStroke)}
            onChange={shapeOpacity=>updateToolProps({shapeOpacity})}/>
          <Text style={r.popMeta}>Kenarlık Rengi</Text>
          <View style={s.row}>
            {SHAPE_COLORS.filter(x=>x.hex!=='transparent').map(sw=><Pressable key={sw.hex} onPress={()=>updateToolProps({shapeStroke:sw.hex})} style={[r.swatchOuter,toolProps.shapeStroke===sw.hex&&r.swatchActive]}>
              <View style={[r.swatchDot,{backgroundColor:sw.hex}]}/>
            </Pressable>)}
          </View>
          {(activeTool==='rect'||activeTool==='circle'||activeTool==='freeform')&&<>
            <Text style={r.popMeta}>Dolgu Rengi</Text>
            <View style={s.row}>
              {SHAPE_COLORS.map(sw=><Pressable key={sw.hex} onPress={()=>updateToolProps({shapeFill:sw.hex})} style={[r.swatchOuter,toolProps.shapeFill===sw.hex&&r.swatchActive]}>
                <View style={[r.swatchDot,{backgroundColor:sw.hex==='transparent'?'#FFFFFF':sw.hex,borderStyle:sw.hex==='transparent'?'dashed':'solid'}]}/>
              </Pressable>)}
            </View>
          </>}
          <Text style={r.popMeta}>Çizgi stili</Text>
          <View style={s.row}>
            {STROKE_STYLES.map(st=><Pressable key={st.id} onPress={()=>updateToolProps({shapeStyle:st.id})} style={[r.segBtn,toolProps.shapeStyle===st.id&&r.segBtnActive]}><Text style={r.segText}>{st.label}</Text></Pressable>)}
          </View>
        </>:<>
          <InkPreviewCard mode="stroke" color={toolProps.penColor} thickness={toolProps.penThickness} opacity={toolProps.penOpacity} styleId={toolProps.penStyle}/>
          <DragSlider label="Çizgi kalınlığı" valueText={`${Number(toolProps.penThickness).toFixed(1)} pt`}
            value={toolProps.penThickness} min={0.8} max={14} step={0.2} accent={sliderAccent(toolProps.penColor)}
            onChange={penThickness=>updateToolProps({penThickness})}/>
          <DragSlider label="Opaklık" valueText={`%${Math.round(toolProps.penOpacity*100)}`}
            value={toolProps.penOpacity} min={0.15} max={1} step={0.05} accent={sliderAccent(toolProps.penColor)}
            onChange={penOpacity=>updateToolProps({penOpacity})}/>
          <Text style={r.popMeta}>Çizgi stili</Text>
          <View style={s.row}>
            {STROKE_STYLES.map(st=><Pressable key={st.id} onPress={()=>updateToolProps({penStyle:st.id})} style={[r.segBtn,toolProps.penStyle===st.id&&r.segBtnActive]}><Text style={r.segText}>{st.label}</Text></Pressable>)}
          </View>
        </>}
        </ScrollView>
    </MovableInkPanel>}

    {/* VIEW, FIT, TWO-PAGE & ROTATE POPOVER */}
    {barVisible&&!sharing&&openDropdown==='view'&&<View style={[r.popoverPos,{top:insets.top+62,right:insets.right+12}]}>
      <LiquidGlass enter="top" style={[r.popCard,{width:288}]}>
        <View style={s.between}>
          <Text style={r.popTitle}>Görünüm ve Sayfa</Text>
          <Pressable onPress={()=>setOpenDropdown(null)} style={r.popClose}><X size={14} color="#FAF5FF"/></Pressable>
        </View>
        <Text style={r.popMeta}>Düzen Modu</Text>
        <View style={r.gridWrap}>
          {[
            ['continuous','Sürekli',PanelLeft],
            ['single','Tek Sayfa',FileIcon],
            ['two-page','İki Sayfa',Columns2]
          ].map(([m,lbl,Ic])=><Pressable key={m} onPress={()=>{if(m==='two-page'&&viewMode!==m)applyView(m,'fit-page',1);else applyView(m);}}
            style={[r.shapeTile,viewMode===m&&r.shapeTileActive]}>
            <Ic size={15} color={viewMode===m?c.apricot:'#FAF5FF'}/><Text style={r.shapeLbl}>{lbl}</Text>
          </Pressable>)}
        </View>
        <Text style={r.popMeta}>Sığdırma & Gerçek Boyut</Text>
        <View style={r.gridWrap}>
          {[
            ['fit-width','Genişliğe'],
            ['fit-page','Sayfaya'],
            ['actual','Gerçek %100']
          ].map(([fm,lbl])=><Pressable key={fm} onPress={()=>applyView(viewMode,fm,1)} style={[r.shapeTile,fitMode===fm&&zoom===1&&r.shapeTileActive]}>
            <Text style={r.shapeLbl}>{lbl}</Text>
          </Pressable>)}
        </View>
        <Text style={r.popMeta}>Sayfa rengi</Text>
        <View style={r.gridWrap}>
          {[['normal','Normal',Sun],['dark','Koyu',Moon],['sepia','Sepya',Sun]].map(([id,lbl,Ic])=><Pressable key={id} accessibilityRole="button"
            accessibilityState={{selected:pageTone===id}} onPress={()=>changeTone(id)} style={[r.shapeTile,pageTone===id&&r.shapeTileActive]}>
            <Ic size={15} color={pageTone===id?c.apricot:'#FAF5FF'}/><Text style={r.shapeLbl}>{lbl}</Text>
          </Pressable>)}
        </View>
        <Text style={r.popMeta}>Yakınlaştırma & Döndürme</Text>
        <View style={r.gridWrap}>
          <Pressable accessibilityRole="button" accessibilityLabel="Uzaklaştır" disabled={zoom<=0.5} onPress={()=>zoomBy(-0.25)} style={[r.shapeTile,zoom<=0.5&&r.disabled]}><ZoomOut size={15} color="#FAF5FF"/></Pressable>
          <Pressable onPress={()=>applyView(viewMode,fitMode,1)} style={r.shapeTile}><Text style={r.shapeLbl}>%{Math.round(zoom*100)}</Text></Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Yakınlaştır" disabled={zoom>=4} onPress={()=>zoomBy(0.25)} style={[r.shapeTile,zoom>=4&&r.disabled]}><ZoomIn size={15} color="#FAF5FF"/></Pressable>
          <Pressable onPress={()=>command({type:'rotate',page,delta:-90})} style={r.shapeTile}><RotateCcw size={15} color="#FAF5FF"/><Text style={r.shapeLbl}>Sola</Text></Pressable>
          <Pressable onPress={()=>command({type:'rotate',page,delta:90})} style={r.shapeTile}><RotateCw size={15} color="#FAF5FF"/><Text style={r.shapeLbl}>Sağa</Text></Pressable>
        </View>
        {!book.counts&&<View style={r.popRow}>
          <Text style={[r.popLabel,{flex:1}]}>Cihaz saatini göster</Text>
          <Switch accessibilityLabel="Cihaz saatini göster" value={showDeviceClock}
            onValueChange={value=>{saveSettings({readerDeviceClock:value});setShowDeviceClock(value);}}/>
        </View>}
      </LiquidGlass>
    </View>}

    {/* STUDY TIMER POPOVER */}
    {barVisible&&!sharing&&openDropdown==='timer'&&!!book.counts&&<View style={[r.popoverPos,{top:insets.top+62,right:insets.right+12}]}>
      <LiquidGlass enter="top" style={[r.popCard,{width:296,maxHeight:Math.max(146,height-insets.top-insets.bottom-76)}]}>
        <View style={s.between}>
          <Text style={r.popTitle}>Çalışma Sayacı</Text>
          <Pressable ref={tref('miniTimer')} collapsable={false} accessibilityRole="button" accessibilityLabel="Sayacı ekrana sabitle" accessibilityState={{selected:timerPinned}}
            onPress={()=>{saveSettings({readerTimerPinned:!timerPinned});setTimerPinned(!timerPinned);}}
            style={[r.shapeTile,timerPinned&&r.shapeTileActive]}>
            <Pin size={14} color={timerPinned?c.apricot:'#FAF5FF'}/>
            <Text style={r.shapeLbl}>{timerPinned?'Mini sayaç açık':'Mini sayaç'}</Text>
          </Pressable>
        </View>
        <ScrollView automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled"
          style={{flexGrow:0,flexShrink:1}} contentContainerStyle={{gap:9}}>
          <View style={r.timerReadout}>
            <LiveClock subs={clockSubs} valueRef={secondsRef} style={r.studyClock}/>
            {!!alarmTarget&&<LiveClock subs={clockSubs} valueRef={secondsRef} style={r.popMeta} render={v=>`Alarma ${formatClock(Math.max(0,alarmTarget-v))}`}/>}
            {paused&&!alarmTarget&&<Text style={r.popMeta}>Duraklatıldı</Text>}
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="Çalışma kapsamı"
            disabled={running||paused||book.subject==='+'} onPress={()=>setGeneral(!general)} style={r.scopeBtn}>
            <Text numberOfLines={1} style={r.scopeText}>{general?'Genel Çalışma':subjectLabel}</Text>
          </Pressable>
          <View style={r.popRow}>
            <Pressable accessibilityRole="button" onPress={()=>running?finishSegment('manual'):beginSession()}
              style={[r.studyCta,{flex:1},running?r.runningBtn:r.startBtn]}>
              {running?<Pause size={15} color="#291D35"/>:<Play size={15} color="#291D35" fill="#291D35"/>}
              <Text style={r.startBtnText}>{running?'Duraklat':paused?'Devam et':'Başlat'}</Text>
            </Pressable>
            {(running||paused)&&<Pressable accessibilityRole="button" onPress={endStudy} style={r.shapeTile}>
              <Square size={14} color="#FAF5FF"/><Text style={r.shapeLbl}>Bitir</Text>
            </Pressable>}
          </View>
          {pendingIdleMs>0&&!idleCredited&&pauseReason==='idle'&&<Pressable onPress={creditIdleStretch} style={r.scopeBtn}>
            <Text style={r.scopeText}>Son {idleMinLabel} dk’yı ekle</Text>
          </Pressable>}
          <Pressable accessibilityRole="button" accessibilityState={{expanded:timerDetails}} onPress={()=>setTimerDetails(value=>!value)}
            style={r.timerDetailsButton}>
            <Bell size={15} color={c.apricot}/><Text style={[r.shapeLbl,{flex:1}]}>Süre alarmı</Text>
            {alarmMinutes>0&&<Text style={r.popMeta}>{alarmMinutes} dk</Text>}
            <ChevronDown size={13} color="#D8C7E6" style={timerDetails&&{transform:[{rotate:'180deg'}]}}/>
          </Pressable>
          <CollapsibleReveal open={timerDetails} contentStyle={{gap:8}}>
            <View style={r.gridWrap}>
              {[5,15,25,45].map(minutes=><Pressable key={minutes} accessibilityRole="button" accessibilityState={{selected:nextAlarmMinutes===minutes}}
                onPress={()=>setAlarmDraft(String(minutes))} style={[r.segBtn,nextAlarmMinutes===minutes&&r.segBtnActive]}>
                <Text style={r.segText}>{minutes} dk</Text>
              </Pressable>)}
            </View>
            <View style={r.popRow}>
              <TextInput accessibilityLabel="Alarm süresi, dakika" keyboardType="number-pad" placeholder="Dakika" placeholderTextColor="#B5A3C4"
                value={alarmDraft} onChangeText={value=>setAlarmDraft(value.replace(/\D/g,''))} maxLength={3} style={r.hexInput}/>
              <Pressable accessibilityRole="button" disabled={!validAlarmMinutes} onPress={()=>changeStudyAlarm(nextAlarmMinutes)}
                style={[r.shapeTile,!validAlarmMinutes&&r.disabled]}><Text style={r.shapeLbl}>Ayarla</Text></Pressable>
            </View>
            <Text style={r.popMeta}>1–180 dakika. Yalnızca çalışırken azalır.</Text>
            <View style={r.popRow}>
              <Text style={[r.popLabel,{flex:1}]}>Süre dolunca duraklat</Text>
              <Switch accessibilityLabel="Süre dolunca duraklat" value={alarmAutoPause} trackColor={{true:c.plum}} onValueChange={value=>{
                saveSettings({readerAlarmAutoPause:value});
                alarmConfig.current.autoPause=value;
                setAlarmAutoPause(value);
              }}/>
            </View>
            {alarmMinutes>0&&<Pressable accessibilityRole="button" onPress={()=>changeStudyAlarm(0)} style={r.shapeTile}>
              <Text style={r.shapeLbl}>Alarmı kapat</Text>
            </Pressable>}
          </CollapsibleReveal>
          <View style={r.popRow}>
            <Text style={[r.popLabel,{flex:1}]}>Cihaz saatini göster</Text>
            <Switch accessibilityLabel="Cihaz saatini göster" value={showDeviceClock}
              onValueChange={value=>{saveSettings({readerDeviceClock:value});setShowDeviceClock(value);}}/>
          </View>
        </ScrollView>
      </LiquidGlass>
    </View>}

    <View pointerEvents={sharing?'none':'box-none'} style={[r.bannerHost,{bottom:insets.bottom+60,left:insets.left+12,right:insets.right+12}]}>
      <DuriSpeech line={sharing||alarmReached||keyPick?null:duriLineText} onDismiss={duriEvent==='pencil'?()=>answerPencil(false):duriEvent&&duriEvent!=='check'?dismissDuri:undefined}
        mood={duriEvent==='check'||duriEvent==='pencil'?'curious':duriEvent==='paused'&&!duriPause?.returned?'calm':'cheer'}
        subtitle={duriEvent==='pencil'?'Kalem araç çubuğunu tek dokunuşla açabilirsin.':duriEvent==='check'?`${idlePrompt} sn içinde sayaç duraklar.`:
          duriEvent==='paused'?`Sayaç durakladı (${clock}).`:duriEvent==='auto'?'İlk dakikanı da saydım.':null}>
        {duriEvent==='pencil'?<View style={{flexDirection:'row',gap:8,marginTop:6}}>
          <Pressable onPress={()=>answerPencil(true)} style={r.bannerCta}><Text style={r.bannerCtaText}>Aç</Text></Pressable>
          <Pressable onPress={()=>answerPencil(false)} style={r.bannerGhost}><Text style={r.bannerGhostText}>Hayır</Text></Pressable>
        </View>:duriEvent==='check'?<Pressable onPress={confirmStillWorking} style={r.bannerCta}><Text style={r.bannerCtaText}>Devam ediyorum</Text></Pressable>:
          duriEvent==='paused'?<View style={r.gridWrap}>
            {pendingIdleMs>0&&!idleCredited&&<Pressable onPress={creditIdleStretch} style={r.bannerCta}><Text style={r.bannerCtaText}>+{idleMinLabel} dk ekle</Text></Pressable>}
            <Pressable onPress={()=>beginSession()} style={r.bannerGhost}><Text style={r.bannerGhostText}>Devam</Text></Pressable>
          </View>:duriEvent==='auto'?<Pressable onPress={undoAutoStart} style={r.bannerGhost}><Text style={r.bannerGhostText}>Geri al</Text></Pressable>:null}
      </DuriSpeech>
    </View>

    {/* Takıldığım sorular gezinmesi: farklı PDF'lerdeki işaretler arasında ‹ 1 / N › */}
    {plusActive&&page>0&&!sharing&&<DraggableOverlay preferredPosition={questionFabPosition} width={questionFabWidth} bounds={panelBounds} zIndex={31}
      defaultPoint={{x:panelBounds.right-questionFabWidth,y:panelBounds.bottom-56}} onPositionChange={saveQuestionFabPosition}>
      {handlers=><Animated.View ref={tref('stuck')} collapsable={false} style={[r.questionFab,activeTool==='stuck'&&{backgroundColor:rc.plumBright,borderColor:rc.plumBright,borderBottomColor:rc.plumEdge},{opacity:questionFabOpacity}]}>
        <View {...handlers} style={r.questionFabGrip}><Grip size={13} color={activeTool==='stuck'?'#FFFFFF':'#C8AED9'}/></View>
        <Pressable accessibilityRole="button" accessibilityLabel={activeTool==='stuck'?'Takıldım işaretlemeyi iptal et':'Takıldım: soruyu işaretle'}
          accessibilityState={{selected:activeTool==='stuck'}} onPressIn={wakeQuestionFab} onPress={()=>{wakeQuestionFab();armQuestionTool();}}
          style={({pressed})=>[r.questionFabButton,pressed&&r.pressed]}>
          <HelpCircle size={18} color={activeTool==='stuck'?'#FFFFFF':'#FAF5FF'}/>
          <Text style={[r.questionFabText,activeTool==='stuck'&&{color:'#FFFFFF'}]}>Takıldım</Text>
        </Pressable>
      </Animated.View>}
    </DraggableOverlay>}

    {qrLink&&!sharing&&<View pointerEvents="box-none" style={[r.questionHost,{bottom:insets.bottom+64,left:insets.left+10,right:insets.right+90}]}>
      <LiquidGlass enter="bottom" style={r.questionPill}>
        <View style={r.solveTop}>
          <QrCode size={16} color={c.apricot}/>
          <Text numberOfLines={2} style={[r.bannerTitle,{flex:1}]}>{`Çözüm bağlantısı: ${qrLink.host}`}</Text>
        </View>
        <View style={r.reasonChips}>
          <Pressable accessibilityRole="button" onPress={openQrLink}
            style={({pressed})=>[r.bannerCta,{backgroundColor:rc.plumBright,borderBottomWidth:4,borderBottomColor:rc.plumEdge},pressed&&{transform:[{translateY:2}]}]}>
            <Text style={[r.bannerCtaText,{color:'#FFFFFF'}]}>Aç</Text></Pressable>
          <Pressable accessibilityRole="button" onPress={()=>setQrLink(null)} style={r.bannerGhost}><Text style={r.bannerGhostText}>Vazgeç</Text></Pressable>
        </View>
      </LiquidGlass>
    </View>}

    {attemptInfo&&!pendingSolve&&!cropInfo&&!sharing&&<View pointerEvents="box-none" style={[r.questionHost,{bottom:insets.bottom+64,left:insets.left+10,right:insets.right+90}]}>
      <LiquidGlass enter="bottom" style={r.questionPill}>
        <View style={r.solveTop}>
          <History size={16} color={c.apricot}/>
          <Text numberOfLines={1} style={[r.bannerTitle,{flex:1}]}>{`Deneme ${attemptInfo.index+1} / ${attemptInfo.count} · Sayfa ${attemptInfo.page}`}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Denemeleri kapat" onPress={()=>command({type:'compare',on:false})} style={r.popClose}><X size={13} color="#FAF5FF"/></Pressable>
        </View>
        <View style={r.reasonChips}>
          <Pressable accessibilityRole="button" accessibilityLabel="Önceki deneme" disabled={attemptInfo.index<=0}
            onPress={()=>setAttemptView({index:attemptInfo.index-1})} style={[r.bannerGhost,attemptInfo.index<=0&&r.disabled]}><ChevronLeft size={14} color="#FAF5FF"/></Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Sonraki deneme" disabled={attemptInfo.index>=attemptInfo.count-1}
            onPress={()=>setAttemptView({index:attemptInfo.index+1})} style={[r.bannerGhost,attemptInfo.index>=attemptInfo.count-1&&r.disabled]}><ChevronRight size={14} color="#FAF5FF"/></Pressable>
          <Pressable accessibilityRole="button" onPress={()=>setAttemptView({ghost:!attemptInfo.ghost})} style={r.bannerGhost}>
            <Text style={r.bannerGhostText}>{attemptInfo.ghost?'Eskiyi gizle':'Eskiyi göster'}</Text></Pressable>
          <Pressable accessibilityRole="button" onPress={()=>command({type:'restoreAttempt'})} style={r.bannerGhost}>
            <Text style={r.bannerGhostText}>Bunu geri getir</Text></Pressable>
        </View>
      </LiquidGlass>
    </View>}

    {cropInfo&&!sharing&&<View pointerEvents="box-none" style={[r.questionHost,{bottom:insets.bottom+64,left:insets.left+10,right:insets.right+90}]}>
      <LiquidGlass enter="bottom" style={r.questionPill}>
        <View style={r.solveTop}>
          <Crop size={16} color={c.apricot}/>
          <Text numberOfLines={2} style={[r.bannerTitle,{flex:1}]}>Bu bölgeyi paylaş</Text>
        </View>
        <View style={r.reasonChips}>
          <Pressable accessibilityRole="button" disabled={cropBusy} onPress={()=>shareCrop(true)}
            style={({pressed})=>[r.bannerCta,{backgroundColor:rc.plumBright,borderBottomWidth:4,borderBottomColor:rc.plumEdge},pressed&&{transform:[{translateY:2}]},cropBusy&&r.disabled]}>
            <Text style={[r.bannerCtaText,{color:'#FFFFFF'}]}>Çizimlerimle</Text></Pressable>
          <Pressable accessibilityRole="button" disabled={cropBusy} onPress={()=>shareCrop(false)} style={[r.bannerGhost,cropBusy&&r.disabled]}>
            <Text style={r.bannerGhostText}>Temiz</Text></Pressable>
          <Pressable accessibilityRole="button" disabled={cropBusy} onPress={cancelCrop} style={r.bannerGhost}>
            <Text style={r.bannerGhostText}>Vazgeç</Text></Pressable>
        </View>
      </LiquidGlass>
    </View>}

    {pendingSolve&&!sharing&&<View pointerEvents="box-none" style={[r.questionHost,{bottom:insets.bottom+(barVisible?84:64),left:insets.left+10,right:insets.right+90}]}>
      <LiquidGlass enter="bottom" style={r.questionPill}>
        <View style={r.solveTop}>
          <HelpCircle size={16} color={c.apricot}/>
          <Text numberOfLines={2} style={[r.bannerTitle,{flex:1}]}>Bu soru çözüldü mü?</Text>
        </View>
        <Pressable accessibilityRole="button" onPress={()=>setPendingSolve(null)} style={r.bannerGhost}><Text style={r.bannerGhostText}>Vazgeç</Text></Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Soruyu çözdüm olarak işaretle" onPress={confirmSolvePending}
          style={({pressed})=>[r.bannerCta,{backgroundColor:rc.plumBright,borderBottomWidth:4,borderBottomColor:rc.plumEdge},pressed&&{transform:[{translateY:2}]}]}>
          <Check size={13} color="#FFFFFF"/><Text style={[r.bannerCtaText,{color:'#FFFFFF'}]}>Çözdüm</Text>
        </Pressable>
      </LiquidGlass>
    </View>}

    {keyPick&&!sharing&&<View pointerEvents="box-none" style={[r.questionHost,{top:insets.top+(topBarVisible?66:14),left:insets.left+12,right:insets.right+12}]}>
      <LiquidGlass enter="bottom" style={r.questionPill}>
        <View style={r.solveTop}>
          <FileIcon size={16} color={c.apricot}/>
          <Text numberOfLines={2} style={[r.bannerTitle,{flex:1}]}>Cevap anahtarı sayfasını seç</Text>
        </View>
        <Text style={r.bannerSub}>Sayfaları kaydırarak cevap anahtarının olduğu sayfaya git, sonra aşağıdaki düğmeye bas.</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Vazgeç" onPress={()=>finishKeyPagePick(false)} style={r.bannerGhost}><Text style={r.bannerGhostText}>Vazgeç</Text></Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={`Sayfa ${page} cevap anahtarı sayfası olsun`} disabled={!page} onPress={()=>finishKeyPagePick(true)}
          style={({pressed})=>[r.bannerCta,{backgroundColor:rc.plumBright,borderBottomWidth:4,borderBottomColor:rc.plumEdge},pressed&&{transform:[{translateY:2}]},!page&&r.disabled]}>
          <Check size={13} color="#FFFFFF"/><Text style={[r.bannerCtaText,{color:'#FFFFFF'}]}>Bu sayfayı seç · Sayfa {page}</Text>
        </Pressable>
      </LiquidGlass>
    </View>}

    {focusedQuestion&&!pendingSolve&&page>0&&!sharing&&!tour&&<View pointerEvents="box-none" style={[r.questionHost,{bottom:insets.bottom+(barVisible?84:64),left:insets.left+10,right:insets.right+90}]}>
      <LiquidGlass enter="bottom" style={r.questionPill}>
        <Pressable accessibilityRole="button" accessibilityLabel="Önceki takıldığın soru" disabled={questionFocus.index<=0}
          onPress={()=>stepQuestion(-1)} style={[r.questionNav,questionFocus.index<=0&&r.disabled]}>
          <ChevronLeft size={18} color="#FAF5FF"/>
        </Pressable>
        <EntryMotion onChangeOnly motionKey={questionFocus.index} style={r.questionMid}>
          <Text numberOfLines={1} style={r.questionTitle}>{questionFocus.index+1} / {questionFocus.list.length}</Text>
          <Text numberOfLines={1} style={r.bannerSub}>{focusedQuestion.name} · sayfa {focusedQuestion.page}</Text>
        </EntryMotion>
        <Pressable accessibilityRole="button" accessibilityLabel="Sonraki takıldığın soru" disabled={questionFocus.index>=questionFocus.list.length-1}
          onPress={()=>stepQuestion(1)} style={[r.questionNav,questionFocus.index>=questionFocus.list.length-1&&r.disabled]}>
          <ChevronRight size={18} color="#FAF5FF"/>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Soruyu çözdüm" onPress={solveCurrentQuestion} style={r.bannerCta}>
          <Check size={13} color="#291D35"/><Text style={r.bannerCtaText}>Çözdüm</Text>
        </Pressable>
      </LiquidGlass>
    </View>}

    {/* Saved / mode switch / study alarm and selection banners */}
    {!sharing&&(alarmReached||savedToast||questionToast||!!infoToast||modeToast||sketchCandidate||textSel||selectedInfo.item||selectedInfo.group||placementHint)&&<View pointerEvents="box-none" style={[r.bannerHost,{bottom:insets.bottom+58,left:insets.left+12,right:insets.right+12}]}>
      {savedToast&&<LiquidGlass enter="bottom" pointerEvents="none" style={r.toastPill}><Check size={15} color={c.apricot}/><Text style={r.bannerTitle}>Tüm değişiklikler kaydedildi</Text></LiquidGlass>}
      {!!infoToast&&<LiquidGlass enter="bottom" pointerEvents="none" style={r.toastPill}><Text style={r.bannerTitle}>{infoToast}</Text></LiquidGlass>}
      {questionToast&&<LiquidGlass enter="bottom" pointerEvents="none" style={r.toastPill}><HelpCircle size={15} color={c.apricot}/><Text style={r.bannerTitle}>Takıldım işaretlendi</Text></LiquidGlass>}
      {placementHint&&!openDropdown&&!editingNote&&!editingText&&<LiquidGlass enter="bottom" style={r.toastPill}>
        <Text style={r.bannerSub}>{activeTool==='freeform'?'Serbest şekli çizmek için sürükle.':placementHint}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Yerleştirmeyi iptal et" onPress={()=>selectTool('select')} style={r.popClose}>
          <X size={13} color="#FAF5FF"/>
        </Pressable>
      </LiquidGlass>}
      {!!modeToast&&<LiquidGlass enter="bottom" pointerEvents="none" style={r.toastPill}>
        {modeToast==='finger'?<Hand size={15} color={c.apricot}/>:modeToast==='pan'?<Move size={15} color="#7DD3FC"/>:<PenTool size={15} color="#7DD3FC"/>}
        <Text style={r.bannerTitle}>
          {modeToast==='finger'
            ?'Parmak modu: Parmak ve kalemle çizebilirsin'
            :modeToast==='pan'
              ?'Kaydırma modu: Çubuğu kapatmadan rahatça kaydır'
              :'Kalem modu: Yalnızca kalem çizer, parmak kaydırır'}
        </Text>
      </LiquidGlass>}

      {alarmReached&&<LiquidGlass enter="bottom" style={r.smartBanner}>
        <Bell size={19} color={c.apricot}/>
        <View style={{flex:1}}><Text style={r.bannerTitle}>Alarm süresi doldu</Text>
          <Text style={r.bannerSub}>{pauseReason==='alarm'?'Sayaç duraklatıldı.':'Sayaç çalışmaya devam ediyor.'}</Text></View>
        {pauseReason==='alarm'&&<Pressable accessibilityRole="button" onPress={()=>beginSession()} style={r.bannerCta}><Text style={r.bannerCtaText}>Devam et</Text></Pressable>}
        <Pressable accessibilityRole="button" onPress={()=>setAlarmReached(false)} style={r.bannerGhost}><Text style={r.bannerGhostText}>Kapat</Text></Pressable>
      </LiquidGlass>}

      {sketchCandidate&&<LiquidGlass enter="bottom" style={r.smartBanner}>
        <View style={{flex:1}}><Text style={r.bannerTitle}>Eskiz tanındı</Text><Text style={r.bannerSub}>İstersen düzgün geometrik şekle dönüştür.</Text></View>
        <View style={s.row}>
          <Pressable onPress={()=>{command({type:'acceptSketch',...sketchCandidate});setSketchCandidate(null);}} style={r.bannerCta}><Text style={r.bannerCtaText}>Dönüştür</Text></Pressable>
          <Pressable onPress={()=>setSketchCandidate(null)} style={r.bannerGhost}><Text style={r.bannerGhostText}>Doğal kalsın</Text></Pressable>
        </View>
      </LiquidGlass>}

      {textSel&&<LiquidGlass enter="bottom" style={r.smartBanner}>
        <Text numberOfLines={1} style={[r.bannerTitle,{flex:1}]}>“{textSel.text}”</Text>
        <View style={s.row}>
          <Pressable onPress={()=>{command({type:'applyTextMarkup',kind:'highlighter',...textSel});setTextSel(null);}} style={r.bannerCta}><Text style={r.bannerCtaText}>Vurgula</Text></Pressable>
          <Pressable onPress={()=>{command({type:'applyTextMarkup',kind:'underline',...textSel});setTextSel(null);}} style={r.bannerGhost}><Text style={r.bannerGhostText}>Altını çiz</Text></Pressable>
          <Pressable onPress={()=>{command({type:'applyTextMarkup',kind:'strike',...textSel});setTextSel(null);}} style={r.bannerGhost}><Text style={r.bannerGhostText}>Üstünü çiz</Text></Pressable>
        </View>
      </LiquidGlass>}

      {(selectedInfo.item||selectedInfo.group)&&<LiquidGlass enter="bottom" style={r.smartBanner}>
        <Text style={[r.bannerTitle,{marginRight:6}]}>{selectedInfo.item?'Seçili öğe':(selectedInfo.group?.count||0)+' öğe seçili'}</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.row}>
          {selectedInfo.item&&(selectedInfo.item.type==='textbox'||selectedInfo.item.type==='note')&&<Pressable onPress={()=>{
            if(selectedInfo.item.type==='textbox')setEditingText({page:selectedInfo.page,item:selectedInfo.item,isNew:false});
            else setEditingNote({page:selectedInfo.page,item:selectedInfo.item,isNew:false});
          }} style={r.bannerCta}><Text style={r.bannerCtaText}>Düzenle</Text></Pressable>}
          <Pressable onPress={()=>{command({type:'copySelected'});setHasClipboard(true);}} style={r.bannerGhost}><Copy size={13} color="#FAF5FF"/><Text style={r.bannerGhostText}>Kopyala</Text></Pressable>
          <Pressable onPress={()=>command({type:'duplicateSelected'})} style={r.bannerGhost}><Text style={r.bannerGhostText}>Çoğalt</Text></Pressable>
          {hasClipboard&&<Pressable onPress={()=>command({type:'pasteClipboard'})} style={r.bannerGhost}><Clipboard size={13} color="#FAF5FF"/><Text style={r.bannerGhostText}>Yapıştır</Text></Pressable>}
          {selectedInfo.item&&selectedInfo.item.type!=='textbox'&&selectedInfo.item.type!=='note'&&(selectedInfo.item.stroke||selectedInfo.item.color)&&
            <Pressable onPress={()=>setOpenDropdown(d=>d==='selProps'?null:'selProps')} style={r.bannerGhost}><Text style={r.bannerGhostText}>Özellikler</Text></Pressable>}
          <Pressable onPress={()=>command({type:'deleteSelected'})} style={[r.bannerGhost,{backgroundColor:'rgba(220,38,38,0.45)'}]}><Trash2 size={13} color="#FAF5FF"/><Text style={r.bannerGhostText}>Sil</Text></Pressable>
        </ScrollView>
      </LiquidGlass>}
    </View>}

    {/* SELECTED OBJECT PROPERTIES POPOVER */}
    {!sharing&&openDropdown==='selProps'&&selectedInfo.item&&<View style={[r.popoverPos,{bottom:insets.bottom+116,right:insets.right+12}]}>
      <LiquidGlass enter="bottom" style={[r.popCard,{width:288}]}>
        <View style={s.between}>
          <Text style={r.popTitle}>Öğe Özellikleri</Text>
          <Pressable onPress={()=>setOpenDropdown(null)} style={r.popClose}><X size={14} color="#FAF5FF"/></Pressable>
        </View>
        {(selectedInfo.item.stroke!==undefined||selectedInfo.item.color!==undefined)&&<>
          <Text style={r.popMeta}>Kenarlık / Renk</Text>
          <View style={s.row}>
            {SHAPE_COLORS.filter(x=>x.hex!=='transparent').map(sw=>{
              const cur=selectedInfo.item.stroke??selectedInfo.item.color;
              return <Pressable key={sw.hex} onPress={()=>{
                const next=selectedInfo.item.stroke!==undefined?{...selectedInfo.item,stroke:sw.hex}:{...selectedInfo.item,color:sw.hex};
                command({type:'upsertItem',page:selectedInfo.page,item:next});
              }} style={[r.swatchOuter,cur===sw.hex&&r.swatchActive]}>
                <View style={[r.swatchDot,{backgroundColor:sw.hex}]}/>
              </Pressable>;
            })}
          </View>
        </>}
        {(selectedInfo.item.type==='rect'||selectedInfo.item.type==='circle'||selectedInfo.item.type==='freeform')&&<>
          <Text style={r.popMeta}>Dolgu</Text>
          <View style={s.row}>
            {SHAPE_COLORS.map(sw=><Pressable key={sw.hex} onPress={()=>command({type:'upsertItem',page:selectedInfo.page,item:{...selectedInfo.item,fill:sw.hex}})} style={[r.swatchOuter,selectedInfo.item.fill===sw.hex&&r.swatchActive]}>
              <View style={[r.swatchDot,{backgroundColor:sw.hex==='transparent'?'#FFFFFF':sw.hex,borderStyle:sw.hex==='transparent'?'dashed':'solid'}]}/>
            </Pressable>)}
          </View>
        </>}
        <InkPreviewCard
          mode={selectedInfo.item.type==='rect'||selectedInfo.item.type==='circle'||selectedInfo.item.type==='freeform'||selectedInfo.item.type==='line'||selectedInfo.item.type==='arrow'?'shape':'stroke'}
          color={selectedInfo.item.stroke??selectedInfo.item.color??'#6b21a8'}
          fill={selectedInfo.item.fill??'transparent'}
          thickness={selectedInfo.item.thickness??2.5}
          opacity={selectedInfo.item.opacity??1}
          styleId={selectedInfo.item.style??'solid'}
        />
        <DragSlider label="Çizgi kalınlığı" valueText={`${Number(selectedInfo.item.thickness??2.5).toFixed(1)} pt`}
          value={Number(selectedInfo.item.thickness??2.5)} min={0.8} max={14} step={0.2}
          accent={sliderAccent(selectedInfo.item.stroke??selectedInfo.item.color)}
          onChange={thickness=>setSelectedInfo(prev=>prev.item?{...prev,item:{...prev.item,thickness}}:prev)}
          onCommit={thickness=>{
            if(!selectedInfo.item)return;
            command({type:'upsertItem',page:selectedInfo.page,item:{...selectedInfo.item,thickness}});
          }}/>
        <DragSlider label="Opaklık" valueText={`%${Math.round((selectedInfo.item.opacity??1)*100)}`}
          value={Number(selectedInfo.item.opacity??1)} min={0.15} max={1} step={0.05}
          accent={sliderAccent(selectedInfo.item.stroke??selectedInfo.item.color)}
          onChange={opacity=>setSelectedInfo(prev=>prev.item?{...prev,item:{...prev.item,opacity}}:prev)}
          onCommit={opacity=>{
            if(!selectedInfo.item)return;
            command({type:'upsertItem',page:selectedInfo.page,item:{...selectedInfo.item,opacity}});
          }}/>
      </LiquidGlass>
    </View>}

    {/* BOTTOM PAGE STEPPER */}
    <Animated.View pointerEvents={barVisible&&!sharing?'box-none':'none'} style={[r.bottom,{bottom:insets.bottom+10,left:insets.left+10,right:insets.right+10,opacity:chromeAnim,transform:[{translateY:chromeAnim.interpolate({inputRange:[0,1],outputRange:[20,0]})}]}]}>
      {page>0&&<View style={r.bottomControls}>
      <View {...pagerResponder.panHandlers}>
      <LiquidGlass style={r.bottomPagePill}>
        {toolBtn(ChevronLeft,pageStep===2?'Önceki iki sayfa':'Önceki sayfa',false,()=>flipPage(-1),{disabled:firstPage<=1})}
        <Pressable ref={tref('page')} collapsable={false} accessibilityRole="button" accessibilityLabel="Hızlı sayfaya git" onPress={()=>{setJumpDraft(String(page));setOpenDropdown(v=>v==='jump'?null:'jump');}} style={r.counterPill}>
          <Text style={r.counter}>{pageCountLabel}</Text>
        </Pressable>
        {toolBtn(ChevronRight,pageStep===2?'Sonraki iki sayfa':'Sonraki sayfa',false,()=>flipPage(1),{disabled:lastPage>=total})}
      </LiquidGlass>
      </View>
      <View ref={tref('zoom')} collapsable={false}>
      <LiquidGlass style={r.bottomPagePill}>
        {toolBtn(ZoomOut,'Uzaklaştır',false,()=>zoomBy(-0.25),{disabled:zoom<=0.5})}
        {toolBtn(ZoomIn,'Yakınlaştır',false,()=>zoomBy(0.25),{disabled:zoom>=4})}
      </LiquidGlass>
      </View>
      </View>}
    </Animated.View>

    {barVisible&&!sharing&&openDropdown==='jump'&&<View style={[r.popoverPos,{bottom:Math.max(insets.bottom,keyboardInset)+60,alignSelf:'center'}]}>
      <LiquidGlass enter="bottom" style={[r.popCard,{width:220}]}>
        <Text style={r.popTitle}>Hızlı sayfaya git</Text>
        <View style={r.popRow}>
          <TextInput accessibilityLabel="Sayfa numarası" style={r.hexInput} keyboardType="number-pad"
            value={jumpDraft} onChangeText={value=>setJumpDraft(value.replace(/\D/g,''))}
            maxLength={String(total).length} autoFocus selectTextOnFocus onSubmitEditing={jumpToPage}/>
          <Button title="Git" onPress={jumpToPage} disabled={Number(jumpDraft)<1||Number(jumpDraft)>total}/>
        </View>
        <Text style={r.popMeta}>1–{total}</Text>
      </LiquidGlass>
    </View>}

    {/* SIDEBAR DRAWER */}
    {sidebarOpen&&<SidebarDrawer
      tab={sidebarTab} setTab={setSidebarTab} onClose={()=>setSidebarOpen(false)}
      page={page} total={total} thumbs={thumbs} pageNumbers={pageNumbers}
      onViewableItemsChanged={onViewableItemsChanged} viewabilityConfig={viewabilityConfig}
      onGoPage={p=>{command({type:'page',page:p});}}
      docInfo={docInfo} onGoDest={dest=>command({type:'goDest',dest})}
      searchQuery={searchQuery} setSearchQuery={setSearchQuery}
      onSearch={()=>command({type:'search',query:searchQuery})}
      searchResults={searchResults}
      onPickSearchPage={p=>command({type:'focusSearchPage',page:p})}
      annotationCount={countAnnotations(annotationsRef.current)}
      bookName={book.name} insets={insets}
    />}

    {/* Annotation editors */}
    {editingText&&<TextBoxModal
      draftItem={editingText.item}
      onCancel={()=>setEditingText(null)}
      onDelete={editingText.isNew?undefined:()=>{command({type:'deleteItem',page:editingText.page,id:editingText.item.id});setEditingText(null);}}
      onSave={item=>{command({type:'upsertItem',page:editingText.page,item});const restore=editingText.isNew?(prevToolBeforeTextRef.current||'select'):'select';setEditingText(null);selectTool(restore);}}
    />}

    {editingNote&&<NoteModal
      draftItem={editingNote.item} isNew={editingNote.isNew}
      onCancel={()=>setEditingNote(null)}
      onDelete={editingNote.isNew?undefined:()=>{command({type:'deleteItem',page:editingNote.page,id:editingNote.item.id});setEditingNote(null);}}
      onSave={item=>{command({type:'upsertItem',page:editingNote.page,item});setEditingNote(null);selectTool('select');}}
    />}

    {tourOffer&&!tour&&!sharing&&<ReaderTourOffer onStart={startTour} onSkip={skipTourOffer}/>}
    {tour&&<ReaderTourOverlay key={tour.steps[tour.index].id} step={tour.steps[tour.index]} index={tour.index} total={tour.steps.length}
      getTarget={name=>tourRefs[name]} onBack={()=>stepTour(-1)} onNext={()=>stepTour(1)} onClose={finishTour}/>}

    {/* KARALAMA ALANI (Plus) */}
    {plusActive&&scratchMounted&&page>0&&!sharing&&(()=>{
      // Karalama kâğıdı artık altta sabit değil: tutamacından istediğin yere sürüklenir, köşeden büyütülüp küçültülebilir.
      const sw=Math.min(scratchSize.w,width-24),sh=Math.min(scratchSize.h,height*0.8);
      return <DraggableOverlay preferredPosition={scratchPos} width={sw} bounds={panelBounds} zIndex={44}
        onPositionChange={p=>{scratchPos.current=p;}}
        defaultPoint={{x:panelBounds.right-sw,y:Math.max(panelBounds.top,panelBounds.bottom-sh-70)}}>
        {handlers=><Animated.View pointerEvents={scratchOpen?'auto':'none'} style={[r.scratchCard,{height:sh,backgroundColor:rc.paper,borderColor:rc.edge,opacity:scratchAnim,
          transform:[{translateY:scratchAnim.interpolate({inputRange:[0,1],outputRange:[16,0]})},{scale:scratchAnim.interpolate({inputRange:[0,1],outputRange:[0.95,1]})}]}]}>
          <Scratchpad bookId={book.id} page={page} cardSize={{w:sw,h:sh}} dragHandlers={handlers}
            onResize={setScratchSize} onClose={()=>setScratchOpen(false)}/>
        </Animated.View>}
      </DraggableOverlay>;
    })()}

    {/* DENEME: PDF'e bağlı optik form */}
    {runningExam&&!isNotebook&&!examOpen&&!keyPick&&!sharing&&<EntryMotion from="top" style={{position:'absolute',zIndex:40,top:insets.top+64,right:insets.right+12}}>
      <ExamChip exam={runningExam} onPress={openExam} color="#FFFFFF" textStyle={r.examChipText}
        style={[r.examChip,{position:'relative',top:0,right:0,backgroundColor:rc.plumBright,borderBottomColor:rc.plumEdge}]}/>
    </EntryMotion>}
    {examMounted&&(()=>{
      const dock=examMode==='dock'||examMode==='side';
      const wideSide=examMode==='side';
      const dockList=Math.max(110,height-insets.top-insets.bottom-64-150);
      return <Animated.View pointerEvents={examOpen&&!sharing?'auto':'none'}
        accessibilityViewIsModal={examOpen}
        style={[r.examSheet,dock?r.examDock:null,wideSide&&{width:Math.min(320,width-24)},
          dock?{top:insets.top+64,right:insets.right+6,maxHeight:height-insets.top-insets.bottom-72}
            :{maxHeight:height*0.62,paddingBottom:insets.bottom+12,left:insets.left+8,right:insets.right+8},
          {backgroundColor:rc.paper,borderColor:rc.edge,opacity:examAnim,
            transform:dock?[{translateX:examAnim.interpolate({inputRange:[0,1],outputRange:[120,0]})}]
              :[{translateY:examAnim.interpolate({inputRange:[0,1],outputRange:[80,0]})}]}]}>
        {!dock&&<View style={r.examGrip}/>}
        <View style={[s.between,dock&&{justifyContent:'flex-end',marginBottom:2}]}>
          {!dock&&<Text accessibilityRole="header" style={[s.title,{color:rc.ink}]}>Deneme</Text>}
          <Pressable accessibilityRole="button" accessibilityLabel="Optik formu kapat" onPress={closeExam} hitSlop={8} style={({pressed})=>[dock?r.examDockClose:r.close,pressed&&s.pressed]}>
            <X size={dock?16:21} color={rc.plum}/>
          </Pressable>
        </View>
        <View style={{paddingTop:dock?0:8}}>
          <ExamPanel embedded plus={plusActive} onNeedPlus={closeExam} bookId={book.id} bookTitle={book.name} bookSubject={book.subject} bookTag={book.tag} onGoPage={p=>command({type:'page',page:p})} onPickKeyPage={startKeyPagePick}
            onMode={setExamMode} maxListHeight={dock?dockList:Math.min(Math.round(height*0.3),5*44)}/>
        </View>
      </Animated.View>;
    })()}

    {/* SHARE MODAL */}
    {sharing&&<Animated.View style={[r.shareBackdrop,{opacity:shareAnim}]} accessibilityViewIsModal>
      <Pressable style={StyleSheet.absoluteFill} onPress={closeShare} accessibilityElementsHidden/>
      <ScrollView contentContainerStyle={[r.shareScroll,{paddingTop:insets.top+14,paddingBottom:insets.bottom+14,paddingLeft:insets.left+12,paddingRight:insets.right+12}]}>
        <Animated.View style={[r.sharePanel,{transform:[{translateY:shareAnim.interpolate({inputRange:[0,1],outputRange:[22,0]})},{scale:shareAnim.interpolate({inputRange:[0,1],outputRange:[0.94,1]})}]}]}>
          <SurfaceWash from="#F3EEFA" to="#FAF7F2" strength={.64} fade={.24}/>
          <View style={s.between}><Text accessibilityRole="header" style={s.title}>Kitabı paylaş</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Okuyucuya dön" onPress={closeShare} style={({pressed})=>[r.close,pressed&&s.pressed]}>
              <X size={21} color={c.plum}/>
            </Pressable>
          </View>
          <View style={[s.book,r.shareBook]}><Cover seed={book.name.length}/><View style={r.bookInfo}><Text style={s.bookTitle}>{book.name}</Text><Text style={s.meta}>{subjectLabel}</Text></View></View>
          <View style={r.versions}><Text style={s.field}>Paylaşılacak sürüm</Text>
            <View style={s.row}>{[true,false].map(v=><Button key={String(v)} selected={marked===v} icon={v?PenLine:FileIcon} title={v?'Çizimlerimle':'Temiz Kopya'} disabled={busy} onPress={()=>{setMarked(v);qrShare.stop();}}/>)}</View>
          </View>
          {shareProgress&&<TransferProgress upload {...shareProgress}/>}
          {!!link&&<EntryMotion style={r.qrCard}><View style={r.qrCode}><QRCode value={link} size={160} quietZone={12}/></View><Text style={[s.meta,r.center]}>İndirme bitene kadar bu ekranı açık tut. Yalnızca güvendiğin Wi-Fi ağında paylaş.</Text></EntryMotion>}
          <View style={r.shareActions}>
            <Button title={busy?'Hazırlanıyor…':'QR ile paylaş'} icon={QrCode} primary disabled={busy||!page} onPress={()=>share(true)}/>
            <Button title={busy?'Hazırlanıyor…':'PDF olarak gönder'} icon={Share2} disabled={busy||!page} onPress={()=>share(false)}/>
          </View>
          <View style={r.roadmapPill}>
            <Bluetooth size={15} color={c.plum}/>
            <Text style={r.roadmapText}>Bluetooth ile doğrudan eşleşme mobil yol haritasında planlandı.</Text>
          </View>
        </Animated.View>
      </ScrollView>
    </Animated.View>}
  </View>;
}

const r=StyleSheet.create({
  screen:{flex:1,backgroundColor:'#191520'},
  topWrap:{position:'absolute',gap:6,zIndex:20},
  topBar:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8},
  leftCluster:{flex:1,minWidth:0,flexShrink:1,flexDirection:'row',alignItems:'center',borderRadius:24,padding:3,gap:2},
  rightCluster:{flexDirection:'row',alignItems:'center',flexShrink:1,borderRadius:24,padding:3,gap:2},
  titleWrap:{flex:1,paddingRight:8,minWidth:0},
  name:{color:'#FAF5FF',fontSize:13,fontWeight:'700'},
  subName:{color:'#D8C7E6',fontSize:11,fontWeight:'600',fontVariant:['tabular-nums']},
  inkTray:{width:'100%',alignSelf:'center',gap:INK_TRAY_ROW_GAP,borderRadius:18,padding:INK_TRAY_PADDING,
    backgroundColor:'#241D30',borderWidth:1,borderColor:'#52445D',boxShadow:'0 6px 20px #0D081B52'},
  inkTrayRow:{flexDirection:'row',alignItems:'center',justifyContent:'center',gap:3},
  inkTraySecondRow:{borderTopWidth:StyleSheet.hairlineWidth,borderTopColor:'#52445D'},
  widgetGrip:{width:22,minHeight:38,alignItems:'center',justifyContent:'center'},
  inkAction:{minWidth:0,width:INK_ACTION_SIZE,height:INK_ACTION_SIZE,borderRadius:12,paddingHorizontal:0,
    flexShrink:1,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:4},
  inkActionLabeled:{width:76},
  inkActionLabel:{color:'#FAF5FF',fontSize:11,fontWeight:'700',flexShrink:1},
  inkActionLabelActive:{color:c.apricot},
  panBtn:{backgroundColor:'#312540',borderWidth:1,borderColor:'#5B4970'},
  panBtnLabeled:{width:72},
  panBtnActive:{backgroundColor:'#213058',borderColor:'#7DD3FC'},
  modeSwitch:{width:112,height:INK_ACTION_SIZE,borderRadius:14,padding:3,gap:2,flexDirection:'row',alignItems:'center',
    backgroundColor:'#1B1426',borderWidth:1,borderColor:'#5B4970',flexShrink:1},
  modeSwitchCompact:{width:64},
  modeSegment:{height:'100%',borderRadius:10,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:4},
  modeSegmentIdle:{width:26},
  modeSegmentFingerActive:{flex:1,paddingHorizontal:5,backgroundColor:'#4F2F61',borderWidth:1,borderColor:c.apricot},
  modeSegmentPenActive:{flex:1,paddingHorizontal:5,backgroundColor:'#213058',borderWidth:1,borderColor:'#7DD3FC'},
  modeSegLabel:{fontSize:11,fontWeight:'800',flexShrink:1},
  inkButton:{width:INK_ACTION_SIZE,height:INK_ACTION_SIZE,flexShrink:1,borderRadius:13,alignItems:'center',justifyContent:'center',gap:2,
    borderWidth:1,borderColor:'transparent'},
  inkButtonActive:{backgroundColor:'#493958'},
  inkButtonExpanded:{borderColor:c.apricot},
  inkToolGlyph:{flexDirection:'row',alignItems:'center',justifyContent:'center',gap:1},
  chevronUp:{transform:[{rotate:'180deg'}]},
  inkIndicator:{width:14,height:2,borderRadius:1},
  paletteButton:{height:INK_ACTION_SIZE,width:INK_ACTION_SIZE,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:3,borderRadius:12},
  paletteChip:{width:22,height:22,borderRadius:11,borderWidth:1.5,borderColor:'#E7D8EF'},
  colorGrid:{flexDirection:'row',flexWrap:'wrap',gap:3},
  hexInput:{minWidth:0,flex:1,minHeight:42,paddingHorizontal:10,borderWidth:1,borderColor:'#766485',borderRadius:12,color:'#FAF5FF',fontVariant:['tabular-nums']},
  bottomControls:{flexDirection:'row',justifyContent:'center',alignItems:'center',gap:8},
  toolBtn:{minWidth:36,height:36,paddingHorizontal:6,borderRadius:18,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:2,position:'relative'},
  toolBtnActive:{backgroundColor:'rgba(107,33,168,0.85)'},
  accentBtn:{backgroundColor:c.apricot},
  pressed:{opacity:0.8,transform:[{scale:0.95}]},
  disabled:{opacity:0.38},
  questionHost:{position:'absolute',alignItems:'center',zIndex:30},
  questionPill:{flexDirection:'row',alignItems:'center',flexWrap:'wrap',gap:6,paddingHorizontal:8,paddingVertical:7,borderRadius:20,maxWidth:520,width:'100%',alignSelf:'center'},
  solveTop:{flexDirection:'row',alignItems:'center',gap:8,width:'100%'},
  reasonChips:{flexDirection:'row',flexWrap:'wrap',gap:6},
  reasonChip:{paddingHorizontal:10,paddingVertical:6,borderRadius:12,borderWidth:1.5,borderBottomWidth:3,borderColor:'rgba(255,255,255,0.28)',backgroundColor:'rgba(255,255,255,0.10)'},
  reasonChipText:{color:'#FAF5FF',fontSize:12,fontWeight:'800'},
  questionNav:{width:36,height:36,borderRadius:12,alignItems:'center',justifyContent:'center',backgroundColor:'rgba(255,255,255,0.10)'},
  questionMid:{flex:1,minWidth:0,alignItems:'center'},
  questionTitle:{color:'#FAF5FF',fontSize:13,fontWeight:'800'},
  questionFab:{flexDirection:'row',alignItems:'center',paddingLeft:4,paddingRight:4,paddingVertical:4,borderRadius:22,backgroundColor:'rgba(40,28,52,0.92)',borderWidth:1.5,borderColor:'rgba(255,255,255,0.22)',borderBottomWidth:5,borderBottomColor:'rgba(0,0,0,0.45)'},
  questionFabGrip:{paddingHorizontal:5,paddingVertical:8},
  questionFabButton:{flexDirection:'row',alignItems:'center',gap:6,paddingHorizontal:8,paddingVertical:6},
  questionFabText:{color:'#FAF5FF',fontSize:13,fontWeight:'800'},
  dot:{position:'absolute',top:6,right:6,width:7,height:7,borderRadius:3.5,backgroundColor:c.apricot},
  popoverPos:{position:'absolute',zIndex:35,maxWidth:'92%'},
  movableInkPanel:{position:'absolute',left:0,top:0,zIndex:38},
  panelHeading:{flexDirection:'row',alignItems:'center',gap:5},
  gripArea:{flex:1,minWidth:0,minHeight:40,flexDirection:'row',alignItems:'center',gap:8},
  popCard:{borderRadius:22,padding:13,gap:9,minWidth:210},
  inkPopover:{backgroundColor:'#2D223A'},
  popTitle:{color:'#FAF5FF',fontSize:13,fontWeight:'800'},
  popMeta:{color:'#D8C7E6',fontSize:11,fontWeight:'700'},
  popClose:{width:28,height:28,borderRadius:14,backgroundColor:'rgba(255,255,255,0.12)',alignItems:'center',justifyContent:'center'},
  popRow:{flexDirection:'row',alignItems:'center',gap:8},
  popLabel:{color:'#FAF5FF',fontSize:13,fontWeight:'600'},
  gridWrap:{flexDirection:'row',flexWrap:'wrap',gap:6},
  toolsScroll:{flexGrow:0,flexShrink:1},
  toolMenuList:{gap:7},
  toolGroups:{gap:10},
  toolGroup:{gap:6},
  toolGroupTitle:{color:'#D8C7E6',fontSize:11,fontWeight:'800',letterSpacing:0.4,textTransform:'uppercase'},
  toolTiles:{flexDirection:'row',flexWrap:'wrap',gap:6},
  toolTile:{width:'31.6%',minHeight:62,alignItems:'center',justifyContent:'center',gap:4,paddingVertical:8,paddingHorizontal:4,borderRadius:13,borderWidth:1,backgroundColor:'#F5E8FF12',borderColor:'#F5E8FF26'},
  toolTileLabel:{color:'#FAF5FF',fontSize:11,fontWeight:'700',textAlign:'center'},
  toolMenuItem:{minHeight:52,flexDirection:'row',alignItems:'center',gap:9,padding:7,borderRadius:13,borderWidth:1,
    backgroundColor:'#F5E8FF12',borderColor:'#F5E8FF26'},
  toolMenuIcon:{width:34,height:34,borderRadius:10,backgroundColor:'#F5E8FF15',alignItems:'center',justifyContent:'center'},
  toolMenuText:{flex:1,minWidth:0,gap:2},
  shapeChoice:{flexGrow:1,flexBasis:'44%',minHeight:61,justifyContent:'center'},
  shapeTile:{flexDirection:'row',alignItems:'center',gap:5,paddingHorizontal:10,paddingVertical:8,borderRadius:12,backgroundColor:'rgba(255,255,255,0.09)',borderWidth:1,borderColor:'rgba(255,255,255,0.14)'},
  shapeTileActive:{backgroundColor:'rgba(107,33,168,0.85)',borderColor:c.apricot},
  shapeLbl:{color:'#FAF5FF',fontSize:12,fontWeight:'700'},
  segBtn:{paddingHorizontal:10,paddingVertical:6,borderRadius:11,backgroundColor:'rgba(255,255,255,0.10)',borderWidth:1,borderColor:'rgba(255,255,255,0.14)'},
  segBtnActive:{backgroundColor:'rgba(107,33,168,0.85)',borderColor:c.apricot},
  segText:{color:'#FAF5FF',fontSize:11,fontWeight:'700'},
  strokeChoices:{flexDirection:'row',gap:6},
  strokeTile:{flex:1,minWidth:0,height:44,borderWidth:1,borderRadius:12,borderColor:'#79678B',
    backgroundColor:'#392C49',alignItems:'center',justifyContent:'center'},
  strokeTileActive:{borderColor:c.apricot,backgroundColor:'#533969'},
  strokeSample:{width:'63%',borderRadius:12,backgroundColor:'#F2E6FA'},
  strokeSampleActive:{backgroundColor:c.apricot},
  eraserSample:{borderWidth:1.2,borderRadius:20,borderColor:'#F2E6FA',backgroundColor:'rgba(242,230,250,0.10)'},
  eraserSampleActive:{borderColor:c.apricot,backgroundColor:'rgba(255,197,158,0.17)'},
  swatchOuter:{width:34,height:34,borderRadius:17,alignItems:'center',justifyContent:'center',borderWidth:2,borderColor:'transparent'},
  swatchActive:{borderColor:'#FAF5FF',backgroundColor:'rgba(255,255,255,0.16)'},
  swatchDot:{width:22,height:22,borderRadius:11,borderWidth:1,borderColor:'rgba(255,255,255,0.45)'},
  studyClock:{color:c.apricot,fontSize:18,fontWeight:'800',fontVariant:['tabular-nums']},
  timerReadout:{alignItems:'center',justifyContent:'center',gap:3,padding:10,borderRadius:13,backgroundColor:'rgba(255,255,255,0.07)'},
  timerDetailsButton:{minHeight:42,flexDirection:'row',alignItems:'center',gap:8,paddingHorizontal:10,borderRadius:12,backgroundColor:'rgba(255,255,255,0.09)'},
  scopeBtn:{minHeight:38,borderRadius:12,paddingHorizontal:12,justifyContent:'center',backgroundColor:'rgba(255,255,255,0.10)',borderWidth:1,borderColor:'rgba(255,255,255,0.16)'},
  scopeText:{color:'#FAF5FF',fontSize:12,fontWeight:'600',textAlign:'center'},
  studyCta:{minHeight:40,borderRadius:14,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:7,paddingHorizontal:14},
  startBtn:{backgroundColor:c.apricot},runningBtn:{backgroundColor:'#F6EBFF'},
  startBtnText:{color:'#291D35',fontSize:13,fontWeight:'700'},
  liveDot:{width:8,height:8,borderRadius:4,backgroundColor:c.apricot},
  floatingBadge:{position:'absolute',zIndex:15},
  pillGlass:{paddingHorizontal:12,paddingVertical:7,borderRadius:18},
  floatingBadgeText:{color:'#FAF5FF',fontSize:12,fontWeight:'700',fontVariant:['tabular-nums']},
  ambientTimer:{flexDirection:'row',alignItems:'center',gap:2,paddingHorizontal:4,borderRadius:20},
  timerChip:{flexDirection:'row',alignItems:'center',gap:6,paddingLeft:2,paddingRight:8,height:34,borderRadius:17,backgroundColor:'rgba(28,20,40,0.9)',borderWidth:1,borderColor:'rgba(216,180,254,0.2)'},
  timerGrip:{width:16,height:30,alignItems:'center',justifyContent:'center'},
  timerDot:{width:7,height:7,borderRadius:4},
  timerTap:{minHeight:34,justifyContent:'center',paddingHorizontal:2},
  timerText:{color:'#FAF5FF',fontSize:14,fontWeight:'800',fontVariant:['tabular-nums'],letterSpacing:0.3},
  ambientTimeButton:{flexDirection:'row',alignItems:'center',gap:7,paddingHorizontal:8,minHeight:38},
  ambientTimerText:{color:'#FAF5FF',fontSize:13,fontWeight:'700',fontVariant:['tabular-nums']},
  bannerHost:{position:'absolute',alignItems:'center',gap:8,zIndex:25},
  toastPill:{flexDirection:'row',alignItems:'center',gap:7,paddingHorizontal:14,paddingVertical:9,borderRadius:18},
  smartBanner:{width:'100%',maxWidth:620,flexDirection:'row',alignItems:'center',flexWrap:'wrap',gap:8,padding:11,borderRadius:20},
  bannerTitle:{color:'#FAF5FF',fontSize:13,fontWeight:'800'},
  bannerSub:{color:'#DFD0ED',fontSize:12},
  bannerCta:{paddingHorizontal:12,paddingVertical:8,borderRadius:12,backgroundColor:c.apricot},
  bannerCtaText:{color:'#291D35',fontSize:12,fontWeight:'800'},
  bannerGhost:{flexDirection:'row',alignItems:'center',gap:5,paddingHorizontal:10,paddingVertical:8,borderRadius:12,backgroundColor:'rgba(255,255,255,0.14)',borderWidth:1,borderColor:'rgba(255,255,255,0.22)'},
  bannerGhostText:{color:'#FAF5FF',fontSize:12,fontWeight:'700'},
  bottom:{position:'absolute',alignItems:'center',zIndex:15},
  bottomPagePill:{flexDirection:'row',alignItems:'center',borderRadius:24,padding:3,gap:2},
  counterPill:{minHeight:34,justifyContent:'center',paddingHorizontal:8,borderRadius:17},
  counter:{color:'#FAF5FF',fontSize:13,fontWeight:'700',fontVariant:['tabular-nums']},
  label:{color:'#FFF6FF',fontSize:17,fontWeight:'700'},
  detail:{color:'#E2D6EA',textAlign:'center'},
  feedback:{...StyleSheet.absoluteFill,backgroundColor:'#191520',alignItems:'center',justifyContent:'center',padding:24,gap:14},
  examChip:{position:'absolute',zIndex:40,flexDirection:'row',alignItems:'center',gap:6,paddingHorizontal:12,paddingVertical:7,borderRadius:16,borderBottomWidth:4},
  examChipText:{color:'#FFFFFF',fontWeight:'900',fontSize:13,fontVariant:['tabular-nums']},
  examDock:{width:178,padding:8,borderTopLeftRadius:22,borderTopRightRadius:22,borderBottomLeftRadius:22,borderBottomRightRadius:22,borderWidth:1.5,borderBottomWidth:4,bottom:undefined},
  examDockClose:{width:26,height:26,borderRadius:13,alignItems:'center',justifyContent:'center'},
  scratchCard:{borderRadius:20,borderWidth:1.5,borderBottomWidth:4,padding:10,boxShadow:'0 10px 28px #0D081B88'},
  scratchPanel:{position:'absolute',bottom:0,zIndex:44,borderTopLeftRadius:26,borderTopRightRadius:26,borderWidth:1.5,borderBottomWidth:0,padding:12,boxShadow:'0 -8px 24px #0D081B66'},
  examGrip:{alignSelf:'center',width:44,height:5,borderRadius:3,backgroundColor:'#CFC0E3',marginBottom:6},
  examSheet:{position:'absolute',bottom:0,zIndex:45,borderTopLeftRadius:26,borderTopRightRadius:26,borderWidth:1.5,borderBottomWidth:0,padding:14,boxShadow:'0 -8px 24px #0D081B66'},
  shareBackdrop:{...StyleSheet.absoluteFill,backgroundColor:'#1A1125B8',zIndex:50},
  shareScroll:{flexGrow:1,justifyContent:'center'},
  sharePanel:{alignSelf:'center',width:'100%',maxWidth:520,overflow:'hidden',padding:16,gap:14,borderRadius:29,borderWidth:1.5,borderBottomWidth:4,borderColor:'#FFFFFFCC',borderBottomColor:'#D2C2E6',backgroundColor:'#FAF7F2F6'},
  close:{width:44,height:44,borderRadius:22,alignItems:'center',justifyContent:'center',backgroundColor:c.paper,borderWidth:1.5,borderBottomWidth:3,borderColor:c.edge},
  shareBook:{backgroundColor:'#FFFDF9'},bookInfo:{flex:1,gap:4},
  versions:{gap:9,padding:12,borderRadius:18,borderWidth:1.5,borderBottomWidth:4,borderColor:c.line,borderBottomColor:c.edge,backgroundColor:c.lavender},
  qrCard:{gap:10,alignItems:'center',padding:12,borderRadius:19,borderWidth:1.5,borderBottomWidth:4,borderColor:c.line,borderBottomColor:c.edge,backgroundColor:c.lavender},
  qrCode:{borderRadius:13,overflow:'hidden',backgroundColor:'#FFF'},
  center:{textAlign:'center'},
  shareActions:{flexDirection:'row',alignItems:'center',flexWrap:'wrap',gap:8},
  roadmapPill:{flexDirection:'row',alignItems:'center',gap:8,paddingHorizontal:12,paddingVertical:9,borderRadius:14,backgroundColor:c.lavender,borderWidth:1,borderColor:c.line},
  roadmapText:{flex:1,color:c.plum,fontSize:12,fontWeight:'600'}
});
