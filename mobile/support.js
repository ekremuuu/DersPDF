import {ActionSheetIOS, Alert, Linking, Platform, Share} from 'react-native';

export const SUPPORT='aliciekrem007@gmail.com';

function mailtoUrl(subject,body){
  return `mailto:${SUPPORT}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

async function openMail(subject,body){
  try{
    await Linking.openURL(mailtoUrl(subject,body));
    return true;
  }catch{
    Alert.alert('E-posta açılamadı',`Cihazında varsayılan e-posta uygulaması bulunamadı. Diğer uygulamalarla paylaşabilir veya ${SUPPORT} adresine yazabilirsin.`);
    return false;
  }
}

async function shareText(subject,body){
  try{
    const result=await Share.share(
      {title:subject,message:`Alıcı: ${SUPPORT}\nKonu: ${subject}\n\n${body}`},
      {subject,dialogTitle:'Gönderim uygulamasını seç'},
    );
    return result?.action!==Share.dismissedAction;
  }catch{
    Alert.alert('Paylaşım açılamadı',`Mesaj gönderilemedi. ${SUPPORT} adresine doğrudan yazabilirsin.`);
    return false;
  }
}

function chooseMethod(){
  if(Platform.OS==='ios'){
    return new Promise(resolve=>{
      ActionSheetIOS.showActionSheetWithOptions(
        {
          title:'Nasıl göndermek istersin?',
          message:`Alıcı: ${SUPPORT}`,
          options:['Vazgeç','Varsayılan e-posta uygulaması','Diğer uygulamalarla paylaş'],
          cancelButtonIndex:0,
        },
        index=>resolve(index===1?'mail':index===2?'share':null),
      );
    });
  }
  return new Promise(resolve=>{
    Alert.alert('Nasıl göndermek istersin?',`Alıcı: ${SUPPORT}`,[
      {text:'Varsayılan e-posta',onPress:()=>resolve('mail')},
      {text:'Diğer uygulamalarla paylaş',onPress:()=>resolve('share')},
      {text:'Vazgeç',style:'cancel',onPress:()=>resolve(null)},
    ]);
  });
}

export async function composeSupport(kind,body){
  const subject=`DersPDF · ${kind}`;
  const method=await chooseMethod();
  if(method==='mail')return openMail(subject,body);
  if(method==='share')return shareText(subject,body);
  return false;
}
