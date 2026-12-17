import {InvitePanel,InviteReturnDialog} from './invite-panel';
import Constants from 'expo-constants';
import {requireOptionalNativeModule} from 'expo';
import React,{startTransition,useCallback,useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react';
import {
  AccessibilityInfo, Alert, Animated, BackHandler, Dimensions, Easing, Image, Keyboard, KeyboardAvoidingView, Modal,
  Platform, Pressable, ScrollView, StatusBar, StyleSheet, Switch, Text, TextInput, View, useWindowDimensions
} from 'react-native';
import { SafeAreaProvider, SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { captureRef, releaseCapture } from 'react-native-view-shot';
import * as Picker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import * as Linking from 'expo-linking';
import * as Sharing from 'expo-sharing';
import { File, Paths } from 'expo-file-system';
import { NOTEBOOK_PAGE_COUNTS, NOTEBOOK_TEMPLATES, createNotebookFile } from './notebook';
import { ShelfDragCard } from './shelf-drag-card';
import { inManualOrder, moveShelfBook } from './shelf-order.cjs';
import QRCode from 'react-native-qrcode-svg';
import { PDFDocument, StandardFonts, degrees, rgb } from 'pdf-lib';
import Reader from './Reader';
import { localShareLink } from './local-share';
import { TransferProgress,useBookReceiver } from './book-transfer';
import { BookCoverCapture } from './BookCoverCapture';
import { duriLine, nextDuriVariant, rollEasterEgg } from './duri-dialogue';
import { DURI_TOUR, DURI_TOUR_VERSION, DuriTourDetail, DuriTourOverlay } from './duri-tour';
import { SetupCheck, SetupGuide, SetupProgress, useSetupMotion } from './setup-motion';
import { PlusModal } from './plus-modal';
import { PlusHomeShortcut, PlusScreen, PlusThemeEditor } from './plus-panel';
import { applyPlusColors,isThemeColor,nextHomeTheme,readThemeLibrary } from './plus-theme';
import { PlusThemeExample } from './plus-theme-example';
import { usePlus } from './use-plus';
import { composeSupport,SUPPORT } from './support';
import {getExpoUpdates,runStartupPrompts} from './startup-prompts';
import {useStoreReview} from './use-store-review';
import {resolvePolicies} from './legal-content.cjs';
import { countAnnotations, exportAnnotatedPdf, normalizeAnnotations } from './preview-model';
import {
  assertShareable,bookAnnotationsState,createCategory,dashboard,deleteBook,deleteCategory,fileFor,importBook,moveBook,parseDays,removeGoal,
  renameBook,resetTestSetup,saveBookCover,saveBookCoverStyle,saveCoverPhoto,saveDuriBreak,saveSettings,saveSetup,setGoal,
  openQuestions,solveQuestion,targetForDay,weeklyTargetForGoal,goalWork,goalProgress,
  duriMemory,listReviews,completeReviewStep,removeReview,savePage,REVIEW_STEPS_DAYS,duriPoints
} from './store';
import { ExamPanel } from './exam-panel';
import { PlusFeatureList } from './plus-features';
import { RecapPanel } from './recap-panel';
import { DuriRoomPanel } from './duri-room';
import { setOutfitPlus } from './duri-outfit';
import { cancelNotification,clearExamCountdown,onNotificationOpen,scheduleExamCountdown,scheduleReview } from './notify';
import {
  AmbientCanvas,BookCoverVisual,CollapsibleReveal,CoverPhotoEditor,coverStyleWith,BrandLockup,NotebookTemplatePreview,Button,COVER_THEMES,CategoryChip,Cover,DURI_NAME,EntryMotion,HeroArt,Mark,MascotBubble,
  ProgressRing,ScrollLockContext,SplashPortal,SubjectPill,SurfaceWash,ThemeProvider,MotionProvider,useMotionEnabled,ThemeToggle,
  haptic,s,subjectMeta,themes,useTheme
} from './ui';
import {
  ArrowRight, ArrowUpDown, Bell, BellOff, Bluetooth, CalendarDays, Check, CheckCircle2,
  ArrowDownAZ, ArrowDownZA, GripVertical, ArrowDownUp, ChevronUp, BookOpen, ChevronDown, ChevronLeft, ChevronRight, Clock3, Edit3, Lock, NotebookPen, File as FileIcon, FilePlus2, Flame, FolderOpen, Layers, LibraryBig,
  CalendarClock, HelpCircle, Repeat, Trophy, Minus, Moon, MoreHorizontal, Palette, PenLine, Play, Plus, QrCode, RefreshCw, Settings2,
  Search, Mail, Share2, Sparkles, Star, Sun, Tag, Target, Trash2, TrendingUp, Upload, X
} from 'lucide-react-native';

const legalConfig=Constants.expoConfig?.extra?.derspdfLegal||{};
const policies=resolvePolicies(legalConfig);
const privacyNoticeVersion=4;
const CORE_SUBJECTS=['Matematik','Türkçe'];
const PRESET_SUBJECTS=['Matematik','Türkçe','Fizik','Kimya','Biyoloji','Tarih','Coğrafya','Edebiyat','İngilizce','Geometri','Felsefe','Din Kültürü','Almanca'];
const LIBRARY_SORTS=[
  ['recent','Son açılan',Clock3],
  ['newest','Yeni eklenen',CalendarDays],
  ['az','A–Z',ArrowDownAZ],
  ['za','Z–A',ArrowDownZA],
  ['manual','Elle sırala',GripVertical],
];
const libraryNameOrder=new Intl.Collator('tr',{numeric:true,sensitivity:'base'});
const STUDY_PATHS=[
  {id:'primary',label:'İlkokul',icon:PenLine,grades:[1,2,3,4],subjects:['Türkçe','Matematik','Hayat Bilgisi','Fen Bilimleri','Sosyal Bilgiler','İngilizce','Din Kültürü']},
  {id:'middle',label:'Ortaokul',icon:LibraryBig,grades:[5,6,7,8],subjects:['Türkçe','Matematik','Fen Bilimleri','Sosyal Bilgiler','İnkılap Tarihi','İngilizce','Din Kültürü']},
  {id:'high',label:'Lise',icon:Layers,grades:[9,10,11,12],subjects:['Matematik','Geometri','Edebiyat','Fizik','Kimya','Biyoloji','Tarih','Coğrafya','Felsefe','Din Kültürü','İngilizce','Almanca']},
  {id:'university',label:'Üniversite',icon:FolderOpen,tags:['Vize','Final','Proje'],subjects:['Matematik','İstatistik','Programlama','İngilizce','Fizik','Kimya','Ekonomi','Hukuk']},
  {id:'exam',label:'Sınava hazırlık',icon:Target,exams:['YKS','LGS','KPSS','ALES','DGS','YDS','Diğer'],subjects:['Matematik','Türkçe','Tarih','Coğrafya','İngilizce']},
  {id:'personal',label:'Mesleki ve kişisel gelişim',icon:Sparkles,tags:['Kurs','Uygulama','Tekrar'],subjects:['Yabancı Dil','Mesleki Eğitim','Yazılım','Okuma']},
];

function suggestedSubjects(path,focus){
  if(!path)return PRESET_SUBJECTS;
  if(path.id==='primary'){
    if(focus===1)return ['Türkçe','Matematik','Hayat Bilgisi'];
    if(focus===2)return ['Türkçe','Matematik','Hayat Bilgisi','İngilizce'];
    if(focus===3)return ['Türkçe','Matematik','Hayat Bilgisi','Fen Bilimleri','İngilizce'];
    if(focus===4)return ['Türkçe','Matematik','Fen Bilimleri','Sosyal Bilgiler','İngilizce','Din Kültürü'];
    return path.subjects;
  }
  if(path.id==='middle'){
    if(focus===8)return ['Türkçe','Matematik','Fen Bilimleri','İnkılap Tarihi','İngilizce','Din Kültürü'];
    if(focus>=5&&focus<=7)return ['Türkçe','Matematik','Fen Bilimleri','Sosyal Bilgiler','İngilizce','Din Kültürü'];
    return path.subjects;
  }
  if(path.id==='high'){
    if(focus===9)return ['Matematik','Geometri','Edebiyat','Fizik','Kimya','Biyoloji','Tarih','Coğrafya','Din Kültürü','İngilizce','Almanca'];
    if(focus===10)return ['Matematik','Geometri','Edebiyat','Fizik','Kimya','Biyoloji','Tarih','Coğrafya','Felsefe','Din Kültürü','İngilizce','Almanca'];
    if(focus===11)return ['Matematik','Geometri','Edebiyat','Fizik','Kimya','Biyoloji','Tarih','Coğrafya','Felsefe','Din Kültürü','İngilizce','Almanca'];
    if(focus===12)return ['Matematik','Geometri','Türkçe','Edebiyat','Fizik','Kimya','Biyoloji','Tarih','Coğrafya','Felsefe','Din Kültürü','İngilizce','Almanca'];
    return path.subjects;
  }
  if(path.id==='exam'){
    if(focus==='YKS')return ['Türkçe','Matematik','Geometri','Fizik','Kimya','Biyoloji','Edebiyat','Tarih','Coğrafya','Felsefe','Din Kültürü','İngilizce'];
    if(focus==='LGS')return ['Türkçe','Matematik','Fen Bilimleri','İnkılap Tarihi','İngilizce','Din Kültürü'];
    if(focus==='KPSS')return ['Türkçe','Matematik','Geometri','Tarih','Coğrafya','Vatandaşlık','Güncel Bilgiler','Eğitim Bilimleri'];
    if(focus==='ALES'||focus==='DGS')return ['Türkçe','Matematik','Geometri','Sözel Mantık','Sayısal Mantık'];
    if(focus==='YDS')return ['İngilizce','Kelime','Okuma','Dilbilgisi'];
    return ['Matematik','Türkçe','Geometri','Tarih','Coğrafya','İngilizce'];
  }
  return path.subjects||PRESET_SUBJECTS;
}

function suggestedTags(path,focus){
  if(!path)return [];
  if(path.grades){
    if(!focus)return [];
    if(focus===8)return ['LGS','Okul'];
    if(focus>=11)return ['TYT','AYT'];
    return [`${focus}. sınıf`,'Yazılı'];
  }
  if(path.exams){
    if(!focus)return [];
    if(focus==='YKS')return ['TYT','AYT','Deneme'];
    if(focus==='LGS')return ['LGS','Deneme'];
    if(focus==='Diğer')return ['Konu','Deneme'];
    return [focus,'Deneme'];
  }
  return path.tags;
}
const DEFAULT_SETUP_MINUTES=60;
const QUICK_MINUTES=[30,45,60,90,120];
const REMINDER_TIMES=['17:00','18:00','19:00','20:00','21:00'];
const DURI_LONG_BREAK_MS=15*60000;
const DAYS=[
  {idx:1,short:'Pzt',name:'Pazartesi'},{idx:2,short:'Sal',name:'Salı'},{idx:3,short:'Çar',name:'Çarşamba'},
  {idx:4,short:'Per',name:'Perşembe'},{idx:5,short:'Cum',name:'Cuma'},{idx:6,short:'Cmt',name:'Cumartesi'},{idx:0,short:'Paz',name:'Pazar'}
];

function formatDuration(ms){
  if(!ms||ms<=0)return '0 dk';
  if(ms<60000)return Math.floor(ms/1000)+' sn';
  const totalMin=Math.floor(ms/60000),h=Math.floor(totalMin/60),m=totalMin%60;
  if(h>0&&m>0)return `${h} sa ${m} dk`;
  if(h>0)return `${h} sa`;
  return `${m} dk`;
}

function formatMinutes(totalMin){
  if(!totalMin||totalMin<=0)return '0 dk';
  const h=Math.floor(totalMin/60),m=totalMin%60;
  if(h>0&&m>0)return `${h} sa ${m} dk`;
  if(h>0)return `${h} sa`;
  return `${m} dk`;
}

function formatClockRange(start,end){
  const fmt=ts=>new Date(ts).toLocaleTimeString('tr-TR',{hour:'2-digit',minute:'2-digit'});
  return `${fmt(start)} – ${fmt(end)}`;
}

function formatRemaining(ms){
  return ms>=60000?formatMinutes(Math.ceil(ms/60000)):formatDuration(ms);
}

function makeWeekDays(baseMin,sundayZero=false){
  return [sundayZero?0:baseMin,baseMin,baseMin,baseMin,baseMin,baseMin,baseMin];
}

const layoutCache=new WeakMap();
function makeLayout(t){
  if(layoutCache.has(t))return layoutCache.get(t);
  const out=buildLayout(t);
  layoutCache.set(t,out);
  return out;
}
function buildLayout(t){
  return StyleSheet.create({
    flex:{flex:1},
    center:{textAlign:'center'},
    landscapeWrap:{flex:1,alignSelf:'center',width:'100%',paddingTop:8},
    landscapeSplit:{flex:1,flexDirection:'row',gap:0},
    colLeft:{flex:1,backgroundColor:'transparent'},
    colRight:{flex:1,backgroundColor:'transparent'},
    colPadL:{paddingBottom:26,paddingTop:2,gap:12,paddingLeft:16,paddingRight:9},
    colPadR:{paddingBottom:26,paddingTop:2,gap:12,paddingLeft:9,paddingRight:16},
    leftColHead:{flexDirection:'row',alignItems:'center',gap:10,paddingBottom:10},
    colPad:{paddingBottom:26,paddingTop:2,gap:12},
    filterRow:{flexDirection:'row',alignItems:'center',gap:8,paddingVertical:1},
    mastRight:{marginLeft:'auto',flexDirection:'row',alignItems:'center',justifyContent:'flex-end',flexWrap:'wrap',gap:7,flexShrink:1},
    mastThemeGroup:{flexDirection:'row',alignItems:'center',gap:7},
    date:{flexDirection:'row',alignItems:'center',gap:6,paddingHorizontal:10,paddingVertical:7,borderWidth:1.5,borderBottomWidth:4,borderColor:t.line,borderBottomColor:t.btnLip,borderRadius:16,backgroundColor:t.paper},
    setupBtn:{width:44,height:44,borderRadius:15,alignItems:'center',justifyContent:'center',borderWidth:1.5,borderBottomWidth:4,borderColor:t.line,borderBottomColor:t.btnLip,backgroundColor:t.paper},
    heroIcon:{width:30,height:30,borderRadius:10,justifyContent:'center',alignItems:'center',backgroundColor:'#FFFFFF1C',borderWidth:1,borderColor:'#FFFFFF40'},
    heroSplit:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:12,flexWrap:'wrap'},
    heroSub:{color:'#F3EEFA',fontSize:13,fontWeight:'600',fontVariant:['tabular-nums']},
    streakPill:{flexDirection:'row',alignItems:'center',gap:6,paddingHorizontal:12,paddingVertical:6,borderRadius:16,backgroundColor:t.sun,borderWidth:1.5,borderColor:t.sun,borderBottomWidth:4,borderBottomColor:t.sunEdge},
    streakText:{color:'#291D35',fontSize:12,fontWeight:'900'},
    resumeCard:{flexDirection:'row',alignItems:'center',gap:12,padding:14,borderRadius:22,backgroundColor:t.sun,borderWidth:1.5,borderBottomWidth:5,borderColor:t.sunEdge,borderBottomColor:t.sunEdge},
    resumeIcon:{width:38,height:38,borderRadius:19,backgroundColor:'#FFFFFF',alignItems:'center',justifyContent:'center',boxShadow:'0 3px 0 rgba(0,0,0,0.12)'},
    resumeKicker:{color:'#5C4300',fontSize:12,fontWeight:'800'},
    resumeTitle:{color:'#291D35',fontSize:16,fontWeight:'900'},
    heroButton:{marginTop:2,borderRadius:17,backgroundColor:'#FAF7F2',borderColor:'#E2D6EF',borderBottomColor:'#BFA7DF'},
    filters:{padding:12,borderRadius:24,backgroundColor:t.paper,borderWidth:1.5,borderBottomWidth:5,borderColor:t.line,borderBottomColor:t.dark?t.btnLip:t.edge,gap:8,boxShadow:t.cardShadow},
    subfilters:{borderTopWidth:1,borderColor:t.line,paddingTop:8},
    empty:{alignItems:'center',paddingVertical:22,overflow:'hidden'},
    moveBtn:{width:36,height:36,borderRadius:13,backgroundColor:t.lavender,borderWidth:1.5,borderBottomWidth:3,borderColor:t.edge,borderBottomColor:t.btnLip,alignItems:'center',justifyContent:'center'},
    bookArrow:{width:34,height:34,borderRadius:16,backgroundColor:t.lavender,alignItems:'center',justifyContent:'center'},
    countBadge:{paddingHorizontal:9,paddingVertical:3,borderRadius:12,backgroundColor:t.violet,borderWidth:1.5,borderBottomWidth:3,borderColor:t.edge,borderBottomColor:t.btnLip},
    countText:{color:t.plum,fontSize:12,fontWeight:'800'},
    pager:{flexDirection:'row',alignItems:'center',justifyContent:'center',gap:8,flexWrap:'wrap',paddingTop:6},
    pagerBtn:{minWidth:40,height:40,paddingHorizontal:8,borderRadius:13,alignItems:'center',justifyContent:'center',backgroundColor:t.violet,borderWidth:1.5,borderBottomWidth:3,borderColor:t.edge,borderBottomColor:t.btnLip},
    pagerBtnOn:{backgroundColor:t.plumBright,borderColor:t.plumBright,borderBottomColor:t.plumEdge},
    pagerText:{color:t.plum,fontSize:14,fontWeight:'800'},
    libSwitch:{flexDirection:'row',alignSelf:'stretch',padding:4,gap:4,borderRadius:18,backgroundColor:t.violet,borderWidth:1.5,borderBottomWidth:3,borderColor:t.edge,borderBottomColor:t.btnLip},
    libSeg:{flex:1,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:7,minHeight:44,borderRadius:14},
    libSegOn:{backgroundColor:t.plumBright,borderWidth:1.5,borderBottomWidth:4,borderColor:t.plumBright,borderBottomColor:t.plumEdge},
    libSegText:{color:t.plum,fontSize:14,fontWeight:'800'},
    libSegTextOn:{color:'#FFFFFF'},
    // Compact Tabbed Panel
    tabBar:{flexDirection:'row',gap:6,padding:5,borderRadius:20,backgroundColor:t.lavender,borderWidth:1.5,borderColor:t.line},
    tabPill:{flex:1,minHeight:42,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:5,paddingHorizontal:8,paddingVertical:7,borderRadius:16,borderWidth:1.5,borderBottomWidth:4,borderColor:'transparent',borderBottomColor:'transparent'},
    tabPillActive:{backgroundColor:t.paper,borderColor:t.plum,borderBottomColor:t.plumEdge},
    tabLabel:{fontSize:12,fontWeight:'800',color:t.muted},
    tabLabelActive:{color:t.ink},
    tabCount:{paddingHorizontal:6,paddingVertical:1,borderRadius:8,backgroundColor:t.dark?'rgba(255,255,255,0.10)':'rgba(41,29,53,0.08)'},
    tabCountText:{fontSize:11,fontWeight:'800',color:t.plum,fontVariant:['tabular-nums']},
    weekStrip:{flexDirection:'row',gap:5},
    weekDayBox:{flex:1,alignItems:'center',paddingVertical:6,paddingHorizontal:3,borderRadius:13,backgroundColor:t.lavender,borderWidth:1.5,borderBottomWidth:3,borderColor:t.line,borderBottomColor:t.btnLip,gap:2},
    weekDayToday:{backgroundColor:t.violet,borderColor:t.plum,borderBottomColor:t.plumEdge},
    weekDayName:{fontSize:11,fontWeight:'800',color:t.muted},
    weekDayVal:{fontSize:11,fontWeight:'800',color:t.ink,fontVariant:['tabular-nums']},
    goalGrid:{flexDirection:'row',flexWrap:'wrap',gap:8},
    goalList:{alignSelf:'stretch',alignItems:'stretch',gap:8},
    goalCardWrap:{flexGrow:1,flexBasis:'47%',minWidth:150,maxWidth:'100%'},
    detailRow:{padding:11,borderRadius:17,backgroundColor:t.lavender,borderWidth:1.5,borderBottomWidth:4,borderColor:t.line,borderBottomColor:t.btnLip,gap:7},
    detailTrack:{height:7,borderRadius:4,backgroundColor:t.badgeTrack,overflow:'hidden'},
    detailFill:{height:7,borderRadius:4},
    tileIcon:{width:30,height:30,borderRadius:10,alignItems:'center',justifyContent:'center'},
    tagChip:{paddingHorizontal:8,paddingVertical:3,borderRadius:10,borderWidth:1,borderBottomWidth:2},
    tagChipText:{fontSize:11,fontWeight:'800'},
    statusChip:{paddingHorizontal:8,paddingVertical:3,borderRadius:10,backgroundColor:t.violet},
    statusChipDone:{backgroundColor:t.emeraldSoft},
    statusText:{color:t.plum,fontSize:11,fontWeight:'800',fontVariant:['tabular-nums']},
    statusTextDone:{color:t.emeraldInk},
    remItem:{flexDirection:'row',alignItems:'center',gap:10,padding:10,borderRadius:15,backgroundColor:t.lavender,borderWidth:1.5,borderBottomWidth:3,borderColor:t.line,borderBottomColor:t.btnLip},
    sessionRow:{flexDirection:'row',alignItems:'center',gap:10,paddingVertical:7,borderBottomWidth:1,borderColor:t.sessionBorder},
    sessionIcon:{width:30,height:30,borderRadius:10,alignItems:'center',justifyContent:'center'},
    sessionTitle:{color:t.ink,fontSize:14,fontWeight:'700'},
    sessionBadge:{paddingHorizontal:9,paddingVertical:4,borderRadius:10},
    sessionDur:{fontSize:12,fontWeight:'800',fontVariant:['tabular-nums']},
    // Theme Visual Selection Cards (Duolingo Style)
    themeRow:{flexDirection:'row',flexWrap:'wrap',gap:12},
    themeCard:{flexGrow:1,flexBasis:'46%',minWidth:120,maxWidth:'100%',borderRadius:24,padding:14,borderWidth:2,borderBottomWidth:5,gap:12},
    themePreviewFrame:{height:96,borderRadius:15,padding:10,borderWidth:1.5,justifyContent:'space-between',overflow:'hidden'},
    themePreviewBar:{height:14,borderRadius:7,width:'62%'},
    themePreviewRow:{flexDirection:'row',alignItems:'center',gap:6},
    themePreviewDot:{width:16,height:16,borderRadius:8},
    themePreviewTrack:{flex:1,height:8,borderRadius:4,overflow:'hidden'},
    themePreviewFill:{height:8,width:'68%',borderRadius:4},
    themeMetaRow:{flexDirection:'row',alignItems:'center',gap:9},
    themeCheck:{width:24,height:24,borderRadius:12,borderWidth:2,alignItems:'center',justifyContent:'center',marginLeft:'auto'},
    // Setup & Modal Layouts
    wizardShell:{flex:1,alignSelf:'center',width:'100%',maxWidth:1140,paddingHorizontal:16,paddingTop:10,paddingBottom:12,gap:10},
    wizardScroll:{gap:12,paddingBottom:8},
    wizardSpacious:{paddingHorizontal:28,paddingTop:18,gap:16},
    wizardCentered:{flexGrow:1,justifyContent:'center'},
    wizardQuestion:{width:'100%',maxWidth:920,alignSelf:'center',gap:16},
    wizardSubjectList:{gap:9},
    wizardSubjectRow:{flexDirection:'row',alignItems:'center',gap:8},
    wizardCard:{padding:16,gap:14},
    wizardCardSpacious:{padding:24,gap:18},
    wizardTitle:{fontSize:24,lineHeight:30,flexShrink:1},
    wizardTitleSpacious:{fontSize:30,lineHeight:38},
    wizardAction:{minHeight:58,borderRadius:20},
    wizardPrimary:{flex:1,minWidth:0,minHeight:62,borderRadius:20,borderBottomWidth:6},
    wizardFooterGroup:{width:'100%',maxWidth:920,alignSelf:'center',flexDirection:'row',gap:12},
    wizardIcon:{width:42,height:42,borderRadius:14},
    wizardStepper:{width:54,height:54},
    wizardThemePreview:{height:144},
    stepCountText:{fontSize:13,fontWeight:'800',color:t.plum,fontVariant:['tabular-nums']},
    wizardPress:{transform:[{translateY:2}],opacity:0.94},
    kicker:{fontSize:11,fontWeight:'800',letterSpacing:0.5,textTransform:'uppercase',color:t.plum},
    grid:{flexDirection:'row',flexWrap:'wrap',gap:9},
    subjectTile:{flexGrow:1,flexBasis:'46%',minWidth:110,maxWidth:'100%',minHeight:72,flexDirection:'row',alignItems:'center',gap:10,padding:10,borderRadius:22,borderWidth:2,borderBottomWidth:5},
    tileText:{fontSize:17,fontWeight:'900',color:t.ink,letterSpacing:-0.1},
    tileCheck:{width:22,height:22,borderRadius:11,borderWidth:1.5,borderColor:t.edge,alignItems:'center',justifyContent:'center'},
    subjectBanner:{flexDirection:'row',alignItems:'center',gap:12,paddingBottom:8,borderBottomWidth:1,borderColor:t.line},
    bigSubjectIcon:{width:46,height:46,borderRadius:15,borderWidth:1.5,borderBottomWidth:4,alignItems:'center',justifyContent:'center'},
    addedStrip:{gap:6,padding:10,borderRadius:15,backgroundColor:t.lavender,borderWidth:1.5,borderColor:t.line},
    trashBtn:{width:36,height:36,borderRadius:13,alignItems:'center',justifyContent:'center',backgroundColor:t.roseSoft,borderWidth:1.5,borderBottomWidth:3,borderColor:t.roseEdge},
    dayDetails:{borderRadius:16,borderWidth:1.5,borderBottomWidth:4,borderColor:t.line,borderBottomColor:t.btnLip,backgroundColor:t.lavender},
    dayDetailsToggle:{minHeight:44,flexDirection:'row',alignItems:'center',paddingHorizontal:11,gap:8,borderRadius:14},
    dayDetailsBody:{paddingHorizontal:8,paddingBottom:9,gap:7},
    dayDetailsRow:{flexDirection:'row',gap:3},
    dayDetailsCell:{flex:1,minWidth:0,minHeight:44,paddingHorizontal:1,paddingVertical:5,gap:2,
      alignItems:'center',justifyContent:'center',borderRadius:12,borderWidth:1.5,borderBottomWidth:4,
      backgroundColor:t.paper,borderColor:t.edge,borderBottomColor:t.btnLip},
    dayDetailsName:{maxWidth:'100%',fontSize:12,fontWeight:'800',color:t.ink},
    dayDetailsMinutes:{maxWidth:'100%',textAlign:'center'},
    dayDetailsStepper:{flexDirection:'row',alignItems:'flex-start',gap:8},
    dayDetailsReadout:{flex:1,alignItems:'center',gap:2},
    restDayButton:{alignSelf:'center',minHeight:44,paddingHorizontal:9,paddingVertical:4},
    durationShowcase:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',padding:12,borderRadius:18,backgroundColor:t.lavender,borderWidth:1.5,borderBottomWidth:4,borderColor:t.line,borderBottomColor:t.btnLip},
    stepperBtn:{width:44,height:44,borderRadius:15,backgroundColor:t.paper,borderWidth:1.5,borderBottomWidth:4,borderColor:t.edge,borderBottomColor:t.btnLip,alignItems:'center',justifyContent:'center'},
    durationReadout:{fontFamily:Platform.select({ios:'Georgia',android:'serif',default:'Georgia'}),fontSize:26,fontWeight:'700',color:t.plum,letterSpacing:-0.5},
    daysRow:{flexDirection:'row',gap:5},
    dayPill:{flex:1,minWidth:40,alignItems:'center',paddingVertical:7,paddingHorizontal:4,borderRadius:14,backgroundColor:t.paper,borderWidth:1.5,borderBottomWidth:4,borderColor:t.line,borderBottomColor:t.btnLip,gap:2},
    dayPillActive:{backgroundColor:t.plumBright,borderColor:t.plumBright,borderBottomColor:t.plumEdge},
    dayPillName:{fontSize:12,fontWeight:'800',color:t.muted},
    dayPillNameActive:{color:'#FFFFFF'},
    dayPillMin:{fontSize:10,fontWeight:'700',color:t.muted,fontVariant:['tabular-nums']},
    dayPillMinActive:{color:'#F3EEFA'},
    reminderBox:{gap:8,padding:11,borderRadius:16,backgroundColor:t.lavender,borderWidth:1.5,borderColor:t.line},
    dropZone:{alignItems:'center',justifyContent:'center',gap:7,paddingVertical:18,paddingHorizontal:14,borderRadius:20,borderWidth:2,borderBottomWidth:4,borderStyle:'dashed',borderColor:t.plum,backgroundColor:t.lavender},
    dropIcon:{width:44,height:44,borderRadius:16,backgroundColor:t.paper,borderWidth:1.5,borderBottomWidth:3,borderColor:t.edge,borderBottomColor:t.btnLip,alignItems:'center',justifyContent:'center'},
    inlineAdd:{flexDirection:'row',alignItems:'center',gap:8,marginTop:4},
    subLabel:{fontSize:13,fontWeight:'800',color:t.muted,marginTop:2},
    timeRow:{flexDirection:'row',alignItems:'flex-end',flexWrap:'wrap',gap:10},
    timeBox:{width:86,gap:4},
    planItem:{flexDirection:'row',alignItems:'center',gap:10,padding:10,borderRadius:15,backgroundColor:t.lavender,borderWidth:1.5,borderBottomWidth:4,borderColor:t.line,borderBottomColor:t.btnLip},
    stagedBox:{gap:9,paddingTop:8,borderTopWidth:1,borderColor:t.line},
    wizardFooter:{paddingTop:8,borderTopWidth:1,borderColor:t.line},
    formActions:{flexDirection:'row',justifyContent:'flex-end',flexWrap:'wrap',gap:8,paddingTop:6,paddingBottom:8},
    // Visual PDF Cover Grid Cards (sized directly to vertical A4 proportions)
    coverGrid:{flexDirection:'row',flexWrap:'wrap',gap:10,alignItems:'flex-start'},
    coverCard:{maxWidth:'100%',borderRadius:24,padding:10,backgroundColor:t.paper,borderWidth:1.5,borderBottomWidth:5,borderColor:t.line,borderBottomColor:t.dark?t.btnLip:t.edge,gap:7,boxShadow:t.cardShadow},
    coverTapArea:{gap:7},
    coverMetaBlock:{gap:4,paddingHorizontal:2},
    coverActions:{flexDirection:'row',gap:5,paddingTop:6,borderTopWidth:1,borderColor:t.line},
    cardActBtn:{flex:1,minHeight:35,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:3,paddingHorizontal:5,paddingVertical:4,borderRadius:11,borderWidth:1.5,borderBottomWidth:3},
    cardActText:{fontSize:11,fontWeight:'800'},
    // Modals (Book Options & Home Share)
    modalBackdrop:{flex:1,backgroundColor:'rgba(16,9,26,0.62)',justifyContent:'center',alignItems:'center',padding:16},
    modalScroll:{flexGrow:1,justifyContent:'center',alignItems:'center',width:'100%'},
    modalCard:{width:'100%',maxWidth:540,borderRadius:26,padding:18,backgroundColor:t.paper,borderWidth:1.5,borderBottomWidth:5,borderColor:t.line,borderBottomColor:t.dark?t.btnLip:t.edge,gap:12,boxShadow:t.heroShadow},
    optCoverSplit:{flexDirection:'row',gap:14,alignItems:'center'},
    qrCard:{alignItems:'center',gap:8,padding:14,borderRadius:20,backgroundColor:t.lavender,borderWidth:1.5,borderColor:t.line},
    qrBox:{padding:10,borderRadius:16,backgroundColor:'#FFFFFF'}
  });
}

const LAYOUT_STYLES={light:makeLayout(themes.light),dark:makeLayout(themes.dark)};

function ThemeChoiceCards({value,onSelect,layout,motionEnabled,spacious}){
  const {c:tc,s:ts}=useTheme();
  const compact=useWindowDimensions().width<540;
  const options=[
    {
      id:'light',
      title:'Açık Tema',
      sub:'Sıcak kâğıt · Gündüz',
      Icon:Sun,
      bg:'#FAF7F2',
      cardBg:'#FFFDF9',
      line:'#E2D6EF',
      lip:'#C9B6E0',
      ink:'#291D35',
      muted:'#5E506A',
      accent:'#6B21A8',
      accentSoft:'#EDE3FA',
      iconColor:'#B45309',
      iconWell:'#FEF3C7'
    },
    {
      id:'dark',
      title:'Koyu Tema',
      sub:'Gece mürdümü · Odak',
      Icon:Moon,
      bg:'#130D1C',
      cardBg:'#1E162B',
      line:'#483663',
      lip:'#09050F',
      ink:'#FAF7F2',
      muted:'#C6B8D9',
      accent:'#C084FC',
      accentSoft:'#3B275C',
      iconColor:'#FFC59E',
      iconWell:'#2E1B47'
    }
  ];

  return <View style={layout.themeRow}>
    {options.map(opt=>{
      const active=value===opt.id;
      const Icon=opt.Icon;
      return <Pressable key={opt.id} accessibilityRole="button" accessibilityState={{selected:active}}
        onPress={()=>{haptic.theme();onSelect(opt.id);}}
        style={({pressed})=>[
          layout.themeCard,
          compact&&{minWidth:0,padding:10,gap:8},
          {
            backgroundColor:opt.cardBg,
            borderColor:active?tc.plum:opt.line,
            borderBottomColor:active?tc.plumEdge:opt.lip
          },
          pressed&&layout.wizardPress
        ]}>
        <View style={[layout.themePreviewFrame,spacious&&layout.wizardThemePreview,{backgroundColor:opt.bg,borderColor:opt.line}]}>
          <View style={layout.themePreviewRow}>
            <View style={[layout.themePreviewDot,{backgroundColor:opt.accent}]}/>
            <View style={[layout.themePreviewBar,{backgroundColor:opt.accentSoft}]}/>
          </View>
          <View style={[layout.themePreviewTrack,{backgroundColor:opt.accentSoft}]}>
            <View style={[layout.themePreviewFill,{backgroundColor:opt.accent}]}/>
          </View>
          <View style={layout.themePreviewRow}>
            <View style={{width:38,height:14,borderRadius:7,backgroundColor:opt.accentSoft}}/>
            <View style={{width:52,height:14,borderRadius:7,backgroundColor:opt.accent}}/>
          </View>
        </View>
        <View style={layout.themeMetaRow}>
          {!compact&&<View style={[layout.tileIcon,layout.wizardIcon,{backgroundColor:opt.iconWell}]}>
            <Icon size={17} color={opt.iconColor} strokeWidth={2.2}/>
          </View>}
          <View style={{flex:1}}>
            <Text style={[ts.field,{color:opt.ink}]}>{opt.title}</Text>
            {!compact&&<Text style={[ts.meta,{color:opt.muted,fontSize:12}]}>{opt.sub}</Text>}
          </View>
          <View style={[layout.themeCheck,{borderColor:active?tc.plum:opt.line,backgroundColor:active?tc.plumBright:'transparent'}]}>
            {active&&<SetupCheck motionEnabled={motionEnabled}/>}
          </View>
        </View>
      </Pressable>;
    })}
  </View>;
}

// Sınav geri sayımı: sadece sayar, dokunulamaz. Saniyelik güncelleme yalnızca bu bileşende döner.
function ExamCountLine({name,at,style}){
  const [now,setNow]=useState(()=>Date.now());
  useEffect(()=>{const id=setInterval(()=>setNow(Date.now()),1000);return ()=>clearInterval(id);},[]);
  const diff=at-now;
  const pad=n=>String(n).padStart(2,'0');
  let text;
  if(diff>0){
    const total=Math.floor(diff/1000),days=Math.floor(total/86400),h=Math.floor(total%86400/3600),m=Math.floor(total%3600/60),sec=total%60;
    text=(days>0?`${days} gün `:'')+`${pad(h)}:${pad(m)}:${pad(sec)}`;
  }else if(diff>-86400000){
    text='Sınav günü';
  }else return null;
  return <Text accessibilityLabel={`${name} sınavına ${text}`} style={style}>{`${name} · ${text}`}</Text>;
}

function QuickPill({icon:Icon,label,count,alert=false,tone,onPress}){
  const {c:tc,s:ts}=useTheme();
  const sun=tone==='sun';
  return <Pressable accessibilityRole="button" accessibilityLabel={count!==undefined?`${label}, ${count}`:label} onPress={onPress}
    style={({pressed})=>[{flexDirection:'row',alignItems:'center',gap:8,minHeight:44,paddingHorizontal:12,paddingVertical:6,borderRadius:18,borderWidth:1.5,borderBottomWidth:5,
      backgroundColor:sun?tc.sun:tc.paper,borderColor:sun?tc.sunEdge:alert?tc.plumBright:tc.line,borderBottomColor:sun?tc.sunEdge:alert?tc.plumEdge:tc.edge},pressed&&ts.pressed]}>
    <Icon size={16} color={sun?'#291D35':tc.plum} strokeWidth={2.3}/>
    <Text style={{color:sun?'#291D35':tc.ink,fontSize:13,fontWeight:'800'}}>{label}</Text>
    {count!==undefined&&<View style={{minWidth:22,height:22,paddingHorizontal:6,borderRadius:11,backgroundColor:alert?tc.plumBright:tc.lavender,alignItems:'center',justifyContent:'center'}}>
      <Text style={{color:alert?'#FFFFFF':tc.plum,fontSize:12,fontWeight:'900',fontVariant:['tabular-nums']}}>{count}</Text>
    </View>}
  </Pressable>;
}

function CategoryTrash({name,onPress}){
  const {c:colors,s:styles}=useTheme();
  return <Pressable accessibilityRole="button" accessibilityLabel={name+' kategorisini sil'} onPress={onPress}
    style={({pressed})=>[{width:44,height:44,alignItems:'center',justifyContent:'center'},pressed&&styles.pressed]}>
    <Trash2 size={19} color={colors.dangerInk}/>
  </Pressable>;
}

function SettingsSection({title,summary,icon:Icon,children}){
  const {c,s}=useTheme();
  const [expanded,setExpanded]=useState(false);
  return <View style={s.card}>
    <Pressable accessibilityRole="button" accessibilityState={{expanded}}
      accessibilityLabel={summary?`${title}, ${summary}`:title}
      onPress={()=>{haptic.tap();setExpanded(value=>!value);}}
      style={({pressed})=>[s.row,{minHeight:46,gap:12},pressed&&{opacity:.75}]}>
      <View style={{width:34,height:34,borderRadius:10,alignItems:'center',justifyContent:'center',backgroundColor:c.lavender}}>
        <Icon size={18} color={c.plum}/>
      </View>
      <View style={{flex:1,gap:3}}>
        <Text style={s.field}>{title}</Text>
        {!!summary&&<Text style={s.meta}>{summary}</Text>}
      </View>
      {expanded?<ChevronUp size={17} color={c.muted}/>:<ChevronDown size={17} color={c.muted}/>}
    </Pressable>
    <CollapsibleReveal open={expanded} contentStyle={{gap:12,borderTopWidth:1,borderColor:c.line,paddingTop:12}}>
      {children}
    </CollapsibleReveal>
  </View>;
}

function AppVersionInfo(){
  const {s}=useTheme();
  const [updateState,setUpdateState]=useState('');
  const [updateMessage,setUpdateMessage]=useState('');
  const checking=updateState==='checking'||updateState==='downloading';
  const inExpoGo=Constants.executionEnvironment==='storeClient';
  let appVersion=Constants.expoConfig?.version;
  let buildVersion;
  let otaVersion='Yerleşik sürüm';
  if(!inExpoGo){
    if(requireOptionalNativeModule('ExpoApplication')){
      const application=require('expo-application');
      appVersion=application.nativeApplicationVersion??appVersion;
      buildVersion=application.nativeBuildVersion;
    }
  }
  const updates=inExpoGo?null:getExpoUpdates();
  if(updates?.isEnabled&&!updates.isEmbeddedLaunch&&updates.updateId){
    otaVersion=updates.updateId.slice(0,8);
  }
  if(inExpoGo||__DEV__)otaVersion='Geliştirme oturumu';
  else if(!updates?.isEnabled)otaVersion='Kullanılamıyor';

  async function checkForUpdate(){
    if(checking||!updates?.isEnabled)return;
    setUpdateState('checking');
    setUpdateMessage('');
    try{
      const result=await updates.checkForUpdateAsync();
      if(!result.isAvailable&&!result.isRollBackToEmbedded){
        setUpdateMessage('Yeni güncelleme bulunamadı.');
        return;
      }
      setUpdateState('downloading');
      const downloaded=await updates.fetchUpdateAsync();
      if(!downloaded.isNew&&!downloaded.isRollBackToEmbedded){
        setUpdateMessage('Yeni güncelleme bulunamadı.');
        return;
      }
      setUpdateMessage('Güncelleme hazır. Uygulama bir sonraki açılışta güncellenecek.');
    }catch{
      setUpdateMessage('Güncelleme tamamlanamadı. Bağlantını kontrol edip tekrar dene.');
    }finally{
      setUpdateState('');
    }
  }

  return <View style={s.card}>
    <Text style={s.field}>Sürüm bilgileri</Text>
    <View style={s.between}>
      <Text style={s.bodyText}>Uygulama sürümü</Text>
      <Text selectable style={s.meta}>{appVersion??'—'}{buildVersion?' ('+buildVersion+')':''}</Text>
    </View>
    <View style={s.between}>
      <Text style={s.bodyText}>OTA güncellemesi</Text>
      <Text selectable style={s.meta}>{otaVersion}</Text>
    </View>
    {!updates?.isEnabled?<Text style={s.meta}>OTA kontrolü bu oturumda kullanılamıyor.</Text>:
      <Button quiet title={updateState==='downloading'?'Güncelleme indiriliyor…':
        checking?'Güncellemeler kontrol ediliyor…':'Güncellemeleri kontrol et'}
        icon={RefreshCw} disabled={checking} onPress={checkForUpdate}/>}
    {!!updateMessage&&<Text style={s.meta} accessibilityLiveRegion="polite">{updateMessage}</Text>}
  </View>;
}

function ShelfSortMenu({anchor,value,onSelect,onClose}){
  const {c:colors,s:styles}=useTheme();
  const {width,height}=useWindowDimensions();
  const insets=useSafeAreaInsets();
  const motion=useMotionEnabled();
  const opacity=useRef(new Animated.Value(1)).current;
  const closing=useRef(false);
  useEffect(()=>()=>opacity.stopAnimation(),[opacity]);
  function finish(after){
    if(closing.current)return;
    if(!motion){after();return;}
    closing.current=true;
    Animated.timing(opacity,{toValue:0,duration:120,easing:Easing.inOut(Easing.quad),useNativeDriver:true,isInteraction:false})
      .start(({finished})=>{if(finished)after();});
  }
  const menuWidth=Math.min(242,width-insets.left-insets.right-24);
  const left=Math.max(insets.left+12,Math.min(anchor.right,width-insets.right-12)-menuWidth);
  const below=height-insets.bottom-anchor.bottom-20;
  const above=anchor.top-insets.top-20;
  const openUp=below<260&&above>below;
  const placement=openUp?{bottom:height-anchor.top+8}:{top:anchor.bottom+8};
  return <Modal transparent statusBarTranslucent visible onRequestClose={()=>finish(onClose)}
    supportedOrientations={['portrait','portrait-upside-down','landscape-left','landscape-right']}>
    <Animated.View style={[StyleSheet.absoluteFill,{opacity}]}>
    <Pressable style={[StyleSheet.absoluteFill,{backgroundColor:'rgba(15,8,30,.12)'}]}
      accessibilityLabel="Sıralamayı kapat" onPress={()=>finish(onClose)}/>
    <EntryMotion from={openUp?'bottom':'top'} style={[styles.card,placement,{
      position:'absolute',left,width:menuWidth,maxHeight:openUp?above:below,
      padding:6,borderRadius:19,borderBottomWidth:3,boxShadow:'0 8px 24px rgba(12,5,30,.26)'
    }]}>
      <ScrollView bounces={false} contentContainerStyle={{gap:2}}>
        {LIBRARY_SORTS.map(([id,label,Icon])=>{
          const selected=value===id;
          return <Pressable key={id} accessibilityRole="button" accessibilityState={{selected}}
            onPress={()=>finish(()=>onSelect(id))} style={({pressed})=>({
              flexDirection:'row',alignItems:'center',gap:12,minHeight:46,paddingHorizontal:12,
              paddingVertical:8,borderRadius:13,backgroundColor:pressed||selected?colors.lavender:'transparent'
            })}>
            <Icon size={19} color={selected?colors.plum:colors.muted}/>
            <Text style={[styles.field,{flex:1,color:selected?colors.plum:colors.ink}]}>{label}</Text>
            {selected&&<Check size={18} strokeWidth={3} color={colors.plum}/>}
          </Pressable>;
        })}
      </ScrollView>
    </EntryMotion>
    </Animated.View>
  </Modal>;
}

function FloatingPanel({title,onClose,children,footer,revealBackground=false,bottom=false,fixedHeight=false}){
  const {c:colors,s:styles,dark}=useTheme();
  const insets=useSafeAreaInsets();
  const scroll=useRef(null);
  const motion=useMotionEnabled();
  const opacity=useRef(new Animated.Value(1)).current;
  const closing=useRef(false);
  const [leaving,setLeaving]=useState(false);
  useEffect(()=>()=>opacity.stopAnimation(),[opacity]);
  function dismiss(){
    if(closing.current)return;
    if(!motion){onClose();return;}
    closing.current=true;
    setLeaving(true);
    Keyboard.dismiss();
    Animated.timing(opacity,{toValue:0,duration:135,easing:Easing.inOut(Easing.quad),useNativeDriver:true})
      .start(({finished})=>{if(finished)onClose();});
  }
  function revealInput(event){
    const height=event.nativeEvent.layout.height;
    const input=TextInput.State.currentlyFocusedInput();
    const inner=scroll.current?.getInnerViewRef();
    if(!input||!inner||!height)return;
    input.measureLayout(inner,(_x,y,_w,h)=>{
      if(input===TextInput.State.currentlyFocusedInput()){
        scroll.current?.scrollTo({y:Math.max(0,y-Math.max(0,(height-h)/2)),animated:false});
      }
    },()=>{});
  }
  const [scrollOn,setScrollOn]=useState(true);
  const scrollLock=useMemo(()=>({lock:()=>setScrollOn(false),unlock:()=>setScrollOn(true)}),[]);
  return <Animated.View style={[StyleSheet.absoluteFill,{zIndex:80,elevation:16,opacity}]}
    pointerEvents={leaving?'box-only':'auto'} accessibilityViewIsModal>
    <Pressable style={[StyleSheet.absoluteFill,{backgroundColor:revealBackground?'transparent':'rgba(16,9,26,0.48)'}]}
      onPress={dismiss} accessible={false} importantForAccessibility="no"/>
    <KeyboardAvoidingView pointerEvents="box-none" style={{flex:1,alignItems:'center',justifyContent:bottom?'flex-end':'center',padding:16}}
      behavior="padding" keyboardVerticalOffset={insets.top}>
      <EntryMotion style={{width:'100%',maxWidth:470,maxHeight:'88%',flexShrink:1,borderRadius:24,padding:15,
        height:fixedHeight?'88%':undefined,
        gap:12,backgroundColor:colors.paper,borderWidth:1,borderColor:colors.edge,boxShadow:dark?'0 16px 48px #10091A80':'0 16px 48px #291D3540'}}>
        <View style={styles.between}>
          <Text accessibilityRole="header" style={[styles.title,{flex:1}]}>{title}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Kapat" onPress={dismiss}
            style={({pressed})=>[{width:40,height:40,borderRadius:14,alignItems:'center',justifyContent:'center',backgroundColor:colors.lavender},pressed&&styles.pressed]}>
            <X size={19} color={colors.plum}/>
          </Pressable>
        </View>
        <ScrollView ref={scroll} onLayout={revealInput} style={{flexGrow:fixedHeight?1:0,flexShrink:1}} contentContainerStyle={{gap:10}} scrollEnabled={scrollOn}
          keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
          <ScrollLockContext.Provider value={scrollLock}>{children}</ScrollLockContext.Provider>
        </ScrollView>
        {footer}
      </EntryMotion>
    </KeyboardAvoidingView>
  </Animated.View>;
}

function CategoryEditor({names,kind,onAdd,onDelete,selected,onPick,lockedNames=[]}){
  const {c:colors,s:styles,dark}=useTheme();
  const [name,setName]=useState('');
  const isTag=kind==='tag';
  const fieldLabel=isTag?'Yeni konu / etiket adı':'Yeni ders adı';
  function add(){
    if(onAdd(name))setName('');
  }
  return <EntryMotion motionKey={kind} style={{gap:10}}>
    <View style={{flexDirection:'row',gap:10,padding:12,borderRadius:18,backgroundColor:colors.lavender,borderWidth:1.5,borderColor:colors.line,borderBottomWidth:4,borderBottomColor:colors.edge}}>
      <View style={{width:36,height:36,borderRadius:12,backgroundColor:colors.paper,alignItems:'center',justifyContent:'center'}}>
        {isTag?<Tag size={18} color={colors.plum}/>:<LibraryBig size={18} color={colors.plum}/>}
      </View>
      <View style={{flex:1,minWidth:0,gap:2}}>
        <Text style={styles.field}>{isTag?'Konu / Etiketler':'Dersler'}</Text>
        <Text style={styles.meta}>{isTag
          ?'Ders içindeki konu veya sınav ayrımıdır: TYT, Problemler, Deneme gibi. Aynı etiketi birden çok derste kullanabilirsin.'
          :'Her ders kitaplığında bir raf olur. Hedeflerin ve çalışma sürelerin derse göre toplanır.'}</Text>
      </View>
    </View>
    <View style={[styles.row,{flexWrap:'nowrap'}]}>
      <TextInput style={[styles.input,{flex:1,minWidth:0}]} accessibilityLabel={fieldLabel}
        placeholder={fieldLabel} placeholderTextColor={colors.muted} value={name} onChangeText={setName} maxLength={60}
        returnKeyType="done" onSubmitEditing={()=>{if(name.trim())add();}}/>
      <Button title="Ekle" icon={Plus} primary disabled={!name.trim()} onPress={add}/>
    </View>
    {(isTag?['',...names]:names).map(value=>{
      const locked=isTag&&!!value&&lockedNames.includes(value);
      const fixed=isTag?(!value||locked):CORE_SUBJECTS.includes(value);
      const label=value||'Genel';
      const meta=isTag?null:subjectMeta(value,dark);
      const Icon=meta?.Icon||Tag;
      const badge=<View style={{width:38,height:38,borderRadius:13,alignItems:'center',justifyContent:'center',backgroundColor:meta?.tint||colors.lavender}}>
        <Icon size={18} color={meta?.accent||colors.plum}/>
      </View>;
      const sub=isTag?(locked?'Sınıfına göre sabit':value?'Senin eklediğin':'Etiketsiz kitaplar'):(fixed?'Temel ders':PRESET_SUBJECTS.includes(value)?'Hazır ders':'Senin eklediğin');
      return <View key={value} style={{flexDirection:'row',alignItems:'center',gap:10,minHeight:58,padding:8,borderRadius:16,borderWidth:1.5,borderBottomWidth:4,
        borderColor:onPick&&selected===value?colors.plumBright:colors.line,borderBottomColor:onPick&&selected===value?colors.plumEdge:colors.edge,
        backgroundColor:onPick&&selected===value?colors.lavender:colors.paper}}>
        {onPick?<Pressable accessibilityRole="button" accessibilityState={{selected:selected===value}}
          onPress={()=>onPick(value)} style={{flex:1,minHeight:44,alignItems:'center',flexDirection:'row',gap:10}}>
          {badge}
          <View style={{flex:1,minWidth:0}}><Text style={styles.field}>{label}</Text><Text style={styles.meta}>{sub}</Text></View>
          {selected===value&&<Check size={17} color={colors.plum}/>}
        </Pressable>:<View style={{flex:1,minHeight:44,alignItems:'center',flexDirection:'row',gap:10}}>
          {badge}
          <View style={{flex:1,minWidth:0}}><Text style={styles.field}>{label}</Text><Text style={styles.meta}>{sub}</Text></View>
        </View>}
        {!fixed&&<CategoryTrash name={label} onPress={()=>onDelete(value)}/>}
      </View>;
    })}
  </EntryMotion>;
}

function PlusThemeSample({active=false}){
  const {c,s}=useTheme();
  return <View style={{borderRadius:20,backgroundColor:c.lavender,padding:14,gap:8}}>
    <Text style={s.field}>Plus ile kendi teman</Text>
    <Text style={s.bodyText}>{active?'Temalarım’dan kendi renklerini seçip kaydedebilirsin.':'İki görünümü karşılaştır, sonra kendi renklerini dene.'}</Text>
    <PlusThemeExample/>
  </View>;
}
function SetupWizard({data,theme,onSelectTheme,onFinish,onCancel,canCancel,onDeleteCategory,onAddTag,covered,plusActive,plus}){
  const {c:tc,dark,s:ts}=useTheme();
  const layout=useMemo(()=>tc===themes[theme]?LAYOUT_STYLES[theme]:makeLayout(tc),[tc,theme]);
  const {width,height}=useWindowDimensions();
  const spacious=width>=900&&height>=600;
  const setupCard=[ts.card,layout.wizardCard,spacious&&layout.wizardCardSpacious];
  const setupTitle=[ts.title,layout.wizardTitle,spacious&&layout.wizardTitleSpacious];

  const [step,setStep]=useState(()=>canCancel?-1:-2);
  const [inviteInput,setInviteInput]=useState('');
  const isWelcome=step===-2;
  const [profile,setProfile]=useState(()=>data.studyProfile||{path:'',focus:null});
  const path=STUDY_PATHS.find(item=>item.id===profile.path);
  const [pendingTags,setPendingTags]=useState([]);
  const options=path?.grades||path?.exams;
  const recommendations=suggestedTags(path,profile.focus);
  const revealOptions=useRef(false);

  function chooseProfile(nextPath,focus=null){
    haptic.pick();
    revealOptions.current=!!nextPath;
    if(!nextPath){
      setProfile({path:'',focus:null});
      setPendingTags([]);
      return;
    }
    const nextTags=suggestedTags(nextPath,focus);
    const same=name=>nextTags.some(tag=>tag.toLocaleLowerCase('tr')===name.toLocaleLowerCase('tr'));
    // Önceki sınıfa ait sabit alt kategoriler: yeni sınıfta yoksa kaydedilmemiş her yerden kaldırılır.
    const stale=recommendations.filter(tag=>!same(tag)&&!data.tags.includes(tag));
    if(stale.length){
      const gone=name=>stale.includes(name);
      setDraftTag(tag=>gone(tag)?'':tag);
      setBookTag(tag=>gone(tag)?'':tag);
      setAddedBooks(books=>books.map(book=>gone(book.tag)?{...book,tag:''}:book));
      setSubjectPlans(prev=>Object.fromEntries(Object.entries(prev).map(([subject,entries])=>{
        const seen=new Set();
        const next=entries.map(entry=>gone(entry.tag)?{...entry,tag:''}:entry).filter(entry=>{
          if(seen.has(entry.tag))return false;
          seen.add(entry.tag);return true;
        });
        return [subject,next];
      })));
    }
    setProfile({path:nextPath.id,focus});
    setPendingTags(tags=>[...tags.filter(tag=>!recommendations.includes(tag)&&!same(tag)),...nextTags]);
  }
  const [subjIndex,setSubjIndex]=useState(0);
  const librarySubjects=[...new Set([...data.subjects,...data.books.map(b=>b.subject),...data.goals.map(g=>g.subject)])].filter(v=>v&&v!=='+');
  const [selSubjects,setSelSubjects]=useState(()=>data.planSubjects?.length?data.planSubjects:canCancel?librarySubjects:[]);
  const [addedSubjects,setAddedSubjects]=useState([]);
  const [showAddSubj,setShowAddSubj]=useState(false);
  const [newSubject,setNewSubject]=useState('');

  const [subjectPlans,setSubjectPlans]=useState(()=>{
    const map={};
    for(const g of data.goals){
      if(g.subject&&g.subject!=='+'){
        const d=parseDays(g.days,g.minutes);
        (map[g.subject]??=[]).push({tag:g.tag||'',minutes:g.minutes,days:d,
          reminderEnabled:g.reminder_enabled!==0,reminderTime:g.reminder_time});
      }
    }
    return map;
  });
  const [askingAnother,setAskingAnother]=useState(false);
  const [draftTag,setDraftTag]=useState('');
  const [draftMinutes,setDraftMinutes]=useState(DEFAULT_SETUP_MINUTES);
  const [draftDays,setDraftDays]=useState(null);
  const [dayDetailsOpen,setDayDetailsOpen]=useState(false);
  const [selectedDayIdx,setSelectedDayIdx]=useState(DAYS[0].idx);
  const [tagEditor,setTagEditor]=useState(null);

  const [stagedAsset,setStagedAsset]=useState(null);
  const [bookSub,setBookSub]=useState(()=>selSubjects[0]||'Matematik');
  const [bookTag,setBookTag]=useState('');
  const [bookCounts,setBookCounts]=useState(true);
  const [addedBooks,setAddedBooks]=useState([]);
  const plannedTags=Object.values(subjectPlans).flatMap(entries=>entries.map(entry=>entry.tag));
  const usedTags=[...data.tags,...plannedTags,...addedBooks.map(book=>book.tag)].filter(Boolean);
  const setupTags=[...new Set([...recommendations,...usedTags,...pendingTags])];
  const findExistingTag=tag=>usedTags.find(name=>name.toLocaleLowerCase('tr')===tag.toLocaleLowerCase('tr'));
  const [guideReaction,setGuideReaction]=useState(null);

  const motion=useSetupMotion(covered);
  const setupScroll=useRef(null);
  const numPopAnim=useRef(new Animated.Value(1)).current;
  const dayPopAnim=useRef(new Animated.Value(1)).current;

  const totalSteps=5;
  const currentProgressStep=step+2;

  function moveSetup(dir,update){
    if(motion.move(dir,()=>{
      setGuideReaction(null);
      update();
    }))haptic.tap();
  }

  useLayoutEffect(()=>{setupScroll.current?.scrollTo({y:0,animated:false});},[motion.scene]);
  useEffect(()=>{
    if(!motion.motionEnabled){numPopAnim.setValue(1);dayPopAnim.setValue(1);}
    return ()=>{numPopAnim.stopAnimation();dayPopAnim.stopAnimation();};
  },[motion.motionEnabled,numPopAnim,dayPopAnim]);

  function loadDraftForSubject(sub){
    const first=subjectPlans[sub]?.[0];
    setDraftTag(first?.tag||'');
    setDraftMinutes(first?.minutes??DEFAULT_SETUP_MINUTES);
    setDraftDays(first?.days||null);
    setDayDetailsOpen(false);
    setSelectedDayIdx(DAYS[0].idx);
    setAskingAnother(false);
  }

  function goBack(){
    Keyboard.dismiss();
    if(step===-2)return;
    if(step===-1&&canCancel){
      haptic.tap();onCancel();
      return;
    }
    moveSetup(-1,()=>{
      if(step===3){
        const lastIndex=selSubjects.length-1;
        setStep(2);
        setSubjIndex(lastIndex);
        loadDraftForSubject(selSubjects[lastIndex]);
      }else if(step===2&&askingAnother){
        setAskingAnother(false);
      }else if(step===2&&subjIndex>0){
        setSubjIndex(subjIndex-1);
        loadDraftForSubject(selSubjects[subjIndex-1]);
      }else{
        setStep(step-1);
      }
    });
  }

  useEffect(()=>{
    const hw=BackHandler.addEventListener('hardwareBackPress',()=>{
      if(tagEditor){Keyboard.dismiss();setTagEditor(null);return true;}
      if(dayDetailsOpen){Keyboard.dismiss();setDayDetailsOpen(false);return true;}
      if(step>-2||canCancel){goBack();return true;}
      return true;
    });
    return ()=>hw.remove();
  },[step,subjIndex,askingAnother,selSubjects,subjectPlans,canCancel,tagEditor,dayDetailsOpen,motion.motionEnabled]);

  function popReadout(value=numPopAnim){
    if(!motion.motionEnabled)return;
    value.setValue(0.87);
    Animated.spring(value,{toValue:1,damping:11,stiffness:300,mass:0.65,useNativeDriver:true,isInteraction:false}).start();
  }

  function toggleSubject(val){
    const selected=selSubjects.includes(val);
    haptic.pick();
    setSelSubjects(prev=>prev.includes(val)?prev.filter(x=>x!==val):[...prev,val]);
    setGuideReaction({msg:selected?`${val} plandan çıktı.`:`${val} da listede! İstersen bir ders daha seçebilirsin.`,
      mood:selected?'curious':'cheer'});
  }

  function addCustomSubject(){
    const v=newSubject.trim();
    if(!v||v==='+'||v==='Tümü')return;
    haptic.success();
    if(!pathSubjects.includes(v)&&!librarySubjects.includes(v))setAddedSubjects(prev=>[...new Set([...prev,v])]);
    if(!selSubjects.includes(v))setSelSubjects(prev=>[...prev,v]);
    setGuideReaction({msg:`${v} planına eklendi!`,mood:'cheer'});
    setNewSubject('');setShowAddSubj(false);Keyboard.dismiss();
  }

  const activeSubject=selSubjects[subjIndex]||selSubjects[0]||'Matematik';
  const currentEntries=subjectPlans[activeSubject]||[];

  function selectDraftTag(value){
    const entry=currentEntries.find(item=>item.tag===value);
    setDraftTag(value);
    if(entry)setDraftMinutes(entry.minutes);
    setDraftDays(entry?.days||null);
    setGuideReaction({msg:`${value||'Genel'} için günlük süreyi ayarlayabilirsin.`,mood:'focus'});
  }

  function changeDraftMinutes(minutes){
    setDraftDays(days=>minutes>0&&days?days.map(value=>value===draftMinutes?minutes:value):null);
    setDraftMinutes(minutes);
    popReadout();
  }

  const weekDraft=draftDays||makeWeekDays(draftMinutes);
  const needsStudyDay=draftMinutes>0&&!weekDraft.some(day=>day>0);
  const selectedDay=DAYS.find(day=>day.idx===selectedDayIdx);
  const selectedDayMinutes=weekDraft[selectedDayIdx];

  function changeDraftDay(idx,value){
    const minutes=Math.max(0,Math.min(1440,value));
    setDraftDays(days=>(days||makeWeekDays(draftMinutes)).map((day,index)=>index===idx?minutes:day));
    if(draftMinutes===0&&minutes>0)setDraftMinutes(minutes);
    popReadout(dayPopAnim);
  }

  function nextFromSubjects(){
    if(!selSubjects.length)return;
    Keyboard.dismiss();
    moveSetup(1,()=>setStep(1));
  }

  function nextFromTheme(){
    moveSetup(1,()=>{
      setSubjIndex(0);
      loadDraftForSubject(selSubjects[0]||'Matematik');
      setStep(2);
    });
  }

  function advanceSubjectOrSummary(){
    Keyboard.dismiss();
    moveSetup(1,()=>{
      setAskingAnother(false);
      if(subjIndex<selSubjects.length-1){
        setSubjIndex(subjIndex+1);
        loadDraftForSubject(selSubjects[subjIndex+1]);
      }else{
        const firstSub=selSubjects[0]||'Matematik';
        setBookSub(firstSub);
        setBookTag(subjectPlans[firstSub]?.[0]?.tag||'');
        setStep(3);
      }
    });
  }

  function commitDraftAndAsk(){
    if(needsStudyDay)return;
    Keyboard.dismiss();
    if(draftMinutes<=0){
      advanceSubjectOrSummary();
      return;
    }
    moveSetup(1,()=>{
      haptic.success();
      setSubjectPlans(prev=>{
        const curr=prev[activeSubject]||[];
        const rest=curr.filter(item=>item.tag!==draftTag);
        const existing=curr.find(item=>item.tag===draftTag);
        return {...prev,[activeSubject]:[...rest,{...existing,tag:draftTag,minutes:draftMinutes,days:weekDraft}]};
      });
      setDayDetailsOpen(false);
      setAskingAnother(true);
    });
  }

  function addAnotherSubcategory(){
    moveSetup(1,()=>{
      const used=new Set((subjectPlans[activeSubject]||[]).map(x=>x.tag));
      const candidate=['',...setupTags].find(t=>!used.has(t));
      setDraftTag(candidate??null);
      setDraftMinutes(45);
      setDraftDays(null);
      setSelectedDayIdx(DAYS[0].idx);
      setAskingAnother(false);
      if(candidate===undefined)setTagEditor('goal');
    });
  }

  function removeSubjectPlanEntry(sub,tagToRemove){
    const nextList=(subjectPlans[sub]||[]).filter(item=>item.tag!==tagToRemove);
    const remove=()=>setSubjectPlans(prev=>({...prev,[sub]:nextList}));
    if(sub===activeSubject&&!nextList.length){
      moveSetup(-1,()=>{remove();setAskingAnother(false);});
    }else{
      haptic.tap();
      remove();
    }
  }

  async function pickSetupPdf(){
    haptic.tap();
    try{
      const result=await Picker.getDocumentAsync({type:'application/pdf',copyToCacheDirectory:Platform.OS!=='android'});
      if(!result.canceled){
        haptic.pick();
        setStagedAsset(result.assets[0]);
        setGuideReaction({msg:'PDF hazır! Kitaplığında hangi derse koyacağımızı seç.',mood:'curious'});
      }
    }catch(e){Alert.alert('PDF seçilemedi',e.message);}
  }

  function publishStagedBook(){
    if(!stagedAsset)return;
    const sub=(bookSub||'+').trim();
    try{
      importBook(stagedAsset,sub,sub==='+'?'':(bookTag||'').trim(),sub!=='+'||bookCounts,true);
      haptic.success();
      setAddedBooks(prev=>[{name:stagedAsset.name,subject:sub,tag:sub==='+'?'':bookTag},...prev]);
      setStagedAsset(null);
      setGuideReaction({msg:'İlk kitabın rafta! Hazırsan başlayalım.',mood:'celebrate'});
    }catch(e){Alert.alert('Kitap eklenemedi',e.message);}
  }

  function finish(){
    haptic.success();
    const plans=selSubjects.flatMap(sub=>(subjectPlans[sub]||[]).filter(cfg=>cfg.minutes>0).map(cfg=>({
      subject:sub,
      tag:cfg.tag||'',
      minutes:cfg.minutes,
      days:cfg.days||makeWeekDays(cfg.minutes),
      reminder_enabled:cfg.reminderEnabled!==false,
      reminder_time:cfg.reminderTime||'19:00'
    })));
    saveSetup({subjects:selSubjects,customSubjects:[...librarySubjects,...addedSubjects],plans,profile,pendingTags});
    onFinish();
  }

  const pathSubjects=suggestedSubjects(path,profile.focus);
  const allSubjectChoices=[...new Set([...pathSubjects,...selSubjects,...librarySubjects,...addedSubjects])];
  const activeMeta=subjectMeta(activeSubject,dark);
  const ActiveIcon=activeMeta.Icon;

  const mascotCopy=step===-2
    ?{title:`Selam, ben ${DURI_NAME}!`,msg:'PDF’lerin ve çalışma planın için birlikte bir çalışma köşesi kuracağız.',mood:'cheer',gesture:'wave'}
    :step===-1
      ?{title:'Şu an ne için çalışıyorsun?',msg:'Sana uygun dersleri ve konu etiketlerini önereyim. İstersen bu adımı atlayabilirsin.',mood:'curious'}
      :step===0
        ?{title:'Hangi dersleri çalışacaksın?',msg:'Birden fazla ders seçebilirsin.',mood:'curious'}
        :step===1
          ?{title:'Çalışma ortamın nasıl görünsün?',msg:'Temanı daha sonra ana ekrandan değiştirebilirsin.',mood:'cheer'}
          :step===2
            ?(askingAnother
              ?{title:'Başka bir konuya da süre ayıralım mı?',msg:`${activeSubject} için bu hedef hazır.`,mood:'celebrate'}
              :{title:`${activeSubject} için günde kaç dakika ayıralım?`,msg:'İstersen haftanın günlerine ayrı süreler verebilirsin.',mood:'focus'})
            :{title:'Planın hazır!',msg:'İstersen ilk PDF kitabını şimdi ekleyebilirsin.',mood:'celebrate'};

  const guideCopy=guideReaction||mascotCopy;
  const guide=<SetupGuide title={mascotCopy.title} message={guideCopy.msg} mood={guideCopy.mood} cue={guideReaction||motion.scene}
    gesture={guideCopy.gesture||(guideCopy.mood==='celebrate'?'celebrate':'nod')}
    welcome={isWelcome} size={isWelcome?Math.min(spacious?228:186,Math.max(104,height*0.36)):spacious?80:62}
    motionEnabled={motion.motionEnabled} leaving={motion.leaving}
    onWave={()=>setGuideReaction({msg:'Çak bir kanat! Hazır olunca devam edelim.',mood:'cheer',gesture:'wave'})}/>;

  const stepContent=<>
    {step===-1&&<>
      <View style={[ts.row,{gap:10}]}>
        {STUDY_PATHS.map(item=>{
          const selected=item===path;
          const Icon=item.icon;
          return <Pressable key={item.id} accessibilityRole="button" accessibilityState={{selected}}
            onPress={()=>chooseProfile(selected?null:item)}
            style={({pressed})=>[layout.subjectTile,{flexBasis:width>=720?'30%':width>=340?'46%':'100%',
              minHeight:spacious?90:62,backgroundColor:selected?tc.violet:tc.paper,
              borderColor:selected?tc.plumBright:tc.line,borderBottomColor:selected?tc.plumEdge:tc.btnLip},pressed&&layout.wizardPress]}>
            {width>=560&&<View style={[layout.tileIcon,layout.wizardIcon,{backgroundColor:tc.lavender}]}><Icon size={22} color={tc.plum}/></View>}
            <Text style={[layout.tileText,{flex:1},width<560&&{fontSize:15}]}>{item.label}</Text>
            <View style={[layout.tileCheck,selected&&{backgroundColor:tc.plumBright,borderColor:tc.plumBright}]}>
              {selected&&<SetupCheck motionEnabled={motion.motionEnabled}/>}
            </View>
          </Pressable>;
        })}
      </View>
      {path&&<EntryMotion motionKey={path.id} style={setupCard}>
        {options&&<>
          <Text style={ts.field}>{path.grades?'Kaçıncı sınıftasın?':'Hangi sınava hazırlanıyorsun?'}</Text>
          <View style={ts.row}>{options.map(option=><Button key={option} title={path.grades?`${option}. sınıf`:option}
            selected={option===profile.focus} onPress={()=>chooseProfile(path,option)}/>)}</View>
        </>}
        {!!recommendations.length&&<>
          <Text style={ts.field}>Önerilen konu / etiketler</Text>
          <Text style={ts.meta}>Seçtiklerin tüm derslerde kullanılabilir. Genel her zaman hazır.</Text>
          <View style={ts.row}>{recommendations.map(tag=>{
            const existing=findExistingTag(tag);
            // Sınıfın önerileri sabittir: seçili görünür, dokunulunca kapanmaz (sınıf değişince kendiliğinden kalkar).
            return existing?<View key={tag} style={layout.planItem}><Check size={16} color={tc.emerald}/><Text style={ts.field}>{existing} · Mevcut</Text></View>:
              <CategoryChip key={tag} tag={tag} selected onPress={()=>{haptic.tap();}}/>;
          })}</View>
        </>}
      </EntryMotion>}
    </>}
    {step===1&&<View style={setupCard}>
      <ThemeChoiceCards spacious={spacious} value={theme} layout={layout} motionEnabled={motion.motionEnabled} onSelect={mode=>{
        setGuideReaction({msg:mode==='dark'?'Koyu tema hazır. Sıra çalışma sürelerinde.':'Açık tema hazır. Sıra çalışma sürelerinde.',mood:'cheer'});
        onSelectTheme(mode);
      }}/>
      <PlusThemeSample active={plusActive}/>
    </View>}

    {step===0&&<View style={layout.wizardScroll}>
      <View style={layout.wizardSubjectList}>
        {allSubjectChoices.map(v=>{
          const active=selSubjects.includes(v);
          const meta=subjectMeta(v,dark);
          const Icon=meta.Icon;
          return <View key={v} style={layout.wizardSubjectRow}>
          <Pressable accessibilityRole="button" accessibilityState={{selected:active}} onPress={()=>toggleSubject(v)}
            style={({pressed})=>[
              layout.subjectTile,
              {flexBasis:0,minWidth:0},spacious&&{minHeight:82,paddingHorizontal:16},
              {
                backgroundColor:active?tc.violet:tc.paper,
                borderColor:active?tc.plumBright:tc.line,
                borderBottomColor:active?tc.plumEdge:tc.btnLip
              },
              pressed&&layout.wizardPress
            ]}>
            <View style={[layout.tileIcon,layout.wizardIcon,{backgroundColor:meta.tint}]}>
              <Icon size={22} color={meta.accent} strokeWidth={2.2}/>
            </View>
            <View style={{flex:1,minWidth:0}}>
              <Text style={layout.tileText}>{v}</Text>
            </View>
            <View style={[layout.tileCheck,active&&{backgroundColor:tc.plumBright,borderColor:tc.plumBright}]}>
              {active&&<SetupCheck size={12} motionEnabled={motion.motionEnabled}/>}
            </View>
          </Pressable>
          {!CORE_SUBJECTS.includes(v)&&!pathSubjects.includes(v)&&<CategoryTrash name={v} onPress={()=>onDeleteCategory('subject',v,()=>{
            setAddedSubjects(prev=>prev.filter(name=>name!==v));
            setSelSubjects(prev=>prev.filter(name=>name!==v));
            setSubjectPlans(prev=>{const next={...prev};delete next[v];return next;});
          })}/>}
          </View>;
        })}
      </View>
      {!showAddSubj?<Button size="large" style={layout.wizardAction} title="Başka ders ekle" icon={Plus} onPress={()=>setShowAddSubj(true)}/>:
      <EntryMotion from="top" style={layout.inlineAdd}>
        <TextInput style={[ts.input,layout.flex]} autoFocus placeholder="Ders adı yaz (ör. Geometri)" placeholderTextColor={tc.muted} value={newSubject} onChangeText={setNewSubject} maxLength={40} onSubmitEditing={addCustomSubject}/>
        <Button size="large" style={layout.wizardAction} title="Ekle" primary onPress={addCustomSubject}/>
      </EntryMotion>}
    </View>}

    {/* STEP 2: PER-SUBJECT SUBCATEGORY + DAILY MINUTES */}
    {step===2&&!askingAnother&&<View style={setupCard}>
      <View style={layout.subjectBanner}>
        <View style={[layout.bigSubjectIcon,{backgroundColor:activeMeta.tint,borderColor:activeMeta.edge,borderBottomColor:activeMeta.lip}]}>
          <ActiveIcon size={22} color={activeMeta.accent} strokeWidth={2.2}/>
        </View>
        <View style={{flex:1}}>
          <Text style={layout.kicker}>Ders {subjIndex+1} / {selSubjects.length}</Text>
          <Text accessibilityRole="header" style={setupTitle}>{activeSubject}</Text>
        </View>
      </View>

      {currentEntries.length>0&&<View style={layout.addedStrip}>
        <Text style={ts.meta}>Bu derse eklenen hedefler:</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={layout.filterRow}>
          {currentEntries.map(item=><CategoryChip key={item.tag||'genel'} tag={item.tag} title={item.tag||'Genel'} badge={formatMinutes(item.minutes)} added onPress={()=>selectDraftTag(item.tag)}/>)}
        </ScrollView>
      </View>}

      <View style={[ts.card,{gap:4,padding:12}]}>
        <Text style={ts.field}>Konu / Etiket ne işe yarar?</Text>
        <Text style={ts.meta}>Dersin içindeki konu veya sınav ayrımıdır. Örneğin Matematik altında “Problemler”, “Geometri” ya da “TYT” gibi. Kitaplarını ve hedeflerini buna göre ayırırsın; ayrıma gerek yoksa “Genel” bırakabilirsin.</Text>
      </View>
      <Text style={layout.subLabel}>1. Konu / Etiket seç</Text>
      {recommendations.some(tag=>setupTags.includes(tag))?<View style={ts.row}>
        {['',...recommendations.filter(tag=>setupTags.includes(tag))].map(tag=><CategoryChip key={tag} tag={tag}
          selected={draftTag===tag} onPress={()=>selectDraftTag(tag)}/>)}
        <Button title={draftTag&&!recommendations.includes(draftTag)?draftTag:'Diğer'} icon={ChevronDown} onPress={()=>setTagEditor('goal')}/>
      </View>:<Button size="large" style={layout.wizardAction} title={draftTag===null?'Konu / Etiket seç':draftTag||'Genel'} icon={ChevronDown} onPress={()=>setTagEditor('goal')}/>}

      <Text style={layout.subLabel}>2. Günde kaç dakika çalışacaksın?</Text>
      <View style={layout.durationShowcase}>
        <Pressable accessibilityRole="button" accessibilityLabel="15 dakika azalt" onPress={()=>{haptic.pick();changeDraftMinutes(Math.max(0,draftMinutes-15));}} style={({pressed})=>[layout.stepperBtn,layout.wizardStepper,pressed&&ts.pressed]}>
          <Minus size={18} color={tc.plum}/>
        </Pressable>
        <Animated.View style={{alignItems:'center',transform:[{scale:numPopAnim}]}}>
          <Text style={layout.durationReadout}>{draftMinutes>0?formatMinutes(draftMinutes):'Hedefsiz'}</Text>
          <Text style={ts.meta}>{activeSubject}{draftTag?` › ${draftTag}`:' › Genel'}</Text>
        </Animated.View>
        <Pressable accessibilityRole="button" accessibilityLabel="15 dakika artır" onPress={()=>{haptic.pick();changeDraftMinutes(Math.min(480,draftMinutes+15));}} style={({pressed})=>[layout.stepperBtn,layout.wizardStepper,pressed&&ts.pressed]}>
          <Plus size={18} color={tc.plum}/>
        </Pressable>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={layout.filterRow}>
        {QUICK_MINUTES.map(m=><Button key={m} title={`${m} dk`} hapticType="pick" selected={draftMinutes===m} onPress={()=>changeDraftMinutes(m)}/>)}
        <Button size="large" style={layout.wizardAction} title="Hedefsiz" hapticType="pick" selected={draftMinutes===0} onPress={()=>changeDraftMinutes(0)}/>
      </ScrollView>

      <View style={layout.dayDetails}>
        <Pressable accessibilityRole="button" accessibilityState={{expanded:dayDetailsOpen}}
          onPress={()=>{haptic.pick();if(dayDetailsOpen)Keyboard.dismiss();setDayDetailsOpen(open=>!open);}}
          style={({pressed})=>[layout.dayDetailsToggle,pressed&&ts.pressed]}>
          <CalendarDays size={16} color={tc.plum}/>
          <Text style={[ts.field,layout.flex]}>Detaylı belirle</Text>
          <ChevronDown size={16} color={tc.plum} style={dayDetailsOpen&&{transform:[{rotate:'180deg'}]}}/>
        </Pressable>
        <CollapsibleReveal open={dayDetailsOpen} contentStyle={layout.dayDetailsBody}>
          <View style={layout.dayDetailsRow}>
            {DAYS.map(({idx,short,name})=>{
              const selected=idx===selectedDayIdx;
              const minutes=weekDraft[idx];
              return <Pressable key={idx} accessibilityRole="button"
                accessibilityLabel={`${name}, ${minutes>0?formatMinutes(minutes):'dinlenme'}`}
                accessibilityState={{selected}} onPress={()=>{haptic.pick();setSelectedDayIdx(idx);}}
                style={({pressed})=>[layout.dayDetailsCell,selected&&layout.dayPillActive,pressed&&ts.pressed]}>
                <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}
                  style={[layout.dayDetailsName,selected&&layout.dayPillNameActive]}>{short}</Text>
                <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}
                  style={[layout.dayPillMin,layout.dayDetailsMinutes,selected&&layout.dayPillMinActive]}>{minutes} dk</Text>
              </Pressable>;
            })}
          </View>
          <View style={layout.dayDetailsStepper}>
            <Pressable accessibilityRole="button" accessibilityLabel={selectedDay.name+' süresini 1 dakika azalt'}
              disabled={selectedDayMinutes===0}
              onPress={()=>{haptic.pick();changeDraftDay(selectedDayIdx,selectedDayMinutes-1);}}
              style={({pressed})=>[layout.stepperBtn,layout.wizardStepper,selectedDayMinutes===0&&{opacity:0.45},pressed&&ts.pressed]}>
              <Minus size={17} color={tc.plum}/>
            </Pressable>
            <EntryMotion onChangeOnly motionKey={selectedDayIdx} style={layout.dayDetailsReadout}>
              <Text style={ts.meta}>{selectedDay.name}</Text>
              <Animated.View style={{transform:[{scale:dayPopAnim}]}}>
                <Text style={ts.field} accessibilityLiveRegion="polite">{formatMinutes(selectedDayMinutes)}</Text>
              </Animated.View>
              <Button size="large" title="Dinlenme günü" icon={Moon} quiet style={[layout.wizardAction,layout.restDayButton,selectedDayMinutes!==0&&ts.quiet]}
                selected={selectedDayMinutes===0} hapticType="pick"
                onPress={()=>changeDraftDay(selectedDayIdx,selectedDayMinutes===0?(draftMinutes||DEFAULT_SETUP_MINUTES):0)}/>
            </EntryMotion>
            <Pressable accessibilityRole="button" accessibilityLabel={selectedDay.name+' süresini 1 dakika artır'}
              disabled={selectedDayMinutes===1440}
              onPress={()=>{haptic.pick();changeDraftDay(selectedDayIdx,selectedDayMinutes+1);}}
              style={({pressed})=>[layout.stepperBtn,layout.wizardStepper,selectedDayMinutes===1440&&{opacity:0.45},pressed&&ts.pressed]}>
              <Plus size={17} color={tc.plum}/>
            </Pressable>
          </View>
          {needsStudyDay&&<Text style={ts.meta}>En az bir güne süre seç veya Hedefsiz’i seç.</Text>}
        </CollapsibleReveal>
      </View>
    </View>}

    {/* STEP 2B: ADD ANOTHER SUBCATEGORY */}
    {step===2&&askingAnother&&<View style={setupCard}>
      <View style={layout.subjectBanner}>
        <View style={[layout.bigSubjectIcon,{backgroundColor:activeMeta.tint,borderColor:activeMeta.edge,borderBottomColor:activeMeta.lip}]}>
          <ActiveIcon size={22} color={activeMeta.accent} strokeWidth={2.2}/>
        </View>
        <View style={{flex:1}}>
          <Text style={layout.kicker}>{activeSubject} · Kayıtlı hedefler</Text>
          <Text accessibilityRole="header" style={setupTitle}>Başka konu / etiket ekleyelim mi?</Text>
        </View>
      </View>

      <View style={{gap:8}}>
        {currentEntries.map(item=><View key={item.tag||'genel'} style={layout.planItem}>
          <CheckCircle2 size={18} color={tc.emerald}/>
          <View style={{flex:1}}>
            <Text style={ts.field}>{activeSubject} › {item.tag||'Genel'}</Text>
            <Text style={ts.meta}>{item.days?.some(day=>day!==item.minutes)?`Haftada ${formatMinutes(item.days.reduce((sum,day)=>sum+day,0))}`:`Günde ${formatMinutes(item.minutes)}`}</Text>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="Bu konu etiketini kaldır" onPress={()=>removeSubjectPlanEntry(activeSubject,item.tag)} style={({pressed})=>[layout.trashBtn,pressed&&ts.pressed]}>
            <Trash2 size={16} color={tc.dangerInk}/>
          </Pressable>
        </View>)}
      </View>

      <Button size="large" style={layout.wizardAction} title="+ Başka konuya da süre koy" icon={Plus} onPress={addAnotherSubcategory}/>
    </View>}

    {/* STEP 3: SUMMARY + OPTIONAL FIRST PDF */}
    {step===3&&<>
      <View style={setupCard}>
        <View style={ts.between}>
          <Text style={ts.field}>Oluşturduğun Çalışma Planı</Text>
          <View style={layout.countBadge}><Text style={layout.countText}>{selSubjects.length} ders</Text></View>
        </View>
        <View style={layout.goalGrid}>
          {selSubjects.flatMap(sub=>{
            const items=subjectPlans[sub]||[];
            const meta=subjectMeta(sub,dark);
            const Icon=meta.Icon;
            if(!items.length){
              return [<View key={sub} style={[layout.planItem,{flexGrow:1,flexBasis:'46%',minWidth:130,maxWidth:'100%'}]}>
                <View style={[layout.tileIcon,{backgroundColor:meta.tint}]}><Icon size={16} color={meta.accent}/></View>
                <View style={{flex:1,minWidth:0}}>
                  <Text numberOfLines={1} style={ts.field}>{sub}</Text>
                  <Text style={ts.meta}>Serbest</Text>
                </View>
                <CheckCircle2 size={17} color={tc.emerald}/>
              </View>];
            }
            return items.map(cfg=><View key={`${sub}::${cfg.tag}`} style={[layout.planItem,{flexGrow:1,flexBasis:'46%',minWidth:130,maxWidth:'100%'}]}>
              <View style={[layout.tileIcon,{backgroundColor:meta.tint}]}><Icon size={16} color={meta.accent}/></View>
              <View style={{flex:1,minWidth:0}}>
                <Text numberOfLines={1} style={ts.field}>{sub}{cfg.tag?` › ${cfg.tag}`:''}</Text>
                <Text style={ts.meta}>{formatMinutes(cfg.minutes)}{cfg.sundayOff?' · Paz 0':''}</Text>
              </View>
              <CheckCircle2 size={17} color={tc.emerald}/>
            </View>);
          })}
        </View>
      </View>

      {!plusActive&&<View style={setupCard}>
        <View style={ts.row}><Sparkles size={18} color={tc.plum}/><Text style={ts.field}>DersPDF Plus ile daha fazlası</Text></View>
        <Text style={ts.meta}>Kitaplık ve PDF okuma ücretsiz. Plus ek özellikler sunar.</Text>
        <PlusFeatureList/>
      </View>}

      <View style={setupCard}>
        <Pressable accessibilityRole="button" onPress={pickSetupPdf} style={({pressed})=>[layout.dropZone,{minHeight:spacious?184:128},pressed&&ts.pressed]}>
          <View style={layout.dropIcon}><Upload size={20} color={tc.plum}/></View>
          <Text style={ts.field}>{stagedAsset?'Başka PDF seç':'İlk PDF kitabını seç (isteğe bağlı)'}</Text>
          <Text style={[ts.meta,layout.center]}>İstersen hemen ekle, istersen doğrudan başla</Text>
        </Pressable>

        {stagedAsset&&<EntryMotion style={layout.stagedBox}>
          <View style={ts.book}><Cover seed={stagedAsset.name.length}/><Text numberOfLines={2} style={[ts.bookTitle,{flex:1}]}>{stagedAsset.name}</Text></View>
          <Text style={layout.subLabel}>Hangi derse eklensin?</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={layout.filterRow}>
            {[...selSubjects,'+'].map(v=><SubjectPill key={v} subject={v} title={v==='+'?'+ Sonra düzenle':v} selected={bookSub===v} compact onPress={()=>{setBookSub(v);setBookTag(subjectPlans[v]?.[0]?.tag||'');}}/>)}
          </ScrollView>
          {bookSub==='+'?<View style={ts.row}><Switch trackColor={{true:tc.plumBright}} value={bookCounts} onValueChange={setBookCounts}/><Text style={[ts.bodyText,layout.flex]}>Çalışma süresine dahil et</Text></View>:
          <Button size="large" style={layout.wizardAction} title={bookTag||'Genel'} icon={ChevronDown} onPress={()=>setTagEditor('book')}/>}
          <Button size="large" style={layout.wizardAction} title="Kitaplığa ekle" icon={Check} primary onPress={publishStagedBook}/>
        </EntryMotion>}

        {addedBooks.length>0&&<View style={{gap:6}}>
          {addedBooks.map((b,i)=><View key={`${b.name}-${i}`} style={layout.planItem}>
            <CheckCircle2 size={17} color={tc.emerald}/>
            <Text numberOfLines={1} style={[ts.field,{flex:1}]}>{b.name}</Text>
            <Text style={ts.meta}>{b.subject}</Text>
          </View>)}
        </View>}
      </View>
    </>}
  </>;

  const primaryAction=isWelcome
    ?{title:'Devam et',disabled:!!plus.busy,onPress:async()=>{
        if(inviteInput.trim()){
          if(!await plus.updateInvite('receive',inviteInput))return;
          setInviteInput('');
        }
        moveSetup(1,()=>setStep(-1));
      }}
    :step===-1
      ?{title:path?'Derslerimi seç':'Şimdilik atla',onPress:()=>moveSetup(1,()=>setStep(0)),disabled:!!options&&!profile.focus}
    :step===0
      ?{title:selSubjects.length?`Devam et · ${selSubjects.length} ders`:'Devam et',onPress:nextFromSubjects,disabled:!selSubjects.length}
      :step===1
        ?{title:'Süreleri belirle',onPress:nextFromTheme}
        :step===2
          ?(askingAnother
            ?{title:subjIndex<selSubjects.length-1?`Sıradaki: ${selSubjects[subjIndex+1]}`:'Özete geç',onPress:advanceSubjectOrSummary}
            :{title:'İleri',onPress:commitDraftAndAsk,disabled:needsStudyDay||(draftTag===null&&draftMinutes>0)})
          :{title:'Başlayalım!',onPress:finish};

  return <SafeAreaView style={ts.root}>
    <AmbientCanvas/>
    <KeyboardAvoidingView style={layout.flex} behavior={Platform.OS==='ios'?'padding':undefined}>
      <View style={[layout.wizardShell,spacious&&layout.wizardSpacious]}>
        <View style={ts.between}>
          <BrandLockup compact/>
          <View style={ts.row}>
            {!isWelcome&&<Text style={layout.stepCountText}>{currentProgressStep} / {totalSteps}</Text>}
            {canCancel&&<Button title="Kapat" quiet onPress={onCancel}/>}
          </View>
        </View>
        {!isWelcome&&<SetupProgress current={currentProgressStep} total={totalSteps} motionEnabled={motion.motionEnabled}/>}
        <ScrollView ref={setupScroll} style={layout.flex} contentContainerStyle={[layout.wizardScroll,isWelcome&&layout.wizardCentered]}
          onContentSizeChange={()=>{
            if(step===-1&&revealOptions.current){
              revealOptions.current=false;
              setupScroll.current?.scrollToEnd({animated:motion.motionEnabled});
            }
          }}
          keyboardDismissMode="on-drag" keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <Animated.View pointerEvents={motion.leaving?'none':'auto'} style={[layout.wizardQuestion,motion.contentStyle]}>
            {guide}
            {isWelcome&&!data.onboarded&&<InvitePanel setup plus={plus} input={inviteInput} onInput={setInviteInput}/>}
            {step===2&&selSubjects.length>1&&<ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={layout.filterRow}
              keyboardShouldPersistTaps="handled">
              {selSubjects.map((sub,i)=>{
                const doneCount=(subjectPlans[sub]||[]).length;
                return <SubjectPill key={sub} subject={sub} compact selected={i===subjIndex} badge={doneCount>0?String(doneCount):undefined} onPress={()=>{
                  if(i===subjIndex&&!askingAnother)return;
                  Keyboard.dismiss();
                  moveSetup(i<subjIndex?-1:1,()=>{setSubjIndex(i);loadDraftForSubject(sub);});
                }}/>;
              })}
            </ScrollView>}
            {stepContent}
          </Animated.View>
        </ScrollView>
        <View style={layout.wizardFooter}>
          <View style={layout.wizardFooterGroup}>
            {step>-2&&(step!==-1||!canCancel)&&<Button size="large" style={layout.wizardAction}
              title="Geri" icon={ChevronLeft} quiet disabled={motion.leaving} hapticType="none" onPress={goBack}/>}
            <Button size="large" style={[layout.wizardAction,layout.wizardPrimary]} title={primaryAction.title}
              icon={step===3?Sparkles:ArrowRight} primary disabled={motion.leaving||primaryAction.disabled}
              hapticType="none" onPress={primaryAction.onPress}/>
          </View>
        </View>
      </View>
    </KeyboardAvoidingView>
    {tagEditor&&<FloatingPanel title="Konu / Etiket seç" onClose={()=>{Keyboard.dismiss();setTagEditor(null);}}>
      <CategoryEditor kind="tag" names={setupTags} lockedNames={recommendations} selected={tagEditor==='book'?bookTag:draftTag}
        onPick={value=>{Keyboard.dismiss();(tagEditor==='book'?setBookTag:selectDraftTag)(value);setTagEditor(null);}}
        onAdd={name=>{
          if(setupTags.some(tag=>tag.toLocaleLowerCase('tr')===name.trim().toLocaleLowerCase('tr'))){
            Alert.alert('Bu konu / etiket zaten listede.');return false;
          }
          return onAddTag(name);
        }}
        onDelete={name=>{
          if(recommendations.includes(name)){Alert.alert('Bu etiket seçtiğin sınıfa göre sabit.','Sınıfı değiştirirsen kendiliğinden kalkar. Dilediğin başka konu veya etiketi ekleyebilirsin.');return;}
          const remove=()=>{
            setPendingTags(tags=>tags.filter(tag=>tag!==name));
            if(draftTag===name)setDraftTag('');
            if(bookTag===name)setBookTag('');
            setAddedBooks(books=>books.map(book=>book.tag===name?{...book,tag:''}:book));
            setSubjectPlans(prev=>Object.fromEntries(Object.entries(prev).map(([subject,entries])=>[subject,entries.filter(entry=>entry.tag!==name)])));
          };
          if(!data.tags.includes(name)&&!addedBooks.some(book=>book.tag===name))remove();
          else onDeleteCategory('tag',name,remove);
        }}/>
    </FloatingPanel>}
  </SafeAreaView>;
}

function Home({theme,readerColors,onChangeTheme,onPreviewSplash,setupCovered,plus,themeLibrary,themeActions}){
  const {c:tc,dark,s:ts}=useTheme();
  const layout=useMemo(()=>tc===themes[theme]?LAYOUT_STYLES[theme]:makeLayout(tc),[tc,theme]);

  const [data,refresh]=useState(dashboard),[reader,setReader]=useState(null),[filter,setFilter]=useState('Tümü');
  const [setupOpen,setSetupOpen]=useState(!data.onboarded);
  const [form,setForm]=useState(null),[asset,setAsset]=useState(null),[editingBook,setEditingBook]=useState(null);
  const [tour,setTour]=useState(null);
  const tourStop=tour?DURI_TOUR[tour.index]:null;
  const tourPanel=tour?.detail?tourStop.panel:null;
  const tourTargets=useRef(Object.fromEntries(DURI_TOUR.map(({id})=>[id,{current:null}]))).current;
  const openingTourPdf=useRef(false);
  const plusReturnTo=useRef('settings');
  const [subject,setSubject]=useState('Matematik'),[tag,setTag]=useState(''),[counts,setCounts]=useState(true);
  const [goalHours,setGoalHours]=useState('1'),[goalMins,setGoalMins]=useState('0'),[goalDays,setGoalDays]=useState(()=>makeWeekDays(60,false));
  const [goalRemOn,setGoalRemOn]=useState(true),[goalRemTime,setGoalRemTime]=useState('19:00');
  const [tagFilter,setTagFilter]=useState(''),[customSubject,setCustomSubject]=useState(false);
  const [customTag,setCustomTag]=useState(false),[newTagName,setNewTagName]=useState('');
  const [goalTagEditorOpen,setGoalTagEditorOpen]=useState(false);
  const [goalDetailOpen,setGoalDetailOpen]=useState(false);
  const [goalSelectedDayIdx,setGoalSelectedDayIdx]=useState(DAYS[0].idx);
  const [fbKind,setFbKind]=useState('Öneri'),[fbText,setFbText]=useState('');
  const [rightTab,setRightTab]=useState('goals'); // 'goals' | 'reminders' | 'sessions'
  const [duriBreak,setDuriBreak]=useState(data.duriBreak);
  const [duriDialogue,setDuriDialogue]=useState(null);
  const lastDuriCue=useRef(null);
  const greetedDuriSession=useRef(null);
  const [showAllGoals,setShowAllGoals]=useState(false);
  const [categoriesOpen,setCategoriesOpen]=useState(false);
  const [categoryKind,setCategoryKind]=useState('subject');

  // PDF Cover extraction queue + Book Options & Home Share modals
  const [failedCovers,setFailedCovers]=useState({});
  const [manualCoverJob,setManualCoverJob]=useState(null);
  const [optBook,setOptBook]=useState(null);
  const [photoSetup,setPhotoSetup]=useState(null);
  const [libraryKind,setLibraryKind]=useState('book');
  const sortButton=useRef(null);
  const [sortAnchor,setSortAnchor]=useState(null);
  const [draggingShelf,setDraggingShelf]=useState(false);
  const shelfLayouts=useRef(new Map());
  const [shelfPage,setShelfPage]=useState(0);
  const [searchOpen,setSearchOpen]=useState(false),[query,setQuery]=useState('');
  const searchInputRef=useRef(null);
  const [policy,setPolicy]=useState(null);
  const [optTitle,setOptTitle]=useState('');
  const [optCoverPage,setOptCoverPage]=useState(1);
  const [shareBook,setShareBook]=useState(null);
  const [shareMarked,setShareMarked]=useState(true);
  const [shareLink,setShareLink]=useState('');
  const homeShareRequest=useRef(null);
  const [shareBusy,setShareBusy]=useState(false);
  const [shareProgress,setShareProgress]=useState(null);

  const homeAnim=useRef(new Animated.Value(0)).current;
  const libraryScroll=useRef(null);
  const progressScroll=useRef(null);
  const libraryPosition=useRef({contentY:0,shelfY:0});
  const {width,height}=useWindowDimensions();
  useEffect(()=>{setSortAnchor(null);},[width,height]);
  const wide=width>height||width>=680;
  const [gridWidth,setGridWidth]=useState(0);
  const gridGap=layout.coverGrid.gap;
  // Defterlerde sayfada 2 kutu var: her biri tam genişlikte büyür. Kitaplarda ızgara aynı kalır.
  const notebookView=libraryKind==='notebook';
  const columns=notebookView?2:Math.max(1,Math.floor((gridWidth+gridGap)/(148+gridGap)));
  const cardWidth=gridWidth?(notebookView?Math.floor((gridWidth-gridGap)/2):Math.min(204,Math.floor((gridWidth+gridGap)/columns)-gridGap)):148;
  const subjects=[...new Set([...(data.subjects||['Matematik','Türkçe']),...data.books.map(b=>b.subject),...data.goals.map(g=>g.subject),'+'])];
  const tags=data.tags;
  // Kitaplık: PDF kitaplar ya da defterler (libraryKind ile değişir).
  const libraryBooks=data.books.filter(b=>(b.kind||'book')===libraryKind);
  const booksInFilter=libraryBooks.filter(book=>filter==='Tümü'||book.subject===filter);
  const tagBookCounts=new Map();
  for(const book of booksInFilter){
    if(book.tag)tagBookCounts.set(book.tag,(tagBookCounts.get(book.tag)||0)+1);
  }
  const shelfTags=tags.filter(name=>tagBookCounts.has(name));
  const shelfTag=tagBookCounts.has(tagFilter)?tagFilter:'';

  function closeCategories(){
    Keyboard.dismiss();
    setCategoriesOpen(false);
  }

  function addCategory(kind,value){
    const name=value.trim();
    const names=kind==='subject'?subjects:tags;
    if(names.some(value=>value.toLocaleLowerCase('tr')===name.toLocaleLowerCase('tr'))){
      Alert.alert('Bu kategori zaten var.');
      return false;
    }
    try{
      createCategory(kind,name);
      Keyboard.dismiss();
      refresh(dashboard());
      haptic.success();
      return true;
    }catch(e){Alert.alert('Kategori eklenemedi',e.message);return false;}
  }

  useEffect(()=>{
    if(!categoriesOpen)return;
    const handler=BackHandler.addEventListener('hardwareBackPress',()=>{closeCategories();return true;});
    return ()=>handler.remove();
  },[categoriesOpen]);

  function confirmCategoryDeletion(kind,name,afterDelete){
    const description=kind==='subject'
      ? 'Kitaplar + Alanı’na taşınacak ve bu dersin hedefleri kaldırılacak.'
      : 'Bu ortak konu etiketi tüm derslerden kaldırılacak. Kitaplar kendi derslerinde kalacak ve bu etikete bağlı hedefler kaldırılacak.';
    Alert.alert(name+' silinsin mi?',description+' Geçmiş çalışma süreleri korunacak.',[
      {text:'Vazgeç',style:'cancel'},
      {text:'Sil',style:'destructive',onPress:()=>{
        try{
          deleteCategory(kind,name);
          if(kind==='subject'&&filter===name){setFilter('Tümü');setTagFilter('');}
          if(kind==='tag'&&tagFilter===name)setTagFilter('');
          refresh(dashboard());
          afterDelete?.();
        }catch(e){Alert.alert('Kategori silinemedi',e.message);}
      }},
    ]);
  }

  useEffect(()=>{
    if(!setupOpen&&!reader){
      homeAnim.setValue(0);
      Animated.spring(homeAnim,{toValue:1,damping:22,stiffness:210,mass:0.85,useNativeDriver:true}).start();
    }
  },[setupOpen,reader,homeAnim]);

  function openTour(fromSettings){
    setForm(null);
    setTour({index:0,detail:false,fromSettings});
  }

  function finishTour(fromSettings){
    saveSettings({duriTourVersion:DURI_TOUR_VERSION});
    refresh(dashboard());
    setTour(null);
    setForm(fromSettings?'settings':null);
  }

  function advanceTour(){
    if(tour.index===DURI_TOUR.length-1){finishTour(tour.fromSettings);return;}
    setTour({...tour,index:tour.index+1,detail:false});
  }

  function openCategories(){
    setCategoryKind('subject');
    setCategoriesOpen(true);
  }

  function openSettings(){
    haptic.tap();
    setForm('settings');
  }

  function openPlusForm(next,from='settings'){
    plusReturnTo.current=from;
    plus.clearMessage();
    setForm(next);
  }

  function closePlusForm(){
    Keyboard.dismiss();
    setForm(plusReturnTo.current);
  }

  async function openTourTarget(){
    if(openingTourPdf.current)return;
    if(tourStop.id==='pdf'){
      openingTourPdf.current=true;
      try{if(!await pick())return;}finally{openingTourPdf.current=false;}
    }else if(tourStop.id==='categories')openCategories();
    else if(tourStop.id==='settings')openSettings();
    setTour(current=>current?{...current,detail:true}:null);
  }

  const showTour=!!tour&&!tour.detail&&!form&&!categoriesOpen&&!reader&&!setupOpen;

  useEffect(()=>{
    if(data.onboarded&&data.settings?.duriTourVersion!==DURI_TOUR_VERSION&&!setupCovered&&!setupOpen&&!reader&&!form&&!tour)openTour(false);
  },[data.onboarded,data.settings?.duriTourVersion,setupCovered,setupOpen,reader,form,tour]);

  useEffect(()=>{
    if(!showTour)return;
    const {contentY,shelfY}=libraryPosition.current;
    const shelfStop=tourStop.id==='pdf'||tourStop.id==='categories';
    libraryScroll.current?.scrollTo({y:!wide&&shelfStop?Math.max(0,contentY+shelfY-24):0,animated:false});
    if(wide&&!shelfStop)progressScroll.current?.scrollTo({y:0,animated:false});
  },[showTour,tourStop?.id,wide,width,height]);

  useEffect(()=>{
    if(!tourPanel)return;
    const panelClosed=tourPanel==='categories'?!categoriesOpen:!form;
    if(panelClosed)advanceTour();
  },[tourPanel,categoriesOpen,form]);

  useEffect(()=>{
    if(!form&&!showTour)return;
    const handler=BackHandler.addEventListener('hardwareBackPress',()=>{
      Keyboard.dismiss();
      if(policy){setPolicy(null);return true;}
      if(goalTagEditorOpen){setGoalTagEditorOpen(false);return true;}
      if(showTour){
        if(tour.index>0)setTour({...tour,index:tour.index-1});else finishTour(tour.fromSettings);
        return true;
      }
      if(form==='plus-theme'||form==='plus'){closePlusForm();return true;}
      setForm(form==='feedback'?'settings':null);
      setEditingBook(null);
      return true;
    });
    return ()=>handler.remove();
  },[form,goalTagEditorOpen,showTour,tour,policy]);

  function stage(nextAsset){
    setSetupOpen(false);
    setEditingBook(null);
    setAsset(nextAsset);
    setSubject(filter==='Tümü'?(subjects[0]||'+'):filter);
    setTag(shelfTag||'');
    setCustomSubject(false);
    setCustomTag(false);
    setGoalTagEditorOpen(false);
    setCounts(true);
    setForm('book');
  }

  const bookReceiver=useBookReceiver(stage,!!reader);
  useEffect(()=>{
    if(form!=='book'||!asset?.shared)return;
    return ()=>{
      const file=new File(asset.uri);
      if(file.exists)file.delete();
    };
  },[asset,form]);

  // Defter: seçilen şablonla boş bir PDF üretir ve normal "kitaplığa ekle" (kategori) akışına verir.
  const [nbName,setNbName]=useState(''),[nbTemplate,setNbTemplate]=useState('lined'),[nbPages,setNbPages]=useState(50),[nbBusy,setNbBusy]=useState(false);
  const [nbCover,setNbCover]=useState({style:'pdf',uri:''});
  function openNotebook(){
    haptic.tap();
    const used=data.books.filter(b=>/^Defter\b/i.test(b.name||'')).length;
    setNbName('Defter '+(used+1));setNbTemplate('lined');setNbPages(50);setNbCover({style:'pdf',uri:''});
    setForm('notebook');
  }
  async function makeNotebook(){
    if(nbBusy)return;
    setNbBusy(true);
    try{
      const file=await createNotebookFile({name:nbName,template:nbTemplate,pages:nbPages});
      haptic.pick();
      stage({...file,cover:nbCover,kind:'notebook'});
    }catch(e){Alert.alert('Defter oluşturulamadı',e.message);}
    finally{setNbBusy(false);}
  }

  // Kapak: hazır tema ya da galeriden fotoğraf. Fotoğraf, kitap kaydedildikten sonra kalıcı klasöre kopyalanır.
  // Galeriden (fotoğraf kitaplığından) seçer; dosya tarayıcısı açılmaz.
  async function pickCoverPhoto(){
    try{
      const result=await ImagePicker.launchImageLibraryAsync({mediaTypes:['images'],allowsEditing:false,quality:0.9,base64:false});
      if(result.canceled||!result.assets?.length)return null;
      haptic.pick();
      return result.assets[0].uri;
    }catch(e){Alert.alert('Fotoğraf seçilemedi',e.message);return null;}
  }
  // Fotoğraf kapak DersPDF Plus özelliği: ücretsiz kullanıcı Plus sayfasına yönlendirilir.
  function requirePlusForPhoto(){
    if(!plus.active){
      haptic.tap();
      // Kapak seçenekleri bir Modal (üst katman): Plus ekranının görünmesi için önce kapanmalı.
      setOptBook(null);
      openPlusForm('plus',null);
      return false;
    }
    return true;
  }
  // Fotoğraf seçilince ayar balonu açılır: ad şeridi ve sığdır/doldur anahtarları, canlı önizleme.
  const photoStyleOf=s=>coverStyleWith('photo'+(s.title?'-title':'')+(s.fill?'-fill':''),s.t||{zoom:1,x:0,y:0});
  function openPhotoSetup(uri,target,book=null){
    setPhotoSetup({uri,target,book,title:false,fill:false,step:null,t:{zoom:1,x:0,y:0}});
  }
  function cancelPhotoSetup(){
    const s=photoSetup;
    setPhotoSetup(null);
    if(s?.target==='book'&&s.book)setOptBook(s.book);
  }
  function savePhotoSetup(){
    const s=photoSetup;
    if(!s)return;
    const style=photoStyleOf(s);
    setPhotoSetup(null);
    if(s.target==='nb'){setNbCover({style,uri:s.uri});return;}
    try{
      saveBookCover(s.book.id,saveCoverPhoto(s.book.id,s.uri),1,style);
      const next=dashboard();refresh(next);
      setOptBook(next.books.find(x=>x.id===s.book.id)||null);
    }catch(e){Alert.alert('Kapak kaydedilemedi',e.message);}
  }
  async function pickNbPhoto(){
    if(!requirePlusForPhoto())return;
    const uri=await pickCoverPhoto();
    if(uri)openPhotoSetup(uri,'nb');
  }
  function applyNewCover(bookId,cover){
    if(!cover)return;
    if(String(cover.style).startsWith('photo')&&cover.uri)saveBookCover(bookId,saveCoverPhoto(bookId,cover.uri),1,cover.style);
    else if(cover.style&&cover.style!=='pdf')saveBookCoverStyle(bookId,cover.style);
  }
  async function pickBookPhoto(book){
    if(!requirePlusForPhoto())return;
    const uri=await pickCoverPhoto();
    if(!uri||!book)return;
    setOptBook(null);
    openPhotoSetup(uri,'book',book);
  }

  async function pick(){
    haptic.tap();
    try{const result=await Picker.getDocumentAsync({type:'application/pdf',copyToCacheDirectory:Platform.OS!=='android'});
      if(!result.canceled){haptic.pick();stage(result.assets[0]);return true;}
    }catch(e){Alert.alert('PDF seçilemedi',e.message);}
    return false;
  }

  // Takıldığım sorular: PDF'ler arası tek liste ve okuyucudaki ‹ 1 / N › gezinmesi (yalnızca Plus).
  const [questionFocus,setQuestionFocus]=useState(null);
  const [questionList,setQuestionList]=useState([]);
  useEffect(()=>{setQuestionList(openQuestions());},[reader,form,data]);

  // Duri'nin hafızası: çalışma alışkanlıkları, bekleyen sorular, tekrarlar ve sınav tarihi
  const [memoryTick,setMemoryTick]=useState(0);
  const memory=useMemo(()=>({...duriMemory(),reviews:listReviews()}),[data,reader,form,memoryTick]);
  const dueReviews=memory.reviews.filter(item=>item.due<=Date.now());
  const duriPts=useMemo(()=>duriPoints(),[data,reader,form,memoryTick]);
  const exam=useMemo(()=>{
    const st=data.settings||{};
    if(!st.examDate||!st.examName)return null;
    const [y,m,d]=String(st.examDate).split('-').map(Number);
    const at=new Date(y,m-1,d).getTime();
    if(!at)return null;
    return {name:st.examName,at,days:Math.round((at-new Date().setHours(0,0,0,0))/86400000)};
  },[data.settings]);
  const [examPreset,setExamPreset]=useState(()=>{const n=data.settings?.examName;return !n?'YKS':['YKS','LGS','KPSS'].includes(n)?n:'Özel';});
  const [examName,setExamName]=useState(()=>data.settings?.examName||'YKS');
  const examParts=String(data.settings?.examDate||'').split('-');
  const [examD,setExamD]=useState(()=>examParts[2]?String(Number(examParts[2])):'');
  const [examM,setExamM]=useState(()=>examParts[1]?String(Number(examParts[1])):'');
  const [examY,setExamY]=useState(()=>examParts[0]||'');
  const notifyOpen=useRef(null);
  function saveExam(){
    const d=Number(examD),m=Number(examM),y=Number(examY),name=examName.trim();
    const at=new Date(y,m-1,d);
    if(!name){Alert.alert('Sınav adı gerekli','Sınavın adını yaz.');return;}
    if(!d||!m||y<2024||at.getFullYear()!==y||at.getMonth()!==m-1||at.getDate()!==d){Alert.alert('Tarih geçersiz','Gün, ay ve yılı kontrol et.');return;}
    if(at.getTime()<new Date().setHours(0,0,0,0)){Alert.alert('Tarih geçmiş','Gelecekteki bir tarih girmelisin.');return;}
    Keyboard.dismiss();haptic.success();
    saveSettings({examName:name,examDate:`${y}-${String(m).padStart(2,'0')}-${String(d).padStart(2,'0')}`});
    refresh(dashboard());
    scheduleExamCountdown(name,at.getTime());
  }
  function removeExam(){
    haptic.tap();
    saveSettings({examName:'',examDate:''});
    setExamD('');setExamM('');setExamY('');
    refresh(dashboard());clearExamCountdown();
  }
  function openReviewAt(item){
    haptic.tap();
    savePage(item.bookId,item.page);
    setForm(null);
    setReader(bookForQuestion(item));
  }
  function doneReview(item){
    haptic.success();
    const next=completeReviewStep(item.id);
    if(next)scheduleReview({id:item.id,title:item.title||item.name},next);else cancelNotification('review-'+item.id);
    setMemoryTick(t=>t+1);
  }
  function dropReview(item){
    haptic.tap();removeReview(item.id);cancelNotification('review-'+item.id);setMemoryTick(t=>t+1);
  }
  notifyOpen.current=payload=>{
    if(!payload)return;
    if(payload.kind==='review'){
      const item=listReviews().find(r=>r.id===payload.id);
      if(item)openReviewAt(item);else setForm('reviews');
    }else if(payload.kind==='exam')setForm('settings');
  };
  useEffect(()=>onNotificationOpen(payload=>notifyOpen.current?.(payload)),[]);
  function reviewDueText(due){
    const n=Math.ceil((due-Date.now())/86400000);
    return n<=0?'Bugün':n===1?'Yarın':`${n} gün sonra`;
  }
  const REASON_TIPS={
    hesap:'Bu hafta en çok hesap hatası yaptın. Çözümü bitirince sonucu bir kez geri yerine koyarak kontrol etmeyi dene.',
    bilgi:'Bu hafta en çok bilgi eksiği çıktı. Takıldığın konuları toparlayıp tekrar planlayalım.',
    sure:'Bu hafta süre yetmedi dedin. Sorulara kısa zaman sınırı koyup hız çalışması yapabiliriz.',
    dikkat:'Bu hafta dikkatsizlik öne çıktı. Soruyu iki kez okumak çok şey değiştirir.',
  };
  // Aynı gün içinde sabit kalan, günler arasında dönen hafıza cümlesi seçer.
  function pickMemoryPrompt(extra){
    if(exam&&exam.days===0)return {kind:'examToday',event:'examToday',mood:'cheer',details:{exam:exam.name}};
    if(dueReviews.length)return {kind:'reviewDue',event:'reviewDue',mood:'focus',details:{count:dueReviews.length},cta:'Tekrarları aç',onCta:()=>setForm('reviews')};
    const options=[];
    if(extra)options.push(extra);
    if(exam&&exam.days>0&&exam.days<=120)options.push({kind:exam.days<=30?'examSoon':'examFar',event:'exam',mood:'focus',details:{exam:exam.name,days:exam.days}});
    if(plus.active&&memory.openQuestions>0)options.push({kind:'pendingQuestions',event:'pending'+memory.openQuestions,mood:'curious',details:{count:memory.openQuestions},cta:'Soruları aç',onCta:()=>setForm('stuck')});
    if(memory.daysSinceStudy!==null&&memory.daysSinceStudy>=2)options.push({kind:'comeback',event:'comeback',mood:'curious',details:{days:memory.daysSinceStudy}});
    if(memory.neglected.length)options.push({kind:'neglected',event:'neglected'+memory.neglected[0],mood:'curious',details:{lesson:memory.neglected[0]}});
    if(memory.topReason&&REASON_TIPS[memory.topReason])options.push({kind:'reasonTip',event:'tip'+memory.topReason,mood:'calm',details:{tip:REASON_TIPS[memory.topReason]}});
    if(!options.length)return null;
    const now=new Date();
    const dayOfYear=Math.floor((now-new Date(now.getFullYear(),0,0))/86400000);
    return options[dayOfYear%options.length];
  }
  function bookForQuestion(item){
    return data.books.find(b=>b.id===item.bookId)||{id:item.bookId,name:item.name,subject:item.subject,tag:item.tag,counts:item.counts};
  }
  function openQuestionAt(list,index){
    const item=list[index];if(!item)return;
    haptic.tap();
    setQuestionFocus({list,index});
    setForm(null);
    setReader(bookForQuestion(item));
  }
  function goToQuestion(next){
    if(!questionFocus)return;
    const item=questionFocus.list[next];if(!item)return;
    setQuestionFocus({list:questionFocus.list,index:next});
    if(!reader||item.bookId!==reader.id)setReader(bookForQuestion(item));
  }
  function solveFocusedQuestion(id,reason=''){
    solveQuestion(id,reason);
    const remaining=openQuestions();
    setQuestionList(remaining);
    // PDF içinden çözüldü işaretlendiğinde gezinme açık değilse yalnızca liste güncellenir.
    if(!questionFocus){return;}
    if(!remaining.length){setQuestionFocus(null);return;}
    const index=Math.min(questionFocus?.index??0,remaining.length-1);
    const item=remaining[index];
    setQuestionFocus({list:remaining,index});
    if(reader&&item.bookId!==reader.id)setReader(bookForQuestion(item));
  }

  function openBook(b){
    haptic.tap();
    if(!b.categorized){
      setEditingBook(b);
      setSubject(b.subject||'+');
      setTag(b.tag||'');
      setCounts(!!b.counts);
      setCustomSubject(false);
      setForm('categorize');
      return;
    }
    setReader(b);
  }

  function openMoveForm(b){
    haptic.tap();
    setEditingBook(b);
    setSubject(b.subject||'+');
    setTag(b.tag||'');
    setCounts(!!b.counts);
    setCustomSubject(false);
    setForm('move');
  }

  function save(){
    const category=subject.trim();
    if(!category)return Alert.alert('Bir ders adı gir.');
    try{
      if(form==='book'){
        const cleanTag=category==='+'?'':(tag||'').trim();
        const newId=importBook(asset,category,cleanTag,category!=='+'||counts,true,asset?.kind||'book');
        applyNewCover(newId,asset?.cover);
        setLibraryKind(asset?.kind==='notebook'?'notebook':'book');
        setFilter(category);setTagFilter(cleanTag);
      }else if(form==='move'||form==='categorize'){
        const cleanTag=category==='+'?'':(tag||'').trim();
        moveBook(editingBook.id,category,cleanTag,category!=='+'||counts,true);
        const updated={...editingBook,subject:category,tag:cleanTag,counts:category!=='+'||counts?1:0,categorized:1};
        const shouldOpen=form==='categorize';
        haptic.success();
        Keyboard.dismiss();refresh(dashboard());setForm(null);setEditingBook(null);
        if(shouldOpen)setReader(updated);
        return;
      }else if(form==='goal'){
        const h=Math.max(0,parseInt(goalHours||'0',10)||0);
        const m=Math.max(0,parseInt(goalMins||'0',10)||0);
        const totalMin=h*60+m;
        if(totalMin<1||totalMin>1440)return Alert.alert('1 dakika ile 24 saat arasında hedef gir.');
        if(!goalDays.some(d=>d>0))return Alert.alert('En az bir güne çalışma süresi ver.');
        if(goalDays.some(d=>d>1440))return Alert.alert('Günlük hedef en fazla 24 saat olabilir.');
        setGoal(category,totalMin,category==='+'?'':(tag||'').trim(),goalDays,goalRemOn,goalRemTime);
      }
      haptic.success();
      Keyboard.dismiss();refresh(dashboard());setForm(null);setEditingBook(null);
    }catch(e){Alert.alert('Kaydedilemedi',e.message);}
  }

  function loadGoal(sub,defaultTag=''){
    const match=data.goals.find(g=>g.subject===sub&&(g.tag||'')===defaultTag);
    const mins=match?.minutes??60;
    setSubject(sub);
    setTag(sub==='+'?'':defaultTag);
    setGoalHours(String(Math.floor(mins/60)));
    setGoalMins(String(mins%60));
    setGoalDays(match?parseDays(match.days,mins):makeWeekDays(mins,false));
    setGoalRemOn(match?match.reminder_enabled!==0:true);
    setGoalRemTime(match?.reminder_time||'19:00');
  }

  function openGoalForm(defaultSubject,defaultTag=''){
    haptic.tap();
    const sub=subjects.includes(defaultSubject)?defaultSubject:subjects[0]||'Matematik';
    loadGoal(sub,tags.includes(defaultTag)?defaultTag:'');
    setCustomSubject(false);
    setCustomTag(false);
    setNewTagName('');
    setGoalTagEditorOpen(false);
    setGoalDetailOpen(false);
    setGoalSelectedDayIdx(DAYS[0].idx);
    setForm('goal');
  }

  function addCustomGoalTag(rawName){
    const name=(rawName||'').trim();
    if(!name)return false;
    if(!addCategory('tag',name))return false;
    setNewTagName('');
    setCustomTag(false);
    if(form==='goal')loadGoal(subject,name);
    else setTag(name);
    return true;
  }

  function applyGoalBaseMinutes(nextMin){
    const clamped=Math.max(15,Math.min(1440,nextMin));
    setGoalHours(String(Math.floor(clamped/60)));
    setGoalMins(String(clamped%60));
    setGoalDays(prev=>{
      const anyActive=prev.some(x=>x>0);
      return prev.map(x=>(x>0||!anyActive)?clamped:0);
    });
  }

  function changeSingleGoalDay(dayIdx,nextMin){
    const clamped=Math.max(0,Math.min(1440,nextMin));
    setGoalDays(prev=>{
      const next=prev.map((v,i)=>i===dayIdx?clamped:v);
      const active=next.filter(v=>v>0);
      if(active.length){
        const refMin=next[dayIdx]>0?next[dayIdx]:active[0];
        setGoalHours(String(Math.floor(refMin/60)));
        setGoalMins(String(refMin%60));
      }
      return next;
    });
  }

  const totalWorkedMs=data.totals.reduce((acc,row)=>acc+row.ms,0);
  // Takıldığım Sorular: aynı adlı PDF'ler "Kitap 1/2" ile ayırt edilir.
  const sameNameCount={},sameNameIndex={};
  {const seen={};for(const q of questionList){
    if(sameNameIndex[q.bookId]!==undefined)continue;
    seen[q.name]=(seen[q.name]||0)+1;sameNameIndex[q.bookId]=seen[q.name];
  }
  for(const q of questionList)sameNameCount[q.name]=Math.max(sameNameCount[q.name]||0,sameNameIndex[q.bookId]);}
  const {minutes:totalTodayGoalMin,percent:overallPct,remainingMs:remainingTotalMs}=useMemo(
    ()=>goalProgress(data.goals,data.detailedTotals,data.todayDow),[data]);
  // Devam kartı yalnızca gerçekten açılmış (used > 0) en son kitabı gösterir; yoksa kart gizlenir.
  const lastStudied=data.books.find(b=>(b.used||0)>0)||null;
  const todaySessionCount=data.detailedTotals.reduce((acc,row)=>acc+(row.count||0),0);

  const weeklyWorkedMs=data.weeklyTotals.reduce((acc,row)=>acc+row.ms,0);
  const {minutes:weeklyGoalMin,percent:weeklyPct}=useMemo(
    ()=>goalProgress(data.goals,data.weeklyTotals),[data]);

  // Weekly 7-day total target minutes per weekday (Pzt -> Paz)
  const dayPlanTotals=useMemo(()=>DAYS.map(d=>{
    const total=goalProgress(data.goals,[],d.idx).minutes;
    return {...d,totalMin:total,isToday:d.idx===data.todayDow};
  }),[data.goals,data.todayDow]);

  // Subject book counts & completion status for badges on SubjectPill
  const bookCountsBySub=useMemo(()=>{
    const map={'Tümü':libraryBooks.length};
    for(const b of libraryBooks)map[b.subject]=(map[b.subject]||0)+1;
    return map;
  },[data.books,libraryKind]);

  const orderedSubjects=useMemo(()=>{
    const nonEmpty=subjects.filter(v=>(bookCountsBySub[v]||0)>0).sort((a,b)=>(bookCountsBySub[b]||0)-(bookCountsBySub[a]||0));
    const emptyRegular=subjects.filter(v=>v!=='+'&&!(bookCountsBySub[v]>0));
    const emptyPlus=subjects.includes('+')&&!(bookCountsBySub['+']>0)?['+']:[];
    return ['Tümü',...nonEmpty,...emptyRegular,...emptyPlus];
  },[subjects,bookCountsBySub]);

  const subjectGoalDoneMap=useMemo(()=>{
    const map={};
    for(const g of data.goals){
      const tMin=targetForDay(g,data.todayDow);
      if(tMin<=0)continue;
      const worked=goalWork(g,data.detailedTotals);
      if(map[g.subject]===undefined)map[g.subject]=true;
      if(worked<tMin*60000)map[g.subject]=false;
    }
    return map;
  },[data.goals,data.detailedTotals,data.todayDow]);

  const breakdown=useMemo(()=>{
    const map=new Map();
    for(const g of data.goals){
      const key=`${g.subject}::${g.tag||''}`;
      map.set(key,{
        key,subject:g.subject,tag:g.tag||'',
        todayGoalMin:targetForDay(g,data.todayDow),
        weekGoalMin:weeklyTargetForGoal(g),
        ms:goalWork(g,data.detailedTotals)
      });
    }
    for(const t of data.detailedTotals){
      const key=`${t.subject}::${t.tag||''}`;
      if(!map.has(key)&&!map.has(t.subject+'::')){
        map.set(key,{key,subject:t.subject,tag:t.tag||'',todayGoalMin:0,weekGoalMin:0,ms:t.ms});
      }
    }
    return [...map.values()].sort((a,b)=>(b.todayGoalMin>0?1:0)-(a.todayGoalMin>0?1:0)||b.ms-a.ms);
  },[data.goals,data.detailedTotals,data.todayDow]);

  function openDuriShelf(scope){
    haptic.pick();
    setFilter(scope.subject);
    setTagFilter(scope.tag||'');
    const {contentY,shelfY}=libraryPosition.current;
    libraryScroll.current?.scrollTo({y:wide?0:contentY+shelfY,animated:true});
  }

  function updateDuriBreak(value){
    saveDuriBreak(value);
    setDuriBreak(value);
  }

  const todayStart=new Date().setHours(0,0,0,0);
  const activeDuriBreak=duriBreak?.startedAt>=todayStart?duriBreak:null;
  const recentSession=data.recentSessions[0];
  const latestToday=recentSession?.end>todayStart?recentSession:null;
  useStoreReview(reader,latestToday,!!(form||setupOpen||tour||categoriesOpen||policy||photoSetup||optBook||shareBook));

  function getDuriPrompt(){
    if(!data.books.length){
      if(libraryKind==='notebook')return {kind:'firstNotebook',mood:'curious',cta:'Defter oluştur',onCta:openNotebook};
      return {kind:'firstBook',mood:'curious',cta:'PDF ekle',onCta:pick};
    }

    const goalsToday=data.goals.flatMap(goal=>{
      const target=targetForDay(goal,data.todayDow);
      if(!target)return [];
      const workedMs=goalWork(goal,data.detailedTotals);
      return [{...goal,remainingMin:Math.max(0,Math.ceil((target*60000-workedMs)/60000))}];
    });
    if(goalsToday.length&&goalsToday.every(goal=>goal.remainingMin===0)){
      return {kind:'dayDone',mood:'celebrate'};
    }

    const lastSession=latestToday&&subjects.includes(latestToday.subject)?latestToday:null;
    if(lastSession){
      const {subject:lesson,tag:subCategory}=lastSession;
      const lastGoal=goalsToday.find(goal=>goal.subject===lesson&&goal.tag===subCategory)
        ||goalsToday.find(goal=>goal.subject===lesson&&!goal.tag);
      const label=[lesson==='+'?'+ Alanı':lesson,lastGoal?.tag??subCategory].filter(Boolean).join(' · ');
      const event=lastSession.id;
      if(lastGoal?.remainingMin===0){
        return {kind:'goalDone',event,mood:'celebrate',details:{lesson:label}};
      }
      const onCta=()=>openDuriShelf(lastSession);
      if(activeDuriBreak?.sessionId===event){
        return {kind:'breakAccepted',event,mood:'calm',cta:'Dersteki kitapları aç',onCta};
      }
      const longBreakAt=lastSession.end+DURI_LONG_BREAK_MS;
      const time=lastGoal?formatMinutes(lastGoal.remainingMin):'';
      const kind=Date.now()>=longBreakAt?'longBreak':lastGoal&&lastGoal.remainingMin<=10?'nearGoal':'shortBreak';
      return {
        kind,event,longBreakAt,mood:'curious',details:{lesson:label,time,remaining:time?` Hedefe ${time} kaldı.`:''},
        cta:'Devam edelim',onCta,
        onBreak:()=>updateDuriBreak({sessionId:event,subject:lesson,tag:subCategory,startedAt:Date.now()}),
      };
    }

    const nextGoal=goalsToday.find(goal=>goal.remainingMin>0);
    let nextGoalPrompt=null;
    if(nextGoal){
      const label=[nextGoal.subject==='+'?'+ Alanı':nextGoal.subject,nextGoal.tag].filter(Boolean).join(' · ');
      nextGoalPrompt={kind:'nextGoal',event:nextGoal.id||label,mood:'focus',details:{lesson:label,time:formatMinutes(nextGoal.remainingMin)},
        cta:'Dersteki kitapları aç',onCta:()=>openDuriShelf(nextGoal)};
    }
    const memoryPrompt=pickMemoryPrompt(nextGoalPrompt);
    if(memoryPrompt)return memoryPrompt;
    if(nextGoalPrompt)return nextGoalPrompt;
    if(totalWorkedMs>0){
      return {kind:'workLogged',event:recentSession?.id,mood:'cheer',details:{time:formatDuration(totalWorkedMs)}};
    }
    return {kind:'pickBook',mood:'curious'};
  }

  const coachingPrompt=getDuriPrompt();
  const duriKind=coachingPrompt.kind;
  const duriCue=JSON.stringify([todayStart,duriKind,coachingPrompt.event]);
  const duriVisible=!reader&&!setupOpen&&!form&&!categoriesOpen&&!tour;
  useLayoutEffect(()=>{
    if(!duriVisible||lastDuriCue.current===duriCue)return;
    lastDuriCue.current=duriCue;
    setDuriDialogue({cue:duriCue,index:nextDuriVariant(duriKind),egg:rollEasterEgg(0.01)});
  },[duriCue,duriKind,duriVisible]);
  const longBreakAt=coachingPrompt.longBreakAt;
  useEffect(()=>{
    if(!duriVisible||!longBreakAt||duriKind==='longBreak')return;
    const id=setTimeout(()=>refresh(dashboard()),Math.max(0,longBreakAt-Date.now()));
    return ()=>clearTimeout(id);
  },[duriKind,duriVisible,longBreakAt]);
  const duriMessage=duriDialogue?.cue===duriCue&&duriDialogue.egg?duriDialogue.egg:duriLine(duriKind,duriDialogue?.cue===duriCue?duriDialogue.index:0,coachingPrompt.details);

  const storedLibrarySort=data.settings?.librarySort?.[libraryKind];
  const [librarySort,librarySortLabel]=LIBRARY_SORTS.find(([id])=>id===storedLibrarySort)||LIBRARY_SORTS[0];
  const manualShelf=librarySort==='manual';
  const manualBooks=useMemo(()=>manualShelf?inManualOrder(libraryBooks,data.settings?.libraryOrder?.[libraryKind]):null,
    [manualShelf,libraryBooks,data.settings?.libraryOrder,libraryKind]);
  const orderedShelf=useMemo(()=>{
    if(manualBooks)return manualBooks.filter(book=>(filter==='Tümü'||book.subject===filter)&&(!shelfTag||book.tag===shelfTag));
    const books=shelfTag?booksInFilter.filter(book=>book.tag===shelfTag):booksInFilter;
    if(librarySort==='recent')return books;
    return [...books].sort((a,b)=>{
      if(librarySort==='newest')return b.addedOrder-a.addedOrder;
      const order=libraryNameOrder.compare(a.name,b.name);
      return (librarySort==='za'?-order:order)||b.addedOrder-a.addedOrder;
    });
  },[booksInFilter,shelfTag,librarySort,manualBooks,filter]);
  const shown=useMemo(()=>{
    const fold=value=>String(value||'').toLocaleLowerCase('tr').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/ı/g,'i');
    const words=fold(query.trim()).split(/\s+/);
    return query.trim()?orderedShelf.filter(b=>{const label=fold([b.name,b.subject,b.tag].join(' '));return words.every(w=>label.includes(w));}):orderedShelf;
  },[orderedShelf,query]);
  const SHELF_PAGE_SIZE=libraryKind==='notebook'?2:8;
  const shelfPageCount=Math.max(1,Math.ceil(shown.length/SHELF_PAGE_SIZE));
  const shelfPageNow=Math.min(shelfPage,shelfPageCount-1);
  const pagedBooks=shown.slice(shelfPageNow*SHELF_PAGE_SIZE,(shelfPageNow+1)*SHELF_PAGE_SIZE);
  useEffect(()=>{setShelfPage(0);},[libraryKind,filter,shelfTag,librarySort,query]);

  function dropShelfBook(sourceId,targetId){
    if(!manualBooks)return;
    const ids=moveShelfBook(manualBooks,shown,sourceId,targetId);
    if(!ids)return;
    saveSettings({libraryOrder:{...data.settings?.libraryOrder,[libraryKind]:ids}});
    haptic.pick();
    refresh(dashboard());
  }

  function moveShelfBookBy(bookId,delta){
    const targetIndex=shown.findIndex(book=>book.id===bookId)+delta;
    const target=shown[targetIndex];
    if(!target)return;
    dropShelfBook(bookId,target.id);
    setShelfPage(Math.floor(targetIndex/SHELF_PAGE_SIZE));
  }
  const visibleGoals=showAllGoals?breakdown:breakdown.slice(0,6);

  const autoCoverTarget=useMemo(()=>{
    if(reader)return null;
    return data.books.find(b=>(b.cover_style==='pdf'||!b.cover_style)&&(!b.cover_uri||!String(b.cover_uri).includes('cover-hd-'))&&!failedCovers[b.id])||null;
  },[data.books,failedCovers,reader]);

  const activeCoverJob=useMemo(()=>{
    if(reader)return null;
    if(manualCoverJob)return manualCoverJob;
    if(autoCoverTarget)return {key:`auto-${autoCoverTarget.id}-${autoCoverTarget.cover_page||1}`,bookId:autoCoverTarget.id,page:autoCoverTarget.cover_page||1,manual:false};
    return null;
  },[manualCoverJob,autoCoverTarget,reader]);

  function handleCoverCaptured(bookId,coverUri,page){
    saveBookCover(bookId,coverUri,page,'pdf');
    const next=dashboard();
    refresh(next);
    if(optBook&&optBook.id===bookId){
      const updated=next.books.find(x=>x.id===bookId);
      if(updated){setOptBook(updated);setOptCoverPage(updated.cover_page||page);}
    }
    if(manualCoverJob&&manualCoverJob.bookId===bookId){
      haptic.success();
      setManualCoverJob(null);
    }
  }

  function handleCoverFailed(bookId){
    if(manualCoverJob&&manualCoverJob.bookId===bookId){
      setManualCoverJob(null);
      Alert.alert('Kapak oluşturulamadı','Bu PDF sayfası kapak olarak işlenemedi.');
      return;
    }
    setFailedCovers(prev=>({...prev,[bookId]:true}));
  }

  function openOptionsModal(b){
    haptic.tap();
    setOptBook(b);
    setOptTitle(b.name);
    setOptCoverPage(Math.max(1,b.cover_page||1));
  }

  function openShareModal(b){
    haptic.tap();
    setShareBook(b);
    setShareMarked(true);
    setShareLink('');
    setShareBusy(false);
  }

  function closeHomeShare(){
    homeShareRequest.current?.abort();
    homeShareRequest.current=null;
    setShareBusy(false);
    setShareProgress(null);
    setShareBook(null);
  }

  async function executeHomeShare(qr){
    if(!shareBook||homeShareRequest.current)return;
    const request=new AbortController();
    homeShareRequest.current=request;
    const {signal}=request;
    let annotatedCopy;
    const checkCancelled=()=>{if(signal.aborted)throw Error('İptal edildi.');};
    setShareBusy(true);
    if(qr){setShareLink('');setShareProgress({});}
    try{
      let file=fileFor(shareBook.id);
      const state=bookAnnotationsState(shareBook.id);
      let rawInk={};
      try{rawInk=JSON.parse(state.ink||'{}');}catch{}
      let rots={};
      try{rots=JSON.parse(state.rotations||'{}');}catch{}
      const anns=normalizeAnnotations(rawInk);
      const hasAnns=countAnnotations(anns)>0||Object.values(rots||{}).some(Boolean);
      if(shareMarked&&hasAnns){
        const doc=await PDFDocument.load(await file.bytes());
        checkCancelled();
        await exportAnnotatedPdf(doc,anns,rots,{StandardFonts,degrees,rgb,onProgress:checkCancelled});
        const bytes=await doc.save();
        checkCancelled();
        annotatedCopy=new File(Paths.cache,shareBook.id+'-'+Date.now()+'-cizimli.pdf');
        annotatedCopy.writeSync(bytes);
        file=annotatedCopy;
      }
      assertShareable(file);
      if(qr){
        const link=await localShareLink(file,shareBook.name,({bytesSent,totalBytes})=>{
          if(!signal.aborted)setShareProgress({received:bytesSent,total:totalBytes});
        },signal);
        checkCancelled();
        haptic.success();
        setShareLink(link);
      }else{
        await Sharing.shareAsync(file.uri,{mimeType:'application/pdf',UTI:'com.adobe.pdf'});
      }
    }catch(e){
      if(!signal.aborted)Alert.alert('Paylaşım tamamlanamadı',e.message);
    }finally{
      try{if(annotatedCopy?.exists)annotatedCopy.delete();}catch{}
      if(homeShareRequest.current===request){
        homeShareRequest.current=null;
        setShareBusy(false);
        setShareProgress(null);
      }
    }
  }

  const shelf=<View style={ts.section} onLayout={e=>{libraryPosition.current.shelfY=e.nativeEvent.layout.y;}}>
    <EntryMotion motionKey={libraryKind}>
    <View style={ts.between}>
      <View style={ts.row}>
        <Text accessibilityRole="header" style={ts.title}>{libraryKind==='book'?'Kitaplığım':'Defterlerim'}</Text>
        <View style={layout.countBadge}><Text style={layout.countText}>{libraryBooks.length}</Text></View>
      </View>
      <View style={ts.row}>
        <View ref={tourTargets.categories} collapsable={false}><Button title="Kategorileri yönet" icon={FolderOpen} onPress={openCategories}/></View>
        {libraryKind==='notebook'
          ?<Button title="Defter oluştur" icon={NotebookPen} primary onPress={openNotebook}/>
          :<>
            <Button title="Defter oluştur" icon={NotebookPen} onPress={openNotebook}/>
            <View ref={tourTargets.pdf} collapsable={false}><Button title="PDF ekle" icon={FilePlus2} primary onPress={pick}/></View>
          </>}
      </View>
    </View>

    </EntryMotion>

    <View ref={tourTargets.notebooks} collapsable={false} style={[layout.libSwitch,{marginTop:12}]} accessibilityRole="tablist">
      {[['book','Kitaplarım',BookOpen],['notebook','Defterlerim',NotebookPen]].map(([id,label,Icon])=>{
        const on=libraryKind===id;
        return <Pressable key={id} accessibilityRole="tab" accessibilityState={{selected:on}} accessibilityLabel={label}
          style={[layout.libSeg,on&&layout.libSegOn]}
          onPress={()=>{if(on)return;haptic.pick();setLibraryKind(id);setFilter('Tümü');setTagFilter('');}}>
          <Icon size={18} strokeWidth={2.4} color={on?'#FFFFFF':layout.libSegText?.color}/>
          <Text style={[layout.libSegText,on&&layout.libSegTextOn]}>{label}</Text>
        </Pressable>;
      })}
    </View>

    <View style={layout.filters}>
      <View style={{flexDirection:'row',alignItems:'center'}}>
      <ScrollView style={{flex:1}} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={layout.filterRow}>
        {orderedSubjects.map(v=>{
          const count=bookCountsBySub[v];
          const done=v!=='Tümü'&&subjectGoalDoneMap[v]===true;
          return <SubjectPill key={v} subject={v} title={v==='+'?'+ Alanı':v} selected={filter===v}
            badge={count>0?String(count):undefined} done={done}
            onPress={()=>{setFilter(v);setTagFilter('');}}/>;
        })}
      </ScrollView>
      <Pressable accessibilityRole="button" accessibilityLabel="Rafta ara" accessibilityState={{expanded:searchOpen}} style={({pressed})=>[{minWidth:44,minHeight:44,borderRadius:14,alignItems:'center',justifyContent:'center',backgroundColor:searchOpen?tc.lavender:'transparent'},pressed&&ts.pressed]} onPress={()=>{haptic.pick();setSearchOpen(v=>!v);if(searchOpen){setQuery('');Keyboard.dismiss();}}}><Search size={19} color={tc.plum}/></Pressable>
      {!!libraryBooks.length&&<View style={{borderLeftWidth:1,borderColor:tc.edge,marginLeft:8,paddingLeft:6}}>
        <Pressable accessibilityRole="button" accessibilityLabel={`Sırala, ${librarySortLabel}`}
          ref={sortButton} accessibilityState={{expanded:!!sortAnchor}}
          onPress={()=>sortButton.current?.measureInWindow((x,y,w,h)=>{
            setSortAnchor({right:x+w,top:y,bottom:y+h});
          })}
          style={({pressed})=>[{minWidth:44,minHeight:44,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:6,paddingHorizontal:6},pressed&&ts.pressed]}>
          <ArrowDownUp size={18} color={tc.plum}/>
          {width>=760&&<Text style={ts.field}>Sırala</Text>}
        </Pressable>
      </View>}
      </View>
      {filter!=='Tümü'&&filter!=='+'&&shelfTags.length>0&&
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={layout.subfilters} contentContainerStyle={layout.filterRow}>
          <CategoryChip tag="" title="Tüm konular" selected={shelfTag===''} badge={bookCountsBySub[filter]?String(bookCountsBySub[filter]):undefined} onPress={()=>setTagFilter('')}/>
          {shelfTags.map(v=>{
            const tagBooks=tagBookCounts.get(v);
            const tagGoal=data.goals.find(g=>g.subject===filter&&g.tag===v);
            const tagGoalMin=tagGoal?targetForDay(tagGoal,data.todayDow):0;
            const badgeStr=tagGoalMin>0?formatMinutes(tagGoalMin):(tagBooks>0?String(tagBooks):undefined);
            return <CategoryChip key={v} tag={v} selected={shelfTag===v} badge={badgeStr} added={tagGoalMin>0} onPress={()=>setTagFilter(v)}/>;
          })}
        </ScrollView>
      }
    </View>

      <CollapsibleReveal open={searchOpen} onOpened={()=>searchInputRef.current?.focus()}>
        <TextInput ref={searchInputRef} accessibilityLabel="Rafta ara" placeholder="Bu rafta ad, ders veya konu etiketi ara" placeholderTextColor={tc.muted} value={query} onChangeText={setQuery} style={ts.input} returnKeyType="search"/>
      </CollapsibleReveal>
      <CollapsibleReveal open={manualShelf&&shown.length>1}>
        <Text style={[ts.meta,{textAlign:'right'}]}>Kartı basılı tutup sürükle. Sayfalar arasında taşımak için okları kullan.</Text>
      </CollapsibleReveal>


    <EntryMotion motionKey={JSON.stringify([libraryKind,filter,shelfTag,librarySort,shelfPageNow])}>
    {!shown.length&&!!query.trim()&&<EntryMotion from="top" style={ts.card}><Text style={ts.field}>Bu rafta eşleşme bulunamadı.</Text><Button title="Aramayı temizle" quiet onPress={()=>setQuery('')}/></EntryMotion>}
    {!shown.length&&!query.trim()&&<View style={[ts.card,layout.empty]}>
      <SurfaceWash from={tc.lavender} to={tc.paper}/>
      <View style={{flexDirection:'row',alignItems:'flex-end',marginBottom:2}}>{[1,0,2].map((seed,i)=><View key={seed} style={{marginLeft:i?-9:0,transform:[{rotate:(i-1)*12+'deg'},{translateY:i===1?-5:0}]}}><Cover seed={seed}/></View>)}</View>
      {libraryKind==='notebook'?<>
        <Text style={ts.field}>{libraryBooks.length?'Bu rafta henüz defter yok':'Defterlerin henüz boş'}</Text>
        <Text style={[ts.meta,layout.center]}>{libraryBooks.length?'Başka bir ders seçebilir veya bu rafa yeni bir defter ekleyebilirsin.':'Çizgili, kareli veya noktalı bir defter oluşturup çalışmaya başla.'}</Text>
        <Button title={libraryBooks.length?'Buraya defter ekle':'İlk defterini oluştur'} icon={NotebookPen} primary onPress={openNotebook}/>
      </>:<>
        <Text style={ts.field}>{data.books.length?'Bu rafta henüz kitap yok':'Kitaplığın henüz boş'}</Text>
        <Text style={[ts.meta,layout.center]}>{data.books.length?'Başka bir ders seçebilir veya bu rafa PDF ekleyebilirsin.':'İlk çalışma kitabını ekleyip sayaçla takip etmeye başla.'}</Text>
        <Button title={data.books.length?'Buraya PDF ekle':'İlk PDF’ini seç'} icon={FilePlus2} primary onPress={pick}/>
      </>}
    </View>}

    {shown.length>0&&<View style={layout.coverGrid} onLayout={e=>setGridWidth(e.nativeEvent.layout.width)}>
      {pagedBooks.map(b=>{
        const workedBookSub=data.detailedTotals.find(t=>t.subject===b.subject&&(t.tag||'')===(b.tag||''))?.ms||0;
        const meta=subjectMeta(b.subject,dark);
        const TagIcon=meta.Icon;
        const bookPosition=manualShelf?shown.findIndex(book=>book.id===b.id):-1;
        const canDrag=manualShelf&&shown.length>1;
        const openCard=()=>openBook(b);
        const cardActions=manualShelf&&shown.length>1?<View style={layout.coverActions}>
          {[[-1,'Öne al',ChevronUp,bookPosition<=0],[1,'Arkaya al',ChevronDown,bookPosition>=shown.length-1]].map(([delta,label,Icon,disabled])=>
            <Pressable key={delta} accessibilityRole="button" accessibilityLabel={`${b.name}, ${label}`} disabled={disabled}
              onPress={()=>moveShelfBookBy(b.id,delta)}
              style={({pressed})=>[layout.cardActBtn,{minHeight:44,backgroundColor:tc.lavender,borderColor:tc.edge,borderBottomColor:tc.btnLip},
                disabled&&{opacity:0.4},pressed&&ts.pressed]}>
              <Icon size={13} color={tc.plum}/>
              <Text numberOfLines={1} adjustsFontSizeToFit style={[layout.cardActText,{color:tc.plum}]}>{label}</Text>
            </Pressable>)}
        </View>:null;
        return <ShelfDragCard key={b.id} id={b.id} enabled={canDrag} layouts={shelfLayouts}
          onDragging={setDraggingShelf} onDrop={dropShelfBook} onTap={openCard}
          style={[layout.coverCard,{width:cardWidth}]} actions={cardActions||<View style={layout.coverActions}>
            <Pressable accessibilityRole="button" accessibilityLabel={`${b.name} paylaş`} onPress={()=>openShareModal(b)}
              style={({pressed})=>[layout.cardActBtn,{backgroundColor:tc.lavender,borderColor:tc.edge,borderBottomColor:tc.btnLip},pressed&&ts.pressed]}>
              <Share2 size={12} color={tc.plum} strokeWidth={2.3}/>
              <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.78} style={[layout.cardActText,{color:tc.plum}]}>Paylaş</Text>
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel={`${b.name} seçenekler`} onPress={()=>openOptionsModal(b)}
              style={({pressed})=>[layout.cardActBtn,{backgroundColor:tc.paperAlt,borderColor:tc.edge,borderBottomColor:tc.btnLip},pressed&&ts.pressed]}>
              {cardWidth>=180&&<MoreHorizontal size={12.5} color={tc.ink} strokeWidth={2.3}/>}
              <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.78} style={[layout.cardActText,{color:tc.ink}]}>Seçenekler</Text>
            </Pressable>
          </View>}>
          <Pressable accessibilityRole="button" accessibilityLabel={`${b.name} aç`} style={({pressed})=>[layout.coverTapArea,pressed&&ts.pressed]} onPress={openCard}>
            <BookCoverVisual book={b} fillWidth capturing={activeCoverJob?.bookId===b.id}/>
            <View style={layout.coverMetaBlock}>
              <Text numberOfLines={2} style={[ts.bookTitle,{lineHeight:19,minHeight:38}]}>{b.name.replace(/\.pdf$/i,'')}</Text>
              <View style={[ts.row,{gap:5,flexWrap:'wrap'}]}>
                <View style={[layout.tagChip,{maxWidth:'100%',flexDirection:'row',alignItems:'center',gap:4,backgroundColor:meta.tint,borderColor:meta.edge}]}>
                  <TagIcon size={10} color={meta.accent} strokeWidth={2.5}/>
                  <Text numberOfLines={1} style={[layout.tagChipText,{flexShrink:1,color:meta.accent}]}>{b.subject==='+'?'+ Alanı':[b.subject,b.tag].filter(Boolean).join(' › ')}</Text>
                </View>
                {workedBookSub>0&&<Text style={[ts.meta,{fontSize:11,fontWeight:'700',color:tc.emerald}]}>{formatDuration(workedBookSub)}</Text>}
                {b.subject==='+'&&!b.counts&&<Text style={[ts.meta,{fontSize:11}]}>Süre dışı</Text>}
              </View>
            </View>
          </Pressable>
        </ShelfDragCard>;
      })}
    </View>}

    {shelfPageCount>1&&<View style={layout.pager} accessibilityRole="toolbar">
      <Pressable accessibilityRole="button" accessibilityLabel="Önceki sayfa" disabled={shelfPageNow===0}
        onPress={()=>{haptic.pick();setShelfPage(shelfPageNow-1);}}
        style={({pressed})=>[layout.pagerBtn,shelfPageNow===0&&{opacity:0.35},pressed&&ts.pressed]}>
        <ChevronLeft size={18} color={tc.plum}/>
      </Pressable>
      {Array.from({length:shelfPageCount},(_,i)=><Pressable key={i} accessibilityRole="button" accessibilityLabel={`Sayfa ${i+1}`} accessibilityState={{selected:i===shelfPageNow}}
        onPress={()=>{if(i===shelfPageNow)return;haptic.pick();setShelfPage(i);}}
        style={({pressed})=>[layout.pagerBtn,i===shelfPageNow&&layout.pagerBtnOn,pressed&&ts.pressed]}>
        <Text style={[layout.pagerText,i===shelfPageNow&&{color:'#FFFFFF'}]}>{i+1}</Text>
      </Pressable>)}
      <Pressable accessibilityRole="button" accessibilityLabel="Sonraki sayfa" disabled={shelfPageNow>=shelfPageCount-1}
        onPress={()=>{haptic.pick();setShelfPage(shelfPageNow+1);}}
        style={({pressed})=>[layout.pagerBtn,shelfPageNow>=shelfPageCount-1&&{opacity:0.35},pressed&&ts.pressed]}>
        <ChevronRight size={18} color={tc.plum}/>
      </Pressable>
    </View>}

    </EntryMotion>
    <View style={ts.card}>
      <View style={ts.between}>
        <View style={ts.row}>
          <Flame size={16} color={tc.streak} fill={tc.streak}/>
          <Text style={ts.field}>Haftalık çalışma ritmi</Text>
        </View>
        <View style={layout.countBadge}><Text style={layout.countText}>{weeklyGoalMin>0?`${formatMinutes(weeklyGoalMin)}/hf`:'Hedef seç'}</Text></View>
      </View>
      <View style={layout.weekStrip}>
        {dayPlanTotals.map(d=><View key={d.idx} style={[layout.weekDayBox,d.isToday&&layout.weekDayToday]}>
          <Text style={[layout.weekDayName,d.isToday&&{color:tc.plum}]}>{d.short}</Text>
          <Text numberOfLines={1} adjustsFontSizeToFit style={[layout.weekDayVal,d.isToday&&{color:tc.ink}]}>{d.totalMin>0?formatMinutes(d.totalMin):'—'}</Text>
        </View>)}
      </View>
      <View style={ts.between}>
        <Text style={ts.meta}>{data.streak} günlük seri</Text>
      </View>
    </View>
  </View>;

  const questionInk=tc.plumBright==="#58CC02"?"#173508":"#FFFFFF";
  const progress=<View style={ts.section}>
    <Pressable accessibilityRole="button" accessibilityLabel={plus.active?`Takıldığım Sorular, ${questionList.length}`:"Takıldığım Sorular, Plus ile aç"}
      onPress={()=>{haptic.tap();if(plus.active)setForm('stuck');else openPlusForm('plus',null);}}
      style={({pressed})=>[{flexDirection:'row',alignItems:'center',gap:10,alignSelf:'flex-start',minHeight:50,paddingLeft:8,paddingRight:14,paddingVertical:7,
        borderRadius:20,borderWidth:1.5,borderBottomWidth:5,borderColor:tc.plumBright,borderBottomColor:tc.plumEdge,backgroundColor:tc.plumBright},pressed&&ts.pressed]}>
      <View style={{width:34,height:34,borderRadius:12,backgroundColor:'rgba(255,255,255,0.22)',alignItems:'center',justifyContent:'center'}}>
        <HelpCircle size={18} color={questionInk} strokeWidth={2.3}/>
      </View>
      <Text style={{color:questionInk,fontSize:15,fontWeight:'800',letterSpacing:0.1}}>Takıldığım Sorular</Text>
      <View style={{minWidth:26,height:24,paddingHorizontal:8,borderRadius:12,backgroundColor:tc.apricot,alignItems:'center',justifyContent:'center'}}>
        {plus.active?<Text style={{color:"#291D35",fontSize:12,fontWeight:'900',fontVariant:['tabular-nums']}}>{questionList.length}</Text>:<Lock size={14} color="#291D35"/>}
      </View>
    </Pressable>
    <View style={{flexDirection:'row',flexWrap:'wrap',gap:8}}>
      {memory.reviews.length>0&&<QuickPill icon={Repeat} label="Tekrarlar" count={dueReviews.length||memory.reviews.length} alert={dueReviews.length>0} onPress={()=>{haptic.tap();setForm('reviews');}}/>}
      <View ref={tourTargets.exams} collapsable={false}><QuickPill icon={Trophy} label="Deneme sonuçları" onPress={()=>{haptic.tap();setForm('exams');}}/></View>
      <View ref={tourTargets.recap} collapsable={false}><QuickPill icon={Sparkles} label="Özetim" onPress={()=>{haptic.tap();setForm('recap');}}/></View>
      <View ref={tourTargets.room} collapsable={false}><QuickPill icon={Star} label="Duri'nin odası" count={duriPts} onPress={()=>{haptic.tap();setForm('room');}}/></View>
    </View>
    <View style={ts.hero}>
      <HeroArt/>
      <View ref={tourTargets.performance} collapsable={false} style={layout.heroSplit}>
        <View style={{flex:1,gap:5,minWidth:120,maxWidth:'100%'}}>
          <View style={ts.between}>
            <View style={ts.row}><View style={layout.heroIcon}><Clock3 size={16} color={tc.apricot}/></View><Text style={ts.heroTitle}>Bugünkü performans</Text></View>
            <View style={layout.streakPill}><Flame size={13} color="#291D35" fill="#F59E0B"/><Text style={layout.streakText}>{data.streak} gün seri</Text></View>
          </View>
          <Text style={ts.metric}>{formatDuration(totalWorkedMs)}</Text>
          <Text style={layout.heroSub}>
            {totalTodayGoalMin>0?`Bugünkü hedef ${formatMinutes(totalTodayGoalMin)} · Kalan ${formatRemaining(remainingTotalMs)}`:'Bugün için henüz hedef yok'}
          </Text>
          {exam&&<ExamCountLine name={exam.name} at={exam.at} style={layout.heroSub}/>}
          <Text style={layout.heroSub}>Bu hafta: {formatDuration(weeklyWorkedMs)}{weeklyGoalMin>0?` / ${formatMinutes(weeklyGoalMin)} (%${weeklyPct})`:''} · Bugün {todaySessionCount} oturum</Text>
        </View>
        <ProgressRing size={88} stroke={9} progress={totalTodayGoalMin>0?overallPct:0} label={totalTodayGoalMin>0?`%${overallPct}`:'Hazır'} sub={totalTodayGoalMin>0?'bugün':'hedef kur'}/>
      </View>

      {lastStudied&&<Pressable accessibilityRole="button" onPress={()=>openBook(lastStudied)} style={({pressed})=>[layout.resumeCard,pressed&&ts.pressed]}>
        <View style={layout.resumeIcon}><Play size={14} color="#291D35" fill="#291D35"/></View>
        <View style={{flex:1,minWidth:0}}>
          <Text style={layout.resumeKicker}>Son çalıştığın kitaba devam et</Text>
          <Text numberOfLines={1} style={layout.resumeTitle}>{lastStudied.name} · Sayfa {lastStudied.page}</Text>
        </View>
        <ArrowRight size={18} color="#291D35" strokeWidth={2.6}/>
      </Pressable>}

    </View>

    <MascotBubble message={duriMessage} mood={coachingPrompt.mood} animate={duriVisible&&!optBook&&!shareBook}
      action={coachingPrompt.cta?<View style={{flexDirection:'row',flexWrap:'wrap',gap:6,marginTop:4}}>
        <Button title={coachingPrompt.cta} style={{minHeight:34,paddingVertical:5,paddingHorizontal:10}} onPress={coachingPrompt.onCta}/>
        {coachingPrompt.onBreak&&<Button title="Biraz mola" quiet style={{minHeight:34,paddingVertical:5,paddingHorizontal:10}} onPress={coachingPrompt.onBreak}/>}
      </View>:null}/>

    {/* COMPACT TABBED COACHING & ANALYTICS PANEL — zero endless vertical scrolling */}
    <View style={ts.card}>
      <View style={layout.tabBar}>
        {[
          {id:'goals',label:'Hedefler',count:breakdown.length,Icon:TrendingUp},
          {id:'reminders',label:'Hatırlatmalar',count:data.reminders.length?data.reminders.length:'✓',done:!data.reminders.length,Icon:Bell},
          {id:'sessions',label:'Oturumlar',count:data.recentSessions.length,Icon:Layers}
        ].map(tab=>{
          const active=rightTab===tab.id;
          const Icon=tab.Icon;
          return <Pressable key={tab.id} accessibilityRole="tab" accessibilityState={{selected:active}}
            onPress={()=>{haptic.pick();setRightTab(tab.id);}}
            style={({pressed})=>[layout.tabPill,active&&layout.tabPillActive,pressed&&ts.pressed]}>
            <Icon size={14} color={active?tc.plum:tc.muted} strokeWidth={2.2}/>
            <Text numberOfLines={1} style={[layout.tabLabel,active&&layout.tabLabelActive]}>{tab.label}</Text>
            <View style={[layout.tabCount,tab.done&&{backgroundColor:tc.emeraldSoft}]}>
              <Text style={[layout.tabCountText,tab.done&&{color:tc.emeraldInk}]}>{tab.count}</Text>
            </View>
          </Pressable>;
        })}
      </View>

      <EntryMotion motionKey={rightTab}>
      {/* TAB 1: GOALS */}
      {rightTab==='goals'&&(!breakdown.length?<View style={{gap:8,paddingVertical:6}}>
        <Text style={ts.meta}>Henüz çalışma kaydı yok. Bir PDF açıp çalışmaya başla.</Text>
      </View>:
      <View style={{gap:10}}>
        <EntryMotion onChangeOnly motionKey={showAllGoals} from="fade" style={wide?layout.goalGrid:layout.goalList}>
          {visibleGoals.map(item=>{
            const goalMs=item.todayGoalMin*60000;
            const pct=goalMs>0?Math.min(100,Math.floor(item.ms*100/goalMs)):0;
            const done=goalMs>0&&item.ms>=goalMs;
            const remMs=Math.max(0,goalMs-item.ms);
            const meta=subjectMeta(item.subject,dark);
            const Icon=meta.Icon;
            return <Pressable key={item.key} accessibilityRole="button" accessibilityLabel={`${item.subject==='+'?'+ Alanı':item.subject}${item.tag?' '+item.tag:''} kitaplığını aç`} onPress={()=>openDuriShelf({subject:item.subject,tag:item.tag})} style={({pressed})=>[layout.detailRow,wide&&layout.goalCardWrap,pressed&&ts.pressed]}>
              <View style={ts.between}>
                <View style={[ts.row,{flex:1,minWidth:0,gap:6}]}>
                  <View style={[layout.tileIcon,{backgroundColor:meta.tint}]}><Icon size={15} color={meta.accent}/></View>
                  <Text numberOfLines={1} style={[ts.field,{flexShrink:1}]}>{item.subject==='+'?'+ Alanı':item.subject}</Text>
                  {!!item.tag&&<View style={[layout.tagChip,{backgroundColor:meta.tint,borderColor:meta.edge}]}><Text style={[layout.tagChipText,{color:meta.accent}]}>{item.tag}</Text></View>}
                </View>
                <Pressable accessibilityRole="button" accessibilityLabel="Hedefi düzenle" hitSlop={8} onPress={()=>openGoalForm(item.subject,item.tag)} style={{padding:4}}>
                  <Edit3 size={14} color={tc.muted}/>
                </Pressable>
                {goalMs>0?<View style={[layout.statusChip,done&&layout.statusChipDone]}>
                  <Text style={[layout.statusText,done&&layout.statusTextDone]}>{done?'Tamam ✓':`%${pct}`}</Text>
                </View>:item.weekGoalMin>0?<View style={[layout.statusChip,layout.statusChipDone]}><Text style={[layout.statusText,layout.statusTextDone]}>0 dk ✓</Text></View>:null}
              </View>
              {goalMs>0&&<View style={layout.detailTrack}><View style={[layout.detailFill,{width:pct+'%',backgroundColor:done?tc.emerald:meta.bar}]}/></View>}
              <View style={ts.between}>
                <Text style={ts.meta}>Bugün: {formatDuration(item.ms)}</Text>
                <Text style={ts.meta}>{goalMs>0?(done?formatMinutes(item.todayGoalMin):`Kalan ${formatRemaining(remMs)}`):item.weekGoalMin>0?`Hafta: ${formatMinutes(item.weekGoalMin)}`:''}</Text>
              </View>
            </Pressable>;
          })}
        </EntryMotion>
        {breakdown.length>6&&<Button title={showAllGoals?'Daha az göster':`Tümünü gör (+${breakdown.length-6} hedef)`} quiet onPress={()=>setShowAllGoals(v=>!v)}/>}
      </View>)}

      {/* TAB 2: REMINDERS */}
      {rightTab==='reminders'&&(!data.reminders.length?<View style={{gap:6,paddingVertical:6}}>
        <View style={ts.row}><CheckCircle2 size={18} color={tc.emerald}/><Text style={ts.field}>Bugünkü hatırlatmalar tamamlandı!</Text></View>
        <Text style={ts.meta}>Günlük hedefi dolan veya 0 dk olarak işaretlenen derslerin hatırlatmaları otomatik durduruldu.</Text>
      </View>:
      <View style={{gap:8}}>
        {data.reminders.slice(0,5).map(rem=><Pressable key={`${rem.subject}::${rem.tag}`} onPress={()=>{haptic.pick();setFilter(rem.subject);setTagFilter(rem.tag);}}
          style={({pressed})=>[layout.remItem,pressed&&ts.pressed]}>
          <View style={{flex:1}}>
            <Text style={ts.field}>{rem.subject==='+'?'+ Alanı':rem.subject}{rem.tag?` › ${rem.tag}`:''} hedefine {formatMinutes(rem.remainingMin)} kaldı</Text>
            <Text style={ts.meta}>Saat {rem.time} · Hedef: {formatMinutes(rem.targetMin)}</Text>
          </View>
          <ArrowRight size={16} color={tc.plum}/>
        </Pressable>)}
        {data.reminders.length>5&&<Text style={ts.meta}>+{data.reminders.length-5} ek hatırlatma hedef sırasına göre bekliyor.</Text>}
      </View>)}

      {/* TAB 3: RECENT SESSIONS */}
      {rightTab==='sessions'&&(!data.recentSessions.length?<Text style={ts.meta}>Henüz kaydedilmiş çalışma oturumu yok. Bir PDF açıp çalışmaya başla.</Text>:
      <View style={{gap:6}}>
        {data.recentSessions.slice(0,5).map(sess=>{
          const meta=subjectMeta(sess.subject,dark);
          const Icon=meta.Icon;
          return <View key={sess.id} style={layout.sessionRow}>
            <View style={[layout.sessionIcon,{backgroundColor:meta.tint}]}><Icon size={14} color={meta.accent}/></View>
            <View style={{flex:1,minWidth:0}}>
              <Text numberOfLines={1} style={layout.sessionTitle}>{sess.subject}{sess.tag?` › ${sess.tag}`:''}</Text>
              <Text style={ts.meta}>{formatClockRange(sess.start,sess.end)}</Text>
            </View>
            <View style={[layout.sessionBadge,{backgroundColor:meta.tint}]}><Text style={[layout.sessionDur,{color:meta.accent}]}>{formatDuration(sess.end-sess.start)}</Text></View>
          </View>;
        })}
      </View>)}
      </EntryMotion>
    </View>
  </View>;

  if(reader){
    const matchesReader=scope=>scope?.subject===reader.subject&&(!scope.tag||scope.tag===reader.tag);
    const pickedBreak=matchesReader(activeDuriBreak);
    const longBreak=matchesReader(latestToday)&&latestToday.id!==greetedDuriSession.current
      &&Date.now()-latestToday.end>=DURI_LONG_BREAK_MS;
    return <ThemeProvider mode="light" colors={readerColors}>
      {bookReceiver}
      <SafeAreaView style={themes.light.canvas?{flex:1,backgroundColor:themes.light.canvas}:ts.root} edges={[]}>
        <Reader key={reader.id} book={reader} settings={data.settings}
          plusActive={plus.active} questionFocus={questionFocus} onQuestionStep={goToQuestion} onQuestionSolved={solveFocusedQuestion}
          returningFromDuriBreak={pickedBreak||longBreak}
          onDuriReturn={()=>{
            if(pickedBreak)updateDuriBreak(null);
            greetedDuriSession.current=latestToday?.id;
          }} back={()=>{
          setReader(null);setQuestionFocus(null);
          const next=dashboard();
          refresh(next);
          if(remainingTotalMs>0&&goalProgress(next.goals,next.detailedTotals,next.todayDow).percent===100){
            haptic.success();
          }
        }}/>
      </SafeAreaView>
    </ThemeProvider>;
  }

  if(setupOpen&&!form){
    return <>{bookReceiver}<SetupWizard plus={plus} data={data} theme={theme} onSelectTheme={onChangeTheme} canCancel={data.onboarded} covered={setupCovered} plusActive={plus.active}
      onCancel={()=>setSetupOpen(false)} onDeleteCategory={confirmCategoryDeletion} onAddTag={name=>addCategory('tag',name)}
      onFinish={()=>{
        refresh(dashboard());
        setSetupOpen(false);
        if(!data.onboarded){
          if(plus.invite.received?.end>Date.now())setForm('invite-return');
          else openPlusForm('plus',null);
        }
      }}/></>;
  }

  const editingGoalExists=form==='goal'&&data.goals.some(g=>g.subject===subject.trim()&&(g.tag||'')===(subject.trim()==='+'?'':(tag||'').trim()));
  const formTitle=form==='book'?'Kitaplığa ekle':form==='move'?'Kitabı taşı / düzenle':form==='categorize'?'Okumadan önce kategorile':'Günlük hedef';

  const closeForm=()=>{Keyboard.dismiss();setForm(null);setEditingBook(null);setCustomTag(false);setGoalTagEditorOpen(false);setGoalDetailOpen(false);};
  const testResetEnabled=__DEV__||Constants.expoConfig?.extra?.derspdfTestReset===true;
  function confirmTestReset(){
    Alert.alert('Test profilini sıfırla',
      'Kurulum tercihleri, davet ilerlemesi ve davetle kazanılan Plus silinir. PDF’ler, notlar ve mağaza aboneliği korunur. Kurulumda seçtiğin derslerin hedefleri yeniden kaydedilir.',[
        {text:'Vazgeç',style:'cancel'},
        {text:'Sıfırla',style:'destructive',onPress:async()=>{
          try{
            if(!await plus.resetTestInvite()){
              Alert.alert('Sıfırlama tamamlanamadı','Biraz sonra tekrar dene.');
              return;
            }
            resetTestSetup();
            refresh(dashboard());
            closeForm();
            setSetupOpen(true);
          }catch{
            Alert.alert('Sıfırlama tamamlanamadı','Biraz sonra tekrar dene.');
          }
        }},
      ]);
  }
  const cfg=data.settings;
  const plusForm=form==='plus'||form==='plus-theme';
  // Plus vitrini tam ekran açılır; aktif aboneliğde tema düzenleyici normal panelde kalır.
  const plusScreenOpen=form==='plus'||((form==='plus-theme'||form==='stuck')&&!plus.active);
  const policyPanel=policy&&<FloatingPanel key={policy} title={policies[policy].title} onClose={()=>setPolicy(null)}>
    <Button quiet title={policy==='terms'?'Gizlilik ve KVKK':'Kullanım şartları'} onPress={()=>setPolicy(policy==='terms'?'privacy':'terms')}/>
    <PolicySections policy={policy}/>
    {!!legalConfig[policy+'Url']&&<Button quiet title="Web’de aç" onPress={()=>Linking.openURL(legalConfig[policy+'Url'])
      .catch(()=>Alert.alert('Bağlantı açılamadı','Metne bu ekrandan erişebilirsin.'))}/>}
  </FloatingPanel>;
  const plusDestination=plus.active?'plus-theme':'plus';
  const plusShortcut=<PlusHomeShortcut active={plus.active} onPress={()=>{
    haptic.tap();
    openPlusForm('plus',null);
  }}/>;
  const nextAppearance=plus.active?nextHomeTheme(theme,themeLibrary.activeId,themeLibrary.profiles):undefined;
  // Aktif görünüm: Plus teması seçiliyse onun rengi, değilse açık/koyu.
  const activeProfile=plus.active?themeLibrary.profiles.find(profile=>profile.id===themeLibrary.activeId):undefined;
  const currentAppearance=activeProfile
    ?{mode:theme,id:activeProfile.id,color:[activeProfile.colors?.accent,activeProfile.colors?.background].find(isThemeColor)}
    :{mode:theme};
  const openHomeThemes=()=>{haptic.tap();openPlusForm(plusDestination,null);};
  const homeThemeControls=<View style={layout.mastThemeGroup}>
    <ThemeToggle onToggle={onChangeTheme} next={nextAppearance} current={currentAppearance}/>
    {plus.active&&width>=1000?<Button title="Temalarım" icon={Palette} onPress={()=>openPlusForm('plus-theme',null)}/>:
      <Pressable accessibilityRole="button" accessibilityLabel={plus.active?"Temalarım":"Temalarım, Plus ile aç"} onPress={openHomeThemes}
        style={({pressed})=>[layout.setupBtn,pressed&&ts.pressed]}>
        <Palette size={18} color={tc.plum}/>
        {!plus.active&&<View style={{position:'absolute',right:-3,bottom:-3,padding:3,borderRadius:9,backgroundColor:tc.apricot}}>
          <Lock size={12} color="#291D35"/>
        </View>}
      </Pressable>}
  </View>;
  const settingsBody=<>
    <View style={ts.card}>
      <View style={ts.between}><Text style={ts.field}>Görünüm</Text><ThemeToggle onToggle={onChangeTheme} next={nextAppearance} current={currentAppearance}/></View>
      <Button title={plus.active?'Temalarım':'DersPDF Plus · Özel temalar'} icon={Palette}
        onPress={()=>openPlusForm(plusDestination)}/>
      {__DEV__&&<Button title="Açılış animasyonunu göster" quiet onPress={onPreviewSplash}/>}
      {testResetEnabled&&<Button title="Test profilini sıfırla" quiet disabled={!!plus.busy||!plus.inviteReady} onPress={confirmTestReset}/>}
    </View>
    <SettingsSection title="Sayaç ve kalem" icon={Clock3} summary="Hareketsizlik kontrolü ve kalem kısayolu">
      <View style={ts.between}>
        <Text style={[ts.bodyText,layout.flex]}>{DURI_NAME}’nin hareketsizlik kontrolü</Text>
        <Switch trackColor={{true:tc.plumBright}} value={cfg.idleCheckEnabled!==false} onValueChange={v=>{haptic.pick();saveSettings({idleCheckEnabled:v});refresh(dashboard());}}/>
      </View>
      <CollapsibleReveal open={cfg.idleCheckEnabled!==false} contentStyle={{gap:8}}>
      <Text style={ts.meta}>Hareketsizlik süresi</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={layout.filterRow}>
        {[3,5,10].map(m=><Button key={m} title={`${m} dk`} hapticType="pick" selected={(cfg.idleMinutes||5)===m} onPress={()=>{saveSettings({idleMinutes:m});refresh(dashboard());}}/>)}
      </ScrollView>
      <Text style={ts.meta}>Yanıt süresi</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={layout.filterRow}>
        {[10,15,20].map(sec=><Button key={sec} title={`${sec} sn`} hapticType="pick" selected={(cfg.responseSeconds||10)===sec} onPress={()=>{saveSettings({responseSeconds:sec});refresh(dashboard());}}/>)}
      </ScrollView>
      </CollapsibleReveal>
      <View style={ts.between}>
        <Text style={[ts.bodyText,layout.flex]}>Okuyucuda hızlı Kalem ↔ Silgi kısayolu</Text>
        <Switch trackColor={{true:tc.plumBright}} value={cfg.pencilQuickToggle!==false} onValueChange={v=>{haptic.pick();saveSettings({pencilQuickToggle:v});refresh(dashboard());}}/>
      </View>
    </SettingsSection>
    <SettingsSection title="Sınava geri sayım" icon={CalendarClock} summary={exam?cfg.examName:"Sınav tarihi ve hatırlatmalar"}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={layout.filterRow}>
        {['YKS','LGS','KPSS','Özel'].map(n=><Button key={n} title={n} hapticType="pick" selected={examPreset===n}
          onPress={()=>{setExamPreset(n);setExamName(n==='Özel'?'':n);}}/>)}
      </ScrollView>
      <CollapsibleReveal open={examPreset==='Özel'}>
        <TextInput style={ts.input} accessibilityLabel="Sınav adı" placeholder="Sınavın adı" placeholderTextColor={tc.muted}
          value={examName} onChangeText={setExamName} maxLength={24}/>
      </CollapsibleReveal>
      <View style={ts.row}>
        <TextInput style={[ts.input,{flex:1,minWidth:0,textAlign:'center'}]} accessibilityLabel="Gün" keyboardType="number-pad" maxLength={2}
          placeholder="Gün" placeholderTextColor={tc.muted} value={examD} onChangeText={v=>setExamD(v.replace(/\D/g,''))}/>
        <TextInput style={[ts.input,{flex:1,minWidth:0,textAlign:'center'}]} accessibilityLabel="Ay" keyboardType="number-pad" maxLength={2}
          placeholder="Ay" placeholderTextColor={tc.muted} value={examM} onChangeText={v=>setExamM(v.replace(/\D/g,''))}/>
        <TextInput style={[ts.input,{flex:1.35,minWidth:0,textAlign:'center'}]} accessibilityLabel="Yıl" keyboardType="number-pad" maxLength={4}
          placeholder="Yıl" placeholderTextColor={tc.muted} value={examY} onChangeText={v=>setExamY(v.replace(/\D/g,''))}/>
      </View>
      <Text style={ts.meta}>Sınav tarihini resmî duyurudan kendin gir. {DURI_NAME} kalan güne göre öneri yapar ve 30, 7, 1 gün kala hatırlatır.</Text>
      <View style={ts.row}>
        <Button title="Kaydet" icon={Check} primary onPress={saveExam}/>
        {!!exam&&<Button title="Kaldır" quiet onPress={removeExam}/>}
      </View>
    </SettingsSection>
    <SettingsSection title="Yardım ve yasal bilgiler" icon={HelpCircle} summary="Duri’nin turu, geri bildirim ve şartlar">
    <Button title="Duri ile uygulama turu" icon={Sparkles} onPress={()=>openTour(true)}/>
    {plus.active&&<Button title="DersPDF Plus" icon={Sparkles} onPress={()=>openPlusForm('plus')}/>}
    <Button title="Geri bildirim" icon={Mail} onPress={()=>setForm('feedback')}/>
    {Object.entries(policies).map(([id,doc])=><Button key={id} title={doc.title} onPress={()=>setPolicy(id)}/>)}
    </SettingsSection>
    <AppVersionInfo/>
  </>;
  const feedbackBody=<View style={{gap:10}}>
    <Text style={ts.bodyText}>DersPDF’yi öncelikle ders çalışmanı kolaylaştırmak için geliştiriyoruz. Görüşün bizim için çok değerli. Neyi daha iyi yapabileceğimizi senden duymak isteriz.</Text>
    <Text selectable style={ts.meta}>Alıcı: {SUPPORT}. Gönderirken kullanacağın uygulamayı seçebilirsin.</Text>
    <View style={ts.row}>{['Öneri','Hata','Beğeni'].map(kind=><Button key={kind} title={kind} selected={fbKind===kind} onPress={()=>setFbKind(kind)}/>)}</View>
    <TextInput style={[ts.input,{minHeight:86,textAlignVertical:'top'}]} multiline accessibilityLabel="Geri bildirim mesajı"
      placeholder="Görüşünü yaz" placeholderTextColor={tc.muted} value={fbText} onChangeText={setFbText} maxLength={400}/>
    <Button title="Gönder" icon={Mail} primary disabled={!fbText.trim()} onPress={()=>{
      Keyboard.dismiss();
      composeSupport(fbKind,fbText.trim());
    }}/>
    {!!data.feedbackItems.length&&<View style={ts.card}>
      <Text style={ts.field}>Cihazdaki eski notlar</Text>
      {data.feedbackItems.map(note=><Pressable key={note.id} accessibilityRole="button"
        style={[ts.between,{minHeight:44}]} onPress={()=>{setFbKind(note.kind);setFbText(note.message);}}>
        <Text style={[ts.bodyText,{flex:1}]} numberOfLines={1}>{note.message}</Text><Edit3 size={15} color={tc.plum}/>
      </Pressable>)}
    </View>}
  </View>;
  const editorBody=<>
        {(form==='book'||form==='move'||form==='categorize')&&<View style={ts.book}>
          <Cover seed={(asset?.name||editingBook?.name||'').length}/>
          <View style={{flex:1}}>
            <Text numberOfLines={2} style={ts.bookTitle}>{asset?.name||editingBook?.name}</Text>
            {form==='move'&&<Text style={ts.meta}>Geçmiş çalışma sürelerin eski kategorisinde korunur.</Text>}
          </View>
        </View>}

        <View style={ts.card}>
          <View style={ts.row}><FolderOpen size={18} color={tc.plum}/><Text style={ts.field}>Ders</Text></View>
          <View style={[layout.filterRow,{flexWrap:'wrap'}]}>
            {subjects.map(v=><SubjectPill key={v} subject={v} title={v==='+'?(form==='goal'?'+ Alanı (Ortak)':'+ Sonra düzenle'):v} selected={!customSubject&&subject===v}
              onPress={()=>{Keyboard.dismiss();setCustomSubject(false);if(form==='goal'){if(subject!==v)loadGoal(v);}else{setSubject(v);if(v==='+')setTag('');}}}/>)}
            <Button title="Yeni ders" icon={Plus} hapticType="pick" selected={customSubject} onPress={()=>{setCustomSubject(true);if(form==='goal')loadGoal('');else{setSubject('');setTag('');}}}/>
          </View>
          <CollapsibleReveal open={customSubject}>
            <TextInput style={ts.input} accessibilityLabel="Yeni ders adı" placeholder="Yeni ders adı" placeholderTextColor={tc.muted} value={subject} onChangeText={setSubject} maxLength={60}/>
          </CollapsibleReveal>
        </View>

        {(subject.trim()!=='+'||form!=='goal')&&<EntryMotion onChangeOnly motionKey={subject.trim()==='+'} style={ts.card}>
          {subject.trim()==='+'?
          <View style={ts.row}><Switch accessibilityLabel="Çalışma süresine dahil et" trackColor={{true:tc.plumBright}} value={counts} onValueChange={v=>{haptic.pick();setCounts(v);}}/><Text style={[ts.bodyText,layout.flex]}>Çalışma süresine ve + alanı hedefine dahil et</Text></View>:
          <>
            <View style={ts.between}>
              <View style={ts.row}><LibraryBig size={18} color={tc.plum}/><Text style={ts.field}>Konu / Etiket</Text></View>
              {form==='goal'&&<Button title="Yönet" icon={Settings2} quiet style={{minHeight:32,paddingVertical:4,paddingHorizontal:8}} onPress={()=>{Keyboard.dismiss();setGoalTagEditorOpen(true);}}/>}
            </View>
            <ScrollView horizontal keyboardShouldPersistTaps="handled" showsHorizontalScrollIndicator={false} contentContainerStyle={layout.filterRow}>
              {['',...tags].map(v=>{
                const g=data.goals.find(item=>item.subject===subject.trim()&&(item.tag||'')===v);
                const gMin=g?targetForDay(g,data.todayDow):0;
                return <CategoryChip key={v||'yok'} tag={v} title={v||'Genel'} selected={tag===v} added={gMin>0} badge={gMin>0?formatMinutes(gMin):undefined}
                  onPress={()=>{Keyboard.dismiss();setCustomTag(false);if(form==='goal'){if(tag!==v)loadGoal(subject,v);}else setTag(v);}}/>;
              })}
              {form==='goal'&&<Button title="Yeni konu / etiket" icon={Plus} hapticType="pick" selected={customTag}
                onPress={()=>{setCustomTag(v=>!v);setNewTagName('');}}/>}
            </ScrollView>
            <CollapsibleReveal open={form==='goal'&&customTag} contentStyle={layout.inlineAdd}>
              <TextInput style={[ts.input,layout.flex]} accessibilityLabel="Yeni konu veya etiket adı"
                placeholder="Konu veya etiket adı (ör. Problemler, TYT)" placeholderTextColor={tc.muted}
                value={newTagName} onChangeText={setNewTagName} maxLength={60}
                returnKeyType="done" onSubmitEditing={()=>{if(newTagName.trim())addCustomGoalTag(newTagName);}}/>
              <Button title="Ekle" icon={Plus} primary disabled={!newTagName.trim()} onPress={()=>addCustomGoalTag(newTagName)}/>
            </CollapsibleReveal>
          </>}
        </EntryMotion>}

        {form==='goal'&&(() => {
          const currMin=Math.max(0,(parseInt(goalHours||'0',10)||0)*60+(parseInt(goalMins||'0',10)||0));
          const selDay=DAYS.find(d=>d.idx===goalSelectedDayIdx)||DAYS[0];
          const selDayMin=goalDays[goalSelectedDayIdx]||0;
          return <View style={ts.card}>
            <View style={ts.row}><Clock3 size={18} color={tc.plum}/><Text style={ts.field}>Günde kaç dakika çalışacaksın?</Text></View>
            <View style={layout.durationShowcase}>
              <Pressable accessibilityRole="button" accessibilityLabel="15 dakika azalt"
                onPress={()=>{haptic.pick();applyGoalBaseMinutes(Math.max(15,currMin-15));}}
                style={({pressed})=>[layout.stepperBtn,pressed&&ts.pressed]}>
                <Minus size={18} color={tc.plum}/>
              </Pressable>
              <View style={{alignItems:'center'}}>
                <Text style={layout.durationReadout}>{currMin>0?formatMinutes(currMin):'15 dk'}</Text>
                <Text style={ts.meta}>{subject.trim()==='+'?'+ Alanı (Ortak)':(subject||'Ders')}{subject.trim()!=='+'?(tag?` › ${tag}`:' › Genel'):''}</Text>
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel="15 dakika artır"
                onPress={()=>{haptic.pick();applyGoalBaseMinutes(Math.min(480,currMin+15));}}
                style={({pressed})=>[layout.stepperBtn,pressed&&ts.pressed]}>
                <Plus size={18} color={tc.plum}/>
              </Pressable>
            </View>

            <ScrollView horizontal keyboardShouldPersistTaps="handled" showsHorizontalScrollIndicator={false} contentContainerStyle={layout.filterRow}>
              {QUICK_MINUTES.map(m=><Button key={m} title={`${m} dk`} hapticType="pick" selected={currMin===m} onPress={()=>applyGoalBaseMinutes(m)}/>)}
            </ScrollView>

            <Text style={layout.subLabel}>Günlere göre çalışma (0 dk = boş gün)</Text>
            <View style={layout.daysRow}>
              {DAYS.map(d=>{
                const active=goalDays[d.idx]>0;
                const focused=goalDetailOpen&&goalSelectedDayIdx===d.idx;
                return <Pressable key={d.idx} accessibilityRole="button" accessibilityState={{selected:goalDetailOpen?focused:active}}
                  onPress={()=>{
                    haptic.pick();
                    if(goalDetailOpen)setGoalSelectedDayIdx(d.idx);
                    else changeSingleGoalDay(d.idx,active?0:Math.max(15,currMin));
                  }}
                  style={({pressed})=>[layout.dayPill,active&&layout.dayPillActive,focused&&{borderColor:tc.apricot,borderWidth:2},pressed&&ts.pressed]}>
                  <Text numberOfLines={1} style={[layout.dayPillName,active&&layout.dayPillNameActive]}>{d.short}</Text>
                  <Text numberOfLines={1} style={[layout.dayPillMin,active&&layout.dayPillMinActive]}>{active?formatMinutes(goalDays[d.idx]):'0 dk'}</Text>
                </Pressable>;
              })}
            </View>

            <View style={layout.dayDetails}>
              <Pressable accessibilityRole="button" accessibilityState={{expanded:goalDetailOpen}}
                onPress={()=>{haptic.pick();if(goalDetailOpen)Keyboard.dismiss();setGoalDetailOpen(v=>!v);}}
                style={({pressed})=>[layout.dayDetailsToggle,pressed&&ts.pressed]}>
                <CalendarDays size={16} color={tc.plum}/>
                <Text style={[ts.field,layout.flex]}>Detaylı belirle (günlük / saat-dk)</Text>
                <ChevronDown size={16} color={tc.plum} style={goalDetailOpen&&{transform:[{rotate:'180deg'}]}}/>
              </Pressable>
              <CollapsibleReveal open={goalDetailOpen} contentStyle={layout.dayDetailsBody}>
                <View style={layout.dayDetailsStepper}>
                  <Pressable accessibilityRole="button" accessibilityLabel={selDay.name+' süresini 1 dakika azalt'}
                    disabled={selDayMin===0}
                    onPress={()=>{haptic.pick();changeSingleGoalDay(goalSelectedDayIdx,selDayMin-1);}}
                    style={({pressed})=>[layout.stepperBtn,selDayMin===0&&{opacity:0.45},pressed&&ts.pressed]}>
                    <Minus size={17} color={tc.plum}/>
                  </Pressable>
                  <EntryMotion onChangeOnly motionKey={goalSelectedDayIdx} style={layout.dayDetailsReadout}>
                    <Text style={ts.meta}>{selDay.name} · gün seçmek için yukarıdaki güne dokun</Text>
                    <Text style={ts.field}>{selDayMin>0?formatMinutes(selDayMin):'Dinlenme (0 dk)'}</Text>
                    <Button title="Dinlenme günü" icon={Moon} quiet style={[layout.restDayButton,selDayMin!==0&&ts.quiet]}
                      selected={selDayMin===0} hapticType="pick"
                      onPress={()=>changeSingleGoalDay(goalSelectedDayIdx,selDayMin===0?Math.max(15,currMin):0)}/>
                  </EntryMotion>
                  <Pressable accessibilityRole="button" accessibilityLabel={selDay.name+' süresini 1 dakika artır'}
                    disabled={selDayMin===1440}
                    onPress={()=>{haptic.pick();changeSingleGoalDay(goalSelectedDayIdx,selDayMin+1);}}
                    style={({pressed})=>[layout.stepperBtn,selDayMin===1440&&{opacity:0.45},pressed&&ts.pressed]}>
                    <Plus size={17} color={tc.plum}/>
                  </Pressable>
                </View>
                <View style={layout.timeRow}>
                  <View style={layout.timeBox}><Text style={ts.meta}>Saat</Text><TextInput style={ts.input} accessibilityLabel="Saat" keyboardType="number-pad" value={goalHours} onChangeText={v=>{setGoalHours(v);const tot=(parseInt(v||'0',10)||0)*60+(parseInt(goalMins||'0',10)||0);if(tot>0)setGoalDays(prev=>prev.map(x=>x>0?tot:0));}} maxLength={2}/></View>
                  <View style={layout.timeBox}><Text style={ts.meta}>Dakika</Text><TextInput style={ts.input} accessibilityLabel="Dakika" keyboardType="number-pad" value={goalMins} onChangeText={v=>{setGoalMins(v);const tot=(parseInt(goalHours||'0',10)||0)*60+(parseInt(v||'0',10)||0);if(tot>0)setGoalDays(prev=>prev.map(x=>x>0?tot:0));}} maxLength={2}/></View>
                </View>
              </CollapsibleReveal>
            </View>

            <View style={layout.reminderBox}>
              <View style={ts.between}>
                <View style={ts.row}>{goalRemOn?<Bell size={16} color={tc.plum}/>:<BellOff size={16} color={tc.muted}/>}<Text style={ts.field}>Hatırlatma (hedef tamamlanmadıysa)</Text></View>
                <Switch trackColor={{true:tc.plumBright}} value={goalRemOn} onValueChange={v=>{haptic.pick();setGoalRemOn(v);}}/>
              </View>
              <CollapsibleReveal open={goalRemOn}>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={layout.filterRow}>
                  {REMINDER_TIMES.map(t=><Button key={t} title={t} hapticType="pick" selected={goalRemTime===t} onPress={()=>setGoalRemTime(t)}/>)}
                </ScrollView>
              </CollapsibleReveal>
            </View>
          </View>;
        })()}

  </>;
  const editorActions=<>
        <View style={layout.formActions}>
          {editingGoalExists&&<Button title="Hedefi sil" icon={Trash2} quiet onPress={()=>{haptic.tap();removeGoal(subject.trim(),subject.trim()==='+'?'':(tag||'').trim());refresh(dashboard());setForm(null);}}/>}
          <Button primary hapticType="success" title={form==='book'?'Kitaplığa ekle':form==='categorize'?'Kaydet ve aç':'Kaydet'} onPress={save}/>
        </View>
  </>;

  return <SafeAreaView style={ts.root}>
    <AmbientCanvas/>
    <View style={{flex:1}} accessibilityElementsHidden={!!form||categoriesOpen||showTour}
      importantForAccessibility={form||categoriesOpen||showTour?'no-hide-descendants':'auto'}>
    {wide?<Animated.View style={[layout.landscapeWrap,layout.landscapeSplit,{opacity:homeAnim,transform:[{translateY:homeAnim.interpolate({inputRange:[0,1],outputRange:[12,0]})}]}]}>
      <ScrollView ref={libraryScroll} scrollEnabled={!draggingShelf} style={layout.colLeft} contentContainerStyle={layout.colPadL} showsVerticalScrollIndicator={false}>
        <View style={layout.leftColHead}>
          <BrandLockup compact={width<860}/>
          <View style={layout.mastRight}>
            {homeThemeControls}
            <Pressable ref={tourTargets.settings} collapsable={false} accessibilityRole="button" accessibilityLabel="Koçluk ayarları ve tema" onPress={openSettings} style={({pressed})=>[layout.setupBtn,pressed&&ts.pressed]}>
              <Settings2 size={18} color={tc.plum}/>
            </Pressable>
            <Pressable ref={tourTargets.program} collapsable={false} accessibilityRole="button" accessibilityLabel="Programım" onPress={()=>{haptic.tap();setSetupOpen(true);}} style={({pressed})=>[layout.setupBtn,pressed&&ts.pressed]}>
              <CalendarDays size={18} color={tc.plum}/>
            </Pressable>
          </View>
        </View>
        {plusShortcut}
        {shelf}
      </ScrollView>
      <ScrollView ref={progressScroll} style={layout.colRight} contentContainerStyle={layout.colPadR} showsVerticalScrollIndicator={false}>
        {progress}
      </ScrollView>
    </Animated.View>:
    <ScrollView ref={libraryScroll} scrollEnabled={!draggingShelf} contentContainerStyle={ts.body} showsVerticalScrollIndicator={false}>
      <View style={ts.mast}>
        <BrandLockup compact/>
        <View style={layout.mastRight}>
          {homeThemeControls}
          <Pressable ref={tourTargets.settings} collapsable={false} accessibilityRole="button" accessibilityLabel="Koçluk ayarları ve tema" onPress={openSettings} style={({pressed})=>[layout.setupBtn,pressed&&ts.pressed]}>
            <Settings2 size={18} color={tc.plum}/>
          </Pressable>
          <Pressable ref={tourTargets.program} collapsable={false} accessibilityRole="button" accessibilityLabel="Programım" onPress={()=>{haptic.tap();setSetupOpen(true);}} style={({pressed})=>[layout.setupBtn,pressed&&ts.pressed]}>
            <CalendarDays size={18} color={tc.plum}/>
          </Pressable>
        </View>
      </View>
      {plusShortcut}
      <Animated.View onLayout={e=>{libraryPosition.current.contentY=e.nativeEvent.layout.y;}}
        style={{gap:14,opacity:homeAnim,transform:[{translateY:homeAnim.interpolate({inputRange:[0,1],outputRange:[14,0]})}]}}>
        {progress}
        {shelf}
      </Animated.View>
    </ScrollView>}
    </View>

    {/* Hidden background renderer for PDF page covers */}
    <BookCoverCapture job={activeCoverJob} onCaptured={handleCoverCaptured} onFailed={handleCoverFailed}/>

    {/* BOOK OPTIONS MODAL (Rename, Edit Cover Page/Style, Move Category, Delete PDF) */}
    <Modal visible={!!photoSetup} transparent animationType="fade" onRequestClose={cancelPhotoSetup}>
      <View style={layout.modalBackdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={cancelPhotoSetup} accessibilityElementsHidden/>
        {photoSetup&&(()=>{
          const editing=!photoSetup.step;
          const coverBook={name:photoSetup.target==='nb'?(nbName||'Defter'):photoSetup.book.name,subject:'+',cover_style:photoStyleOf(photoSetup),cover_uri:photoSetup.uri,page:1};
          const editorH=Math.max(260,Math.min(height-250,560));
          return <EntryMotion motionKey={editing?'edit':'title'} style={[layout.modalCard,{maxWidth:620}]}>
            <Text accessibilityRole="header" style={ts.title}>{editing?'Fotoğrafı ayarla':'Ad kapakta görünsün mü?'}</Text>
            {editing
              ?<>
                <CoverPhotoEditor height={editorH} transform={photoSetup.t} book={coverBook} onChange={t=>setPhotoSetup(p=>p&&({...p,t}))}/>
                <Text style={[ts.meta,{textAlign:'center'}]}>İki parmakla büyüt, tek parmakla sürükle.</Text>
                <View style={ts.row}>
                  <Button title="Vazgeç" quiet onPress={cancelPhotoSetup}/>
                  <Button title="Sıfırla" quiet onPress={()=>setPhotoSetup(p=>p&&({...p,t:{zoom:1,x:0,y:0}}))}/>
                  <Button title="Bitti" icon={Check} primary onPress={()=>setPhotoSetup(p=>p&&({...p,step:'title'}))}/>
                </View>
              </>
              :<>
                <View style={{alignItems:'center'}}><BookCoverVisual book={coverBook} height={Math.min(260,editorH)}/></View>
                <View style={[ts.between,{paddingVertical:4}]}>
                  <Text style={ts.field}>{photoSetup.target==='nb'?'Defter adı görünsün':'Kitap adı görünsün'}</Text>
                  <Switch trackColor={{true:tc.plumBright}} accessibilityLabel="Ad şeridini göster" value={photoSetup.title} onValueChange={v=>setPhotoSetup(p=>({...p,title:v}))}/>
                </View>
                <View style={ts.row}>
                  <Button title="Geri" quiet onPress={()=>setPhotoSetup(p=>p&&({...p,step:null}))}/>
                  <Button title={photoSetup.target==='nb'?'Kapağı kullan':'Kapağı kaydet'} icon={Check} primary onPress={savePhotoSetup}/>
                </View>
              </>}
          </EntryMotion>;
        })()}
      </View>
    </Modal>

    <Modal visible={!!optBook} transparent animationType="fade" onRequestClose={()=>setOptBook(null)}>
      <KeyboardAvoidingView style={layout.modalBackdrop} behavior={Platform.OS==='ios'?'padding':undefined}>
        <Pressable style={StyleSheet.absoluteFill} onPress={()=>setOptBook(null)} accessibilityElementsHidden/>
        <ScrollView style={{width:'100%'}} keyboardShouldPersistTaps="handled" contentContainerStyle={layout.modalScroll} showsVerticalScrollIndicator={false}>
          {optBook&&<EntryMotion style={layout.modalCard}>
            <View style={ts.between}>
              <Text accessibilityRole="header" style={ts.title}>Kitap seçenekleri</Text>
              <Pressable accessibilityRole="button" accessibilityLabel="Kapat" onPress={()=>setOptBook(null)} style={({pressed})=>[layout.setupBtn,{width:38,height:38},pressed&&ts.pressed]}>
                <X size={18} color={tc.plum}/>
              </Pressable>
            </View>

            <View style={layout.optCoverSplit}>
              <View style={{alignItems:'center'}}>
                <BookCoverVisual book={{...optBook,name:optTitle||optBook.name,cover_page:optCoverPage}} height={166} capturing={manualCoverJob?.bookId===optBook.id}/>
              </View>
              <View style={{flex:1,gap:8}}>
                <Text style={layout.kicker}>Kitap adı</Text>
                <TextInput style={[ts.input,{minHeight:42,fontSize:14}]} value={optTitle} onChangeText={setOptTitle} placeholder="PDF adı" placeholderTextColor={tc.muted} maxLength={90}/>
                <Button title="Adı kaydet" icon={Edit3} primary style={{minHeight:36,paddingVertical:6,paddingHorizontal:12}} onPress={()=>{
                  if(!optTitle.trim())return Alert.alert('Ad boş olamaz');
                  renameBook(optBook.id,optTitle.trim());
                  haptic.success();
                  const next=dashboard();refresh(next);
                  setOptBook(next.books.find(x=>x.id===optBook.id)||null);
                }}/>
              </View>
            </View>

            <View style={{gap:8,paddingTop:4,borderTopWidth:1,borderColor:tc.line}}>
              <View style={ts.row}><Palette size={16} color={tc.plum}/><Text style={ts.field}>Kapağı düzenle</Text></View>
              <Button title={plus.active?'Galeriden fotoğraf seç':'Galeriden fotoğraf seç · Plus'} icon={plus.active?FileIcon:Lock} quiet onPress={()=>pickBookPhoto(optBook)}/>
              <ScrollView horizontal style={{flexGrow:0}} showsHorizontalScrollIndicator={false} contentContainerStyle={layout.filterRow}>
                {COVER_THEMES.map(ct=>{
                  const active=(optBook.cover_style||'pdf')===ct.id;
                  return <Pressable key={ct.id} accessibilityRole="button" accessibilityState={{selected:active}}
                    onPress={()=>{
                      haptic.pick();
                      saveBookCoverStyle(optBook.id,ct.id);
                      const next=dashboard();refresh(next);
                      setOptBook(next.books.find(x=>x.id===optBook.id)||null);
                    }}
                    style={({pressed})=>[layout.cardActBtn,{
                      flex:0,paddingHorizontal:11,minHeight:36,borderRadius:14,
                      backgroundColor:active?tc.plumBright:ct.from,
                      borderColor:active?tc.plumBright:tc.edge,
                      borderBottomColor:active?tc.plumEdge:tc.btnLip
                    },pressed&&ts.pressed]}>
                    <Text style={{fontSize:12,fontWeight:'800',color:active?'#FFFFFF':ct.ink}}>{ct.label}</Text>
                  </Pressable>;
                })}
              </ScrollView>

              {optBook.kind!=='notebook'&&<View style={ts.between}>
                <View style={[ts.row,{gap:6}]}>
                  <Text style={ts.meta}>PDF sayfasından kapak:</Text>
                  <Pressable accessibilityRole="button" accessibilityLabel="Önceki kapak sayfası"
                    onPress={()=>{haptic.pick();setOptCoverPage(p=>Math.max(1,p-1));}}
                    style={({pressed})=>[layout.stepperBtn,{width:34,height:34,borderRadius:11},pressed&&ts.pressed]}>
                    <Minus size={14} color={tc.plum}/>
                  </Pressable>
                  <Text style={[ts.field,{minWidth:54,textAlign:'center'}]}>Sayfa {optCoverPage}</Text>
                  <Pressable accessibilityRole="button" accessibilityLabel="Sonraki kapak sayfası"
                    onPress={()=>{haptic.pick();setOptCoverPage(p=>p+1);}}
                    style={({pressed})=>[layout.stepperBtn,{width:34,height:34,borderRadius:11},pressed&&ts.pressed]}>
                    <Plus size={14} color={tc.plum}/>
                  </Pressable>
                </View>
                <Button title={manualCoverJob?.bookId===optBook.id?'Hazırlanıyor…':'Sayfayı kapak yap'} icon={RefreshCw}
                  disabled={manualCoverJob?.bookId===optBook.id}
                  style={{minHeight:36,paddingVertical:6,paddingHorizontal:10}}
                  onPress={()=>{
                    haptic.tap();
                    setManualCoverJob({key:`man-${optBook.id}-${optCoverPage}-${Date.now()}`,bookId:optBook.id,page:optCoverPage,manual:true});
                  }}/>
              </View>}
            </View>

            {optBook.subject==='+'&&<View style={[ts.between,{paddingTop:6,borderTopWidth:1,borderColor:tc.line}]}>
              <Text style={[ts.bodyText,layout.flex]}>Çalışma süresine ve + hedefine dahil et</Text>
              <Switch trackColor={{true:tc.plumBright}} value={!!optBook.counts} onValueChange={v=>{
                haptic.pick();
                moveBook(optBook.id,'+','',v,true);
                const next=dashboard();refresh(next);
                setOptBook(next.books.find(x=>x.id===optBook.id)||null);
              }}/>
            </View>}

            <View style={{flexDirection:'row',flexWrap:'wrap',gap:8,paddingTop:8,borderTopWidth:1,borderColor:tc.line}}>
              <Button title="Ders / Kategori değiştir" icon={ArrowUpDown} style={{flexGrow:1}} onPress={()=>{
                const target=optBook;setOptBook(null);openMoveForm(target);
              }}/>
              <Button title="PDF’i sil" icon={Trash2} textColor={tc.dangerInk}
                style={{backgroundColor:tc.roseSoft,borderColor:tc.roseEdge,borderBottomColor:dark?'#1F0812':tc.rose}}
                onPress={()=>{
                  haptic.tap();
                  Alert.alert('PDF’i sil',`"${optBook.name}" kitabını kitaplıktan kalıcı olarak silmek istiyor musun? (Çalışma sürelerin ve serin korunur.)`,[
                    {text:'Vazgeç',style:'cancel'},
                    {text:'Sil',style:'destructive',onPress:()=>{
                      const removedReviews=deleteBook(optBook.id);
                      for(const id of removedReviews)cancelNotification('review-'+id);
                      haptic.success();
                      setOptBook(null);
                      refresh(dashboard());
                    }}
                  ]);
                }}/>
            </View>
          </EntryMotion>}
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>

    {/* HOME BOOK SHARE MODAL (Annotations / Clean Copy + QR LAN Relay + PDF Export) */}
    <Modal visible={!!shareBook} transparent animationType="fade" onRequestClose={closeHomeShare}>
      <View style={layout.modalBackdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={closeHomeShare} accessibilityElementsHidden/>
        <ScrollView style={{width:'100%'}} contentContainerStyle={layout.modalScroll} showsVerticalScrollIndicator={false}>
          {shareBook&&<EntryMotion style={layout.modalCard}>
            <View style={ts.between}>
              <Text accessibilityRole="header" style={ts.title}>Kitabı paylaş</Text>
              <Pressable accessibilityRole="button" accessibilityLabel="Kapat" onPress={closeHomeShare} style={({pressed})=>[layout.setupBtn,{width:38,height:38},pressed&&ts.pressed]}>
                <X size={18} color={tc.plum}/>
              </Pressable>
            </View>

            <View style={layout.optCoverSplit}>
              <View style={{alignItems:'center'}}>
                <BookCoverVisual book={shareBook} height={136}/>
              </View>
              <View style={{flex:1,gap:6}}>
                <Text numberOfLines={2} style={ts.bookTitle}>{shareBook.name}</Text>
                <Text style={ts.meta}>{shareBook.subject==='+'?'+ Alanı':[shareBook.subject,shareBook.tag].filter(Boolean).join(' › ')} · Sayfa {shareBook.page}</Text>
              </View>
            </View>

            <View style={{gap:7}}>
              <Text style={ts.field}>Paylaşılacak sürüm</Text>
              <View style={ts.row}>
                {[true,false].map(v=><Button key={String(v)} selected={shareMarked===v} icon={v?PenLine:FileIcon}
                  title={v?'Çizimlerimle':'Temiz Kopya'} hapticType="pick" disabled={shareBusy}
                  onPress={()=>{setShareMarked(v);setShareLink('');}}/>)}
              </View>
            </View>

            {shareProgress&&<TransferProgress upload {...shareProgress}/>}
            {!!shareLink&&<EntryMotion style={layout.qrCard}>
              <View style={layout.qrBox}><QRCode value={shareLink} size={156} quietZone={10}/></View>
              <Text style={[ts.meta,layout.center]}>Aynı Wi-Fi ağında 1 saat geçerli. Yalnızca güvendiğin ağlarda paylaş.</Text>
            </EntryMotion>}

            <View style={ts.row}>
              <Button title={shareBusy?'Hazırlanıyor…':'QR ile paylaş · 1 saat'} icon={QrCode} primary disabled={shareBusy} onPress={()=>executeHomeShare(true)}/>
              <Button title="PDF olarak gönder" icon={Share2} disabled={shareBusy} onPress={()=>executeHomeShare(false)}/>
            </View>

            <View style={[ts.row,{paddingTop:4}]}>
              <Bluetooth size={15} color={tc.plum}/>
              <Text style={[ts.meta,{flex:1}]}>Bluetooth ile doğrudan eşleşme mobil yol haritasındadır.</Text>
            </View>
          </EntryMotion>}
        </ScrollView>
      </View>
    </Modal>
    {sortAnchor&&<ShelfSortMenu anchor={sortAnchor} value={librarySort} onClose={()=>setSortAnchor(null)}
      onSelect={id=>{
        setSortAnchor(null);
        if(id===librarySort)return;
        saveSettings({librarySort:{...data.settings?.librarySort,[libraryKind]:id}});
        setShelfPage(0);
        refresh(dashboard());
      }}/>}
    {categoriesOpen&&!form&&<FloatingPanel title="Kategorileri yönet" onClose={closeCategories}>
      {tourPanel==='categories'&&<DuriTourDetail step={tourStop} onNext={closeCategories}
        message={categoryKind==='tag'?'Şu an Konu / Etiketler sekmesindesin. Buraya eklediğin TYT veya Problemler gibi etiketler, kitap veya hedef eklerken farklı derslerde karşına çıkar.':undefined}/>}
      <View style={ts.row}>
        <Button title="Dersler" selected={categoryKind==='subject'} onPress={()=>setCategoryKind('subject')}/>
        <Button title="Konu / Etiketler" selected={categoryKind==='tag'} onPress={()=>setCategoryKind('tag')}/>
      </View>
      <CategoryEditor key={categoryKind} kind={categoryKind} names={categoryKind==='subject'?subjects.filter(name=>name!=='+'):tags}
        onAdd={name=>addCategory(categoryKind,name)} onDelete={name=>{Keyboard.dismiss();confirmCategoryDeletion(categoryKind,name);}}/>
    </FloatingPanel>}
    {showTour&&<DuriTourOverlay key={tourStop.id} step={tourStop} index={tour.index} targetRef={tourTargets[tourStop.id]}
      onTarget={openTourTarget} onNext={advanceTour} onBack={()=>setTour({...tour,index:tour.index-1})}
      onClose={()=>finishTour(tour.fromSettings)}/>}
    {form==='notebook'&&<FloatingPanel key="notebook" title="Defter oluştur" onClose={closeForm} footer={null}>
      <Text style={ts.meta}>Boş sayfalardan oluşan bir defter yapılır. Kitaplığına eklenir; kalemle yazar, çizer, sayaç tutarsın.</Text>
      <Text style={ts.field}>Defter adı</Text>
      <TextInput style={ts.input} accessibilityLabel="Defter adı" value={nbName} onChangeText={setNbName} maxLength={40} placeholder="Defter 1" placeholderTextColor={tc.muted}/>
      <Text style={ts.field}>Sayfa şablonu</Text>
      <View style={[ts.row,{flexWrap:'wrap',gap:10}]}>{NOTEBOOK_TEMPLATES.map(t=>{
        const on=nbTemplate===t.id;
        return <Pressable key={t.id} accessibilityRole="button" accessibilityState={{selected:on}} accessibilityLabel={t.label+' şablonu'} onPress={()=>{haptic.tap();setNbTemplate(t.id);}}
          style={[{alignItems:'center',gap:6,padding:6,borderRadius:14,borderWidth:2,borderColor:on?tc.plumBright:'transparent'}]}>
          <NotebookTemplatePreview template={t.id} width={64} height={84}/>
          <Text style={[ts.meta,{fontWeight:on?'800':'600',color:on?tc.plum:tc.muted}]}>{t.label}</Text>
        </Pressable>;})}</View>
      <Text style={ts.field}>Kapak (ops.)</Text>
      <View style={[ts.row,{flexWrap:'wrap',gap:10}]}>{[{id:'pdf',label:'Varsayılan'},...COVER_THEMES.filter(ct=>ct.id!=='pdf')].map(ct=>{
        const on=nbCover.style===ct.id;
        return <Pressable key={ct.id} accessibilityRole="button" accessibilityState={{selected:on}} accessibilityLabel={ct.label+' kapağı'} onPress={()=>{haptic.tap();setNbCover({style:ct.id,uri:''});}}
          style={{alignItems:'center',gap:6,padding:4,borderRadius:14,borderWidth:2,borderColor:on?tc.plumBright:'transparent'}}>
          <BookCoverVisual book={{name:nbName||'Defter',subject:'+',cover_style:ct.id,page:1}} height={92}/>
          <Text style={[ts.meta,{fontWeight:on?'800':'600',color:on?tc.plum:tc.muted}]}>{ct.label}</Text>
        </Pressable>;})}
        <Pressable accessibilityRole="button" accessibilityLabel={plus.active?'Galeriden fotoğraf seç':'Galeriden fotoğraf seç, Plus özelliği'} onPress={pickNbPhoto}
          style={{alignItems:'center',gap:6,padding:4,borderRadius:14,borderWidth:2,borderColor:String(nbCover.style).startsWith('photo')?tc.plumBright:'transparent'}}>
          {String(nbCover.style).startsWith('photo')&&nbCover.uri
            ?<BookCoverVisual book={{name:nbName||'Defter',subject:'+',cover_style:nbCover.style,cover_uri:nbCover.uri,page:1}} height={92}/>
            :<View style={{width:65,height:92,borderRadius:12,borderWidth:1.5,borderStyle:'dashed',borderColor:tc.line,alignItems:'center',justifyContent:'center'}}>{plus.active?<FileIcon size={18} color={tc.muted}/>:<Lock size={18} color={tc.plum}/>}</View>}
          <Text style={[ts.meta,{fontWeight:'800',color:tc.plum}]}>{plus.active?'Fotoğraf':'Fotoğraf · Plus'}</Text>
        </Pressable>
      </View>
      <Text style={ts.field}>Sayfa sayısı</Text>
      <View style={ts.row}>{NOTEBOOK_PAGE_COUNTS.map(n=><Button key={n} title={String(n)} selected={nbPages===n} onPress={()=>setNbPages(n)}/>)}</View>
      <Button title={nbBusy?'Hazırlanıyor…':'Devam et'} icon={NotebookPen} primary disabled={nbBusy||!nbName.trim()} onPress={makeNotebook}/>
    </FloatingPanel>}

    {form==='stuck'&&plus.active&&<FloatingPanel key="stuck" title="Takıldığım Sorular" onClose={closeForm} footer={null}>
      {questionList.length===0?<View style={{alignItems:'center',gap:10,paddingVertical:18}}>
        <View style={{width:56,height:56,borderRadius:20,backgroundColor:tc.lavender,alignItems:'center',justifyContent:'center'}}>
          <HelpCircle size={26} color={tc.plum}/>
        </View>
        <Text style={[ts.field,{textAlign:'center'}]}>Bekleyen soru yok</Text>
        <Text style={[ts.meta,{textAlign:'center'}]}>PDF’de Takıldım düğmesine basıp soruya dokunursan burada görünür.</Text>
      </View>:
        <ScrollView style={{flexGrow:0,flexShrink:1}} contentContainerStyle={{gap:10}}>
          {questionList.map((q,i)=><Pressable key={q.id} accessibilityRole="button" accessibilityLabel={`${q.name}, sayfa ${q.page}`}
            onPress={()=>openQuestionAt(questionList,i)}
            style={({pressed})=>[{flexDirection:'row',alignItems:'center',gap:12,padding:12,borderRadius:20,backgroundColor:tc.paper,
              borderWidth:1.5,borderColor:tc.line,borderBottomWidth:5,borderBottomColor:tc.edge},pressed&&ts.pressed]}>
            <View style={{width:44,height:44,borderRadius:15,backgroundColor:tc.plumBright,alignItems:'center',justifyContent:'center'}}>
              <Text style={{color:'#FFFFFF',fontSize:16,fontWeight:'900'}}>{i+1}</Text>
            </View>
            <View style={{flex:1,minWidth:0,gap:3}}>
              <Text numberOfLines={1} style={ts.field}>{q.name}</Text>
              <View style={{flexDirection:'row',alignItems:'center',gap:6,flexWrap:'wrap'}}>
                <View style={{paddingHorizontal:8,paddingVertical:2,borderRadius:10,backgroundColor:tc.lavender}}>
                  <Text style={{color:tc.plum,fontSize:12,fontWeight:'800'}}>{`Sayfa ${q.page}`}</Text>
                </View>
                <Text numberOfLines={1} style={ts.meta}>{q.subject==='+'||!q.subject?'+ Alanı':[q.subject,q.tag].filter(Boolean).join(' › ')}</Text>
                {sameNameCount[q.name]>1&&<Text numberOfLines={1} style={ts.meta}>{`· Kitap ${sameNameIndex[q.bookId]}`}</Text>}
              </View>
            </View>
            <ChevronRight size={18} color={tc.muted}/>
          </Pressable>)}
        </ScrollView>}
    </FloatingPanel>}
    {form==='exams'&&<FloatingPanel key="exams" title="Deneme sonuçları" onClose={closeForm} footer={null}>
      <ExamPanel resultsOnly plus={plus.active} onNeedPlus={()=>{closeForm();openPlusForm(plusDestination);}}/>
    </FloatingPanel>}
    {form==='room'&&<FloatingPanel key="room" title="Duri'nin odası" onClose={closeForm} footer={null}>
      <DuriRoomPanel plus={plus.active} onNeedPlus={()=>{closeForm();openPlusForm(plusDestination);}}/>
    </FloatingPanel>}
    {form==='recap'&&<FloatingPanel key="recap" title="Çalışma özetim" onClose={closeForm} footer={null}>
      <RecapPanel plus={plus.active} onNeedPlus={()=>{closeForm();openPlusForm(plusDestination);}}/>
    </FloatingPanel>}
    {form==='reviews'&&<FloatingPanel key="reviews" title="Tekrarlarım" onClose={closeForm} footer={null}>
      {memory.reviews.length===0?<View style={{alignItems:'center',gap:10,paddingVertical:18}}>
        <View style={{width:56,height:56,borderRadius:20,backgroundColor:tc.lavender,alignItems:'center',justifyContent:'center'}}><Repeat size={26} color={tc.plum}/></View>
        <Text style={[ts.field,{textAlign:'center'}]}>Planlı tekrar yok</Text>
        <Text style={[ts.meta,{textAlign:'center'}]}>PDF’de bir konuyu bitirince Araçlar’dan Tekrar planla’ya bas. {DURI_NAME} 1, 3, 7 ve 14 gün sonra hatırlatır.</Text>
      </View>:<ScrollView style={{flexGrow:0,flexShrink:1}} contentContainerStyle={{gap:10}}>
        {memory.reviews.map(item=>{
          const due=item.due<=Date.now();
          return <View key={item.id} style={{padding:12,borderRadius:20,backgroundColor:tc.paper,borderWidth:1.5,borderColor:due?tc.plumBright:tc.line,borderBottomWidth:5,borderBottomColor:due?tc.plumEdge:tc.edge,gap:8}}>
            <View style={{flexDirection:'row',alignItems:'center',gap:8,flexWrap:'wrap'}}>
              <View style={{paddingHorizontal:9,paddingVertical:3,borderRadius:10,backgroundColor:due?tc.plumBright:tc.lavender}}>
                <Text style={{color:due?'#FFFFFF':tc.plum,fontSize:12,fontWeight:'900'}}>{reviewDueText(item.due)}</Text>
              </View>
              <Text style={ts.meta}>{item.oneoff?'Tek seferlik hatırlatma':`Tekrar ${item.step+1} / ${REVIEW_STEPS_DAYS.length}`}</Text>
            </View>
            <Text numberOfLines={2} style={ts.field}>{item.title||item.name}</Text>
            <Text numberOfLines={1} style={ts.meta}>{`${item.name} · Sayfa ${item.page}`}</Text>
            <View style={ts.row}>
              <Button title="Aç" icon={ArrowRight} onPress={()=>openReviewAt(item)}/>
              <Button title="Tekrar ettim" icon={Check} primary={due} onPress={()=>doneReview(item)}/>
              <Button title="Sil" quiet icon={Trash2} onPress={()=>dropReview(item)}/>
            </View>
          </View>;
        })}
      </ScrollView>}
    </FloatingPanel>}
    {bookReceiver}
    {form==='invite-return'&&<InviteReturnDialog received={plus.invite.received} onDone={()=>openPlusForm('plus',null)}/>}
    {plusScreenOpen&&<PlusModal onClose={closePlusForm} overlay={policyPanel} onCloseOverlay={()=>setPolicy(null)}>
      {({close,dismiss})=><PlusScreen plus={plus}
        onBack={close} onLegal={setPolicy} onEditTheme={()=>dismiss(()=>setForm('plus-theme'))}/>}
    </PlusModal>}
    {form&&form!=='invite-return'&&form!=='notebook'&&form!=='stuck'&&form!=='reviews'&&form!=='exams'&&form!=='recap'&&form!=='room'&&!plusScreenOpen&&<FloatingPanel key={form} fixedHeight={form==='settings'} title={form==='settings'?'Ayarlar':form==='feedback'?'Geri bildirim':
      form==='plus'?'DersPDF Plus':form==='plus-theme'?'Temalarım':formTitle} revealBackground={form==='plus-theme'} bottom={form==='plus-theme'&&!wide}
      onClose={plusForm?closePlusForm:form==='feedback'?()=>{Keyboard.dismiss();setForm('settings');}:closeForm}
      footer={form==='settings'||form==='feedback'||plusForm?null:editorActions}>
      {tourPanel===form&&<DuriTourDetail step={tourStop} isLast={tour.index===DURI_TOUR.length-1} onNext={closeForm}
        message={form==='goal'&&goalDetailOpen?'Haftanın bir gününe dokunup sadece o günün süresini değiştirebilirsin. Dinlenme günü seçildiğinde o günün hedefi sıfırlanır.':undefined}/>}
      {form==='settings'?settingsBody:form==='feedback'?feedbackBody:
        form==='plus-theme'&&plus.active?<PlusThemeEditor key={theme} mode={theme}
          profiles={themeLibrary.profiles} activeId={themeLibrary.activeId}
          onSelect={themeActions.select} onDelete={themeActions.remove}
          onPreview={themeActions.preview} onSave={themeActions.create}/>:editorBody}
    </FloatingPanel>}
    {!plusScreenOpen&&policyPanel}
    {goalTagEditorOpen&&form==='goal'&&<FloatingPanel title="Konu / Etiket seç ve yönet" onClose={()=>{Keyboard.dismiss();setGoalTagEditorOpen(false);}}>
      <CategoryEditor kind="tag" names={tags} selected={tag}
        onPick={value=>{Keyboard.dismiss();if(tag!==value)loadGoal(subject,value);setCustomTag(false);setGoalTagEditorOpen(false);}}
        onAdd={name=>addCustomGoalTag(name)}
        onDelete={name=>{Keyboard.dismiss();confirmCategoryDeletion('tag',name,()=>{if(tag===name)loadGoal(subject,'');});}}/>
    </FloatingPanel>}
  </SafeAreaView>;
}

const MemoHome=React.memo(Home);

function PolicySections({policy}){
  const {s:styles}=useTheme();
  return policies[policy].sections.map(([title,body])=><View key={title} style={{gap:4,marginVertical:6}}>
    <Text accessibilityRole="header" style={styles.field}>{title}</Text>
    <Text selectable style={styles.bodyText}>{body}</Text>
  </View>);
}

function PrivacyWelcome({onContinue}){
  const {c,s:styles}=useTheme();
  return <SafeAreaView style={{flex:1,justifyContent:'center',paddingHorizontal:16,paddingVertical:10}}>
    <View style={[styles.card,{width:'100%',maxWidth:640,maxHeight:'100%',alignSelf:'center',gap:10,padding:16}]}>
      <Text accessibilityRole="header" style={styles.title}>Gizlilik ve KVKK</Text>
      <ScrollView style={{flexGrow:0,flexShrink:1}} contentContainerStyle={{gap:5}}>
        <Text style={[styles.bodyText,{color:c.ink}]}>Kitaplığın cihazında çalışır. Bu metin verilerin hangi işlemlerde kullanıldığını ve haklarını açıklar.</Text>
        <PolicySections policy="privacy"/>
      </ScrollView>
      <Button primary title="Devam et" onPress={onContinue}/>
    </View>
  </SafeAreaView>;
}

export default function App(){
  const [theme,setTheme]=useState(()=>dashboard().settings?.theme==='dark'?'dark':'light');
  const [themeLibrary,setThemeLibrary]=useState(()=>readThemeLibrary(dashboard().settings));
  const themeLibraryRef=useRef(themeLibrary);
  const appliedMode=useRef(theme);
  const [themeDraft,setThemeDraft]=useState(null);
  const [privacyNoticeSeen,setPrivacyNoticeSeen]=useState(()=>dashboard().settings?.privacyNoticeVersion===privacyNoticeVersion);
  const plus=usePlus(privacyNoticeSeen);
  useEffect(()=>{setOutfitPlus(plus.active);},[plus.active]);
  const selectedTheme=themeLibrary.profiles.find(profile=>profile.id===themeLibrary.activeId);
  const themeColors=themeDraft??selectedTheme?.colors;
  const colors=useMemo(()=>plus.active?applyPlusColors(themes[theme],themeColors):themes[theme],[plus.active,themeColors,theme]);
  // Okuyucu açık temada çalışır; Plus renkleri yalnızca okuyucudaki vurgu ve düğmelere uygulanır.
  const readerColors=useMemo(()=>plus.active?applyPlusColors(themes.light,themeColors):undefined,[plus.active,themeColors]);
  const [showSplash,setShowSplash]=useState(true);
  useEffect(()=>{if(!showSplash&&privacyNoticeSeen)runStartupPrompts().catch(()=>{});},[showSplash,privacyNoticeSeen]);
  const previewSplash=useCallback(()=>setShowSplash(true),[]);
  const [snapshot,setSnapshot]=useState(null);
  const [opacity]=useState(()=>new Animated.Value(1));
  const screen=useRef(null);
  const transition=useRef(null);
  // Geçiş sürerken gelen en son tema isteği kuyruğa alınır; geçiş bitince uygulanır (son dokunuş kazanır).
  const pendingTheme=useRef(null),changeThemeRef=useRef(null);

  function updateThemeLibrary(next){
    saveSettings({plusThemeLibrary:next});
    themeLibraryRef.current=next;
    setThemeLibrary(next);
  }

  const themeActions={
    preview:setThemeDraft,
    select:id=>{
      if(plus.active&&id!==themeLibrary.activeId)updateThemeLibrary({...themeLibrary,activeId:id});
    },
    create:(name,colors)=>{
      if(!plus.active)return;
      const id=Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,9);
      updateThemeLibrary({profiles:[...themeLibrary.profiles,{id,name,colors}],activeId:id});
      haptic.success();
    },
    remove:id=>{
      if(!plus.active)return;
      const activeId=themeLibrary.activeId===id?null:themeLibrary.activeId;
      updateThemeLibrary({profiles:themeLibrary.profiles.filter(profile=>profile.id!==id),activeId});
    },
  };

  const changeTheme=useCallback(async (nextMode,activeId)=>{
    const next=nextMode==='dark'?'dark':'light';
    const currentLibrary=themeLibraryRef.current;
    if(transition.current){pendingTheme.current={nextMode,activeId};return;}
    if(next===appliedMode.current&&(activeId===undefined||activeId===currentLibrary.activeId))return;
    let applied=false;
    function apply(){
      if(applied)return;
      applied=true;
      const latest=themeLibraryRef.current;
      const selected=activeId===undefined?latest.activeId:activeId;
      const id=latest.profiles.some(profile=>profile.id===selected)?selected:null;
      const library=id===latest.activeId?latest:{...latest,activeId:id};
      themeLibraryRef.current=library;
      appliedMode.current=next;
      // Tüm uygulamanın yeniden çizimi "transition" olarak işaretlenir: düğme ve dokunuş geri bildirimi takılmaz.
      startTransition(()=>{
        setThemeLibrary(library);
        setTheme(next);
      });
      saveSettings({theme:next,plusThemeLibrary:library});
    }
    if(next===appliedMode.current){apply();return;}
    const current={next,apply};
    transition.current=current;
    try{
      if(await AccessibilityInfo.isReduceMotionEnabled().catch(()=>false)){
        finishTransition(current);
        return;
      }
      if(transition.current!==current)return;
      // Geçiş görüntüsü yalnızca ~320 ms görünür: yarım boyutta, hafif JPEG yakalamak donmayı kısaltır.
      const captureW=Math.round(Dimensions.get('window').width*0.5);
      const uri=await captureRef(screen,{format:'jpg',quality:.7,width:captureW,result:'tmpfile'});
      if(transition.current!==current){releaseCapture(uri);return;}
      current.uri=uri;
      opacity.setValue(1);
      setSnapshot(uri);
    }catch{
      if(transition.current===current)finishTransition(current);
    }
  },[opacity]);
  changeThemeRef.current=changeTheme;

  function finishTransition(current){
    if(!current||transition.current!==current)return;
    transition.current=null;
    clearTimeout(current.loadTimeout);
    current.apply();
    setSnapshot(null);
    if(current.uri)releaseCapture(current.uri);
    const queued=pendingTheme.current;
    pendingTheme.current=null;
    if(queued)changeThemeRef.current?.(queued.nextMode,queued.activeId);
  }

  useEffect(()=>{
    const current=transition.current;
    if(!snapshot||current?.uri!==snapshot)return;
    current.loadTimeout=setTimeout(()=>finishTransition(current),800);
    return ()=>clearTimeout(current.loadTimeout);
  },[snapshot]);

  useEffect(()=>{
    const current=transition.current;
    if(!snapshot||!current||theme!==current.next)return;
    clearTimeout(current.loadTimeout);
    const frame=requestAnimationFrame(()=>{
      Animated.timing(opacity,{
        toValue:0,duration:320,easing:Easing.inOut(Easing.sin),useNativeDriver:true,isInteraction:false
      }).start(({finished})=>{if(finished)finishTransition(current);});
    });
    return ()=>cancelAnimationFrame(frame);
  },[snapshot,theme,opacity]);

  useEffect(()=>()=>{
    const current=transition.current;
    transition.current=null;
    clearTimeout(current?.loadTimeout);
    opacity.stopAnimation();
    if(current?.uri)releaseCapture(current.uri);
  },[opacity]);

  return <MotionProvider><ThemeProvider mode={theme} colors={colors}>
    <StatusBar barStyle={theme==='dark'?'light-content':'dark-content'}/>
    <View style={{flex:1,backgroundColor:colors.canvas}}>
      <View ref={screen} collapsable={false} style={{flex:1,backgroundColor:colors.canvas}}>
        <SafeAreaProvider>
          {privacyNoticeSeen?<MemoHome theme={theme} readerColors={readerColors} onChangeTheme={changeTheme} onPreviewSplash={previewSplash} setupCovered={showSplash}
            plus={plus} themeLibrary={themeLibrary} themeActions={themeActions}/>:<PrivacyWelcome onContinue={()=>{
              saveSettings({privacyNoticeVersion});
              setPrivacyNoticeSeen(true);
            }}/>}
        </SafeAreaProvider>
      </View>
      {snapshot&&<Animated.View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
        style={[StyleSheet.absoluteFill,{opacity}]}>
        <Image source={{uri:snapshot}} style={StyleSheet.absoluteFill} resizeMode="stretch" fadeDuration={0}
          onLoad={()=>{
            const current=transition.current;
            if(current?.uri!==snapshot)return;
            clearTimeout(current.loadTimeout);
            current.apply();
          }}
          onError={()=>finishTransition(transition.current)}/>
      </Animated.View>}
      {showSplash&&<SplashPortal onDone={()=>setShowSplash(false)}/>}
    </View>
  </ThemeProvider></MotionProvider>;
}
