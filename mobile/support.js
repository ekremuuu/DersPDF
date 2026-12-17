import {Alert, Linking} from 'react-native';

export const SUPPORT='aliciekrem007@gmail.com';
export async function composeSupport(subject,body){
  try{
    await Linking.openURL(`mailto:${SUPPORT}?subject=${encodeURIComponent('DersPDF · '+subject)}&body=${encodeURIComponent(body)}`);
    return true;
  }catch{
    Alert.alert('E-posta açılamadı',`Cihazında bir e-posta uygulaması ayarla veya ${SUPPORT} adresine yaz. Mesaj gönderilmedi.`);
    return false;
  }
}
