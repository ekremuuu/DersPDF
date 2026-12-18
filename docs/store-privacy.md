# İlk mağaza başvurusu: gizlilik ve kullanım koşulları

`mobile/policies.json` uygulamadaki metnin kaynağıdır. Aşağıdaki yayıncı bilgilerini hem `node scripts/build-legal.cjs` komutunun hem EAS derlemesinin ortamına ekleyin. `docs/legal/privacy.html` ve `terms.html` dosyalarını herkese açık, oturum gerektirmeyen kalıcı HTTPS adreslerinde sunun. Yayıncı adı girilmediğinde uygulama ve web metinlerinde Ekrem Alıcı görünür. Yayıncı veya adres değişirse iki ortamda aynı değerleri kullanarak HTML dosyalarını yeniden üretin.

| Ortam değişkeni | Yayın değeri |
|---|---|
| `DERSPDF_PUBLISHER_NAME` | Veri sorumlusu ve DersPDF sağlayıcısının gerçek adı veya ticari unvanı |
| `DERSPDF_PUBLISHER_ADDRESS` | Yayıncının tebligat adresi |
| `DERSPDF_PRIVACY_URL` | Yayımlanan gizlilik ve KVKK metninin HTTPS adresi |
| `DERSPDF_TERMS_URL` | Yayımlanan kullanım şartlarının HTTPS adresi |

Uygulama aydınlatmayı ilk açılışta RevenueCat ve Expo güncelleme sorgusundan önce gösterir. **Devam et** yalnızca ekranı geçer. Uygulamayı ve iki canlı bağlantıyı mağazaya gönderilecek derlemede kontrol edin.

## Sürüm kontrolü

- Satışlar için DERSPDF_ENABLE_PLUS_SALES=true gerekir. Satışlar kapalıyken RevenueCat yalnızca kullanıcı satın alımlarını geri yüklemeyi seçerse başlar. Yayıncı bilgileri, iki HTTPS sayfası ve platforma ait RevenueCat anahtarı olmadan satış sunulmaz. Türkiye dağıtımını mağazalarda yapılandırın.
- Davet kodları, doğrulama yanıtı, ilerleme ve ödül bitişi SecureStore içindedir. Kod aktarımı sistem paylaşım menüsünden kullanıcı seçimiyle gerçekleşir. Telefon rehberi kullanılmaz. Sunucusuz kodlar tekil kişi doğrulaması sağlamaz.
- EAS rewarded-test profili yalnızca Google test birimlerini kullanır. Temiz kurulumda video açılmadan önceki trafiği, vazgeçmeyi, yarıda kapatmayı ve iki tamamlamada 24 saat ödülü doğrulayın. Gerçek reklam için ayrı olarak DERSPDF_ENABLE_REWARDED_ADS ve platformun uygulama ve reklam birimi kimlikleri gerekir.
- Yeni expo-crypto modülü için Android ve iOS uygulamalarını yeniden derleyin. Eski 1.1.0 çalışma ortamına bu güncellemeyi göndermeyin.

## Yayıncı tarafından kesinleştirilecek bilgiler

- Veri sorumlusunun mağazadaki **gerçek adı/ticari unvanı, tebligat adresi**, destek e-postası ve gerekiyorsa temsilcisini KVKK metnine ekleyin. Fiili saklama/silme sürelerini, hizmet sağlayıcı ülkelerini ve KVKK m.9 aktarım mekanizmalarını sözleşmelere göre doğrulayın. Aydınlatma metni açık rıza veya aktarım sözleşmesi değildir.
- **Apple:** App Store Connect → App Privacy alanına gizlilik URL’sini, abonelik açıklamasına kullanım şartları/EULA bağlantısını ekleyin. App Privacy cevaplarını aşağıdaki üretim yapılandırmasına göre doldurun; TestFlight’ta geri yükleme, iki metne erişim ve e-posta akışlarını kontrol edin.
- **Google Play:** App content → Privacy policy, Data safety, hedef kitle ve reklam beyanlarını doldurun. Bu sürüm DersPDF hesabı oluşturmuyor; ileride hesap eklenirse mağazaların hesap silme şartlarını uygulayın.
- **Türkiye Plus:** Satış öncesi aylık ve yıllık ürünlerin sözleşme modelini ve uygulanacak cayma/fesih/iade şartlarını hukuk incelemesiyle belirleyin. Her iki mağazada Türkiye test hesabıyla ön bilgilendirme, nihai ücret ve dönem, ödeme onayı, aboneliği yönetme/iptal ve geri yüklemeyi doğrulayın. Mevcut satış ekranı yalnızca düzenli fiyatlı otomatik yenilenen planları sunar. İlk sürümde deneme ve giriş teklifleri mağaza konsollarında kapalı tutulur.
- **Ödüllü video:** Varsayılan kapalı. Yayın hedef kitlesini beyan edin. Açmadan önce AdMob yapılandırmasını, çocuklara ilişkin mağaza kurallarını ve fiilî ağ trafiğini kontrol edin.

| Akış | Üretimde kontrol edilecek veri / alıcı |
|---|---|
| Yerel kitaplık ve arama | Cihazdan çıkmayan arşiv, not ve arama metinlerini sunucuda toplanıyor diye işaretlemeyin. Paylaşımda seçilen dosya ve gerçek aktarım sunucusunu ayrıca değerlendirin. |
| Destek / çökmeler | Kullanıcı gönderirse e-posta, mesaj veya tanılama özeti destek gelen kutusuna ulaşır. İsteğe bağlı olmasını genel bir beyan muafiyeti saymayın. |
| Plus ve video ödülü | Mağaza/RevenueCat satın alma geçmişi ve uygulama kullanıcı kimliği. Video ödülünün bitiş zamanı yerelde saklanır; DersPDF hesabı oluşturulmaz. |
| AdMob | Üretim SDK sürümü, reklam ve cihaz kimlikleri, IP, tanılama ve etkileşim; gerekiyorsa rıza, ATT, çocuk/aile politikaları ve reklam bildirme. Kişiselleştirilmemiş reklam tek başına “veri toplanmıyor” anlamına gelmez. |
| EAS Update | Expo, istekteki rastgele kurulum kimliğini ve IP adresini kaydediyor. İşletim sistemi ve güncelleme bilgileriyle birlikte varsa başarısız güncelleme kimlikleri ve son başlatma hatası gönderilebiliyor. Google Play'de cihaz/diğer kimlikler ve çökme kayıtları; Apple'da cihaz kimliği ve çökme verileri için Expo'nun beyan kılavuzunu esas alın. İlk aydınlatmadan sonra başlayan güncelleme kontrolü ile kullanıcının ayrıca seçtiği destek e-postasını ayrı değerlendirin. |

Expo ve RevenueCat'in genel veri işleme koşullarını, DersPDF’nin bu sağlayıcılarla yaptığı sözleşmeler ve fiilî aktarım düzeniyle karşılaştırın. KVKK m.9 için seçilen mekanizma ve varsa yapılan Kurum bildirimi yayın dosyasında yer almalı. [Expo beyan kılavuzu](https://docs.expo.dev/eas-update/store-privacy-declarations/) · [RevenueCat DPA](https://www.revenuecat.com/dpa) · [KVKK yurt dışına aktarım](https://www.kvkk.gov.tr/Icerik/2053/Yurtdisina-Aktarim)

Kaynaklar: [Apple App Privacy](https://developer.apple.com/app-store/app-privacy-details/), [App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/), [Google Play kullanıcı verileri](https://support.google.com/googleplay/android-developer/answer/10144311), [Data safety](https://support.google.com/googleplay/android-developer/answer/10787469), [6698 sayılı Kanun](https://www.mevzuat.gov.tr/mevzuatmetin/1.5.6698.pdf).
