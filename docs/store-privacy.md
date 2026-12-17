# İlk mağaza başvurusu: gizlilik ve kullanım koşulları

`mobile/policies.json` uygulamadaki metnin kaynağıdır. Değişince `node scripts/build-legal.cjs` çalıştırın. `docs/legal/privacy.html` ve `terms.html` dosyalarını herkese açık, oturum gerektirmeyen kalıcı HTTPS adreslerinde sunun. GitHub depo dosyası bağlantısını veya doğrulanmamış bir Pages adresini mağazaya vermeyin.

## Yayıncı tarafından kesinleştirilecek bilgiler

- Veri sorumlusunun mağazadaki **gerçek adı/ticari unvanı, tebligat adresi**, destek e-postası ve gerekiyorsa temsilcisini KVKK metnine ekleyin. Fiili saklama/silme sürelerini, hizmet sağlayıcı ülkelerini ve KVKK m.9 aktarım mekanizmalarını sözleşmelere göre doğrulayın. Aydınlatma metni açık rıza veya aktarım sözleşmesi değildir.
- **Apple:** App Store Connect → App Privacy alanına gizlilik URL’sini, abonelik açıklamasına kullanım şartları/EULA bağlantısını ekleyin. App Privacy cevaplarını aşağıdaki üretim yapılandırmasına göre doldurun; TestFlight’ta geri yükleme, iki metne erişim ve e-posta akışlarını kontrol edin.
- **Google Play:** App content → Privacy policy, Data safety, hedef kitle ve reklam beyanlarını doldurun. Hesap oluşturma sunuluyorsa mağazaya çalışan bir web hesap silme yolu sağlayın. Her iki platformda uygulama içinde hesap silme akışını doğrulamadan ödül hesabıyla yayına çıkmayın. Salt destek e-postası sunmak Apple’ın uygulama içi hesap silme şartını tek başına karşılamaz.

| Akış | Üretimde kontrol edilecek veri / alıcı |
|---|---|
| Yerel kitaplık ve arama | Cihazdan çıkmayan arşiv, not ve arama metinlerini sunucuda toplanıyor diye işaretlemeyin. Paylaşımda seçilen dosya ve gerçek aktarım sunucusunu ayrıca değerlendirin. |
| Destek / çökmeler | Kullanıcı gönderirse e-posta, mesaj veya tanılama özeti destek gelen kutusuna ulaşır. İsteğe bağlı olmasını genel bir beyan muafiyeti saymayın. |
| Plus ve ödül hesabı | Supabase e-posta/doğrulama; servis kullanıcı kimliği, davet ve ödül geçmişi; mağaza/RevenueCat satın alma geçmişi, uygulama kullanıcı kimliği. |
| AdMob | Üretim SDK sürümü, reklam ve cihaz kimlikleri, IP, tanılama ve etkileşim; gerekiyorsa rıza, ATT, çocuk/aile politikaları ve reklam bildirme. Kişiselleştirilmemiş reklam tek başına “veri toplanmıyor” anlamına gelmez. |
| EAS Update | Güncelleme kontrolü, platform/sürüm ve bağlantı verileri. Yeni onay davranışı native **1.1.0** derlemesinden itibaren geçerlidir. |

Kaynaklar: [Apple App Privacy](https://developer.apple.com/app-store/app-privacy-details/), [App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/), [Google Play kullanıcı verileri](https://support.google.com/googleplay/android-developer/answer/10144311), [Data safety](https://support.google.com/googleplay/android-developer/answer/10787469), [6698 sayılı Kanun](https://www.mevzuat.gov.tr/mevzuatmetin/1.5.6698.pdf).
