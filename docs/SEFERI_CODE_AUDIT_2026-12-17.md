# SEFERÎ — Kod ve test denetimi (2026-12-17)

Denetlenen dal: `diagnostic/full-quality-audit`
Denetlenen commit: `ce2ad16f2dd0639df89527c29b03180dc3436d3b`
Üretim dalı: `master` (değiştirilmedi)

## Otomatik kontroller

Güncel commit için GitHub Actions çalışmaları `49995464941` ve `49995470732` şu aşamaları başarıyla tamamladı:
- Bağımlılık kurulumu ve Expo SDK hizalaması
- TypeScript: `npx tsc --noEmit`
- ESLint: 0 hata; son tamamlanmış önceki committe 29 uyarı raporlandı
- Expo Doctor: 20/20
- Android JavaScript export/bundle
- Android prebuild ve manifest hazırlığı

Her iki güncel çalışma APK/Gradle derleme adımında `in_progress` olarak kaldı; bu denetim anında tamamlanma sonucu veya artifact doğrulanamadı. Önceki commit `8722755e` için APK derlemesi başarılıydı; bu, güncel commitin APK doğrulaması sayılmaz.

Ayrıca `package.json`, `firebase.json`, `firestore.indexes.json`, `app.json` ve `eas.json` JSON ayrıştırma kontrolünden geçti.

## Kaynak kod incelemesi

İncelenen temel alanlar: Firebase başlangıcı ve Auth, FleetProvider, AppShell ve alt gezinme, Reports/Fuel, Maintenance, Documents, Route Assistant/AI client, Live Monitor/GPS servisleri, Firestore/Storage kuralları ve indeksler.

- Yakıt: Yönetici rapor ekranında dolum kaydı formu ve gerçek dolum maliyetlerini sefer tahminlerinden ayrı gösteren hesaplama mevcut. Servis ve Firestore kuralları şirket/araç/sürücü kapsamı doğruluyor. Sürücü için ayrı yakıt giriş ekranı bulunmuyor.
- Bakım: Sürücü arıza bildirimi ve yönetici durum akışı mevcut. Hatırlatma zamanlayıcısı, bakım maliyeti/servis sağlayıcı geçmişi tamamlanmış değil.
- Şirket paneli: filo, atanmış sefer ve yaklaşan bakım/belge KPI'ları mevcut; gelişmiş trend ve istisna analizleri yok.
- Evrak: listeleme ve indirme ekranı ile yükleme servisi mevcut; ekranda dosya seçici/yükleme düğmesi yok ve yükleme servisi arayüzden çağrılmıyor. Bu özellik uçtan uca kullanıma hazır değil.
- Yol asistanı: Google Maps'e güzergâh aktarımı var; SEFERÎ canlı trafik, rota alternatifleri veya doğrulanmış ETA üretmiyor.
- AI: Firebase ID token ile korumalı sunucu proxy istemcisi var. `EXPO_PUBLIC_SEFERI_ASSISTANT_URL` yapılandırılmadıkça yanıt vermez; sunucu, token doğrulama, rol/şirket veri kapsamı ve rate limit henüz sağlanmış değil.
- GPS: arka plan konum servisi kodda mevcut; gerçek cihazda izinler, görev sürekliliği, pil etkisi ve şirket yöneticisine canlı aktarım uçtan uca test edilmedi. Harita görünümü özel çizilmiş görsel katmandır; harita sağlayıcısından gerçek yol tabanı olarak sunulmamalı.
- Firestore/Storage: yeni kurallar kaynakta mevcut ve erişim kapsamı incelendi; canlıya dağıtılmadı. İlk denetimde Emulator test altyapısı yoktu. 17 Aralık'ta yerel Emulator yapılandırması ve CI güvenlik testi eklendi; sonuçlar aşağıdaki güncel doğrulama bölümünde raporlanır.

## Test kapsamı dışı / cihaz gerektiren

- Gerçek Android cihazda uygulama açılışı, giriş/kayıt/çıkış ve rol bazlı ekranlar
- Firestore ve Storage Emulator yetki testleri
- Yakıt/bakım CRUD işlemlerinin Firebase üzerinde uçtan uca doğrulanması
- Evrak dosyası seçme, yükleme, yetkisiz erişim reddi ve indirme
- Arka plan GPS, bildirim teslimi ve yeniden başlatma davranışı
- Gerçek AI endpoint ve harita sağlayıcısı entegrasyonu

Bu kontroller tamamlanmadan sürümün üretime hazır olduğu söylenemez.

## Koruma durumu

- PR #2 açık ve taslak.
- `master` değiştirilmedi ve PR birleştirilmedi.
- Firestore/Storage kuralları canlıya dağıtılmadı.
- Hiçbir test için gerçek kullanıcı verisi değiştirilmedi.

## 17 Aralık — Firebase güvenlik testi altyapısı

- `firebase.json` içine Firestore (8080) ve Storage (9199) Emulator portları eklendi; Emulator UI kapalıdır.
- `tests/firebase-rules.test.mjs` eklendi. Testler yalnızca sentetik `demo-seferi-rules` projesini kullanır; gerçek Firebase projesine bağlanmaz.
- Kapsam: kullanıcının kendi profilini okuması, başka kullanıcının profilini okuyamaması, şirketler arası Firestore erişim sınırı, yönetici belge yükleme izni, sürücünün belge yükleyememesi, sürücünün yalnızca paylaşılmış/tamamlanmış belgeyi okuyabilmesi.
- GitHub Actions içine bağımsız `Firebase Emulator Security Tests` işi eklendi. Test araçları CI içinde geçici kurulur; uygulamanın üretim bağımlılık listesi ve lockfile değiştirilmez.
- Bu altyapı canlı Firestore/Storage kurallarını dağıtmaz ve gerçek kullanıcı verisine erişmez.

**Doğrulama durumu:** Test dosyası ve CI işi eklendi. GitHub Actions sonucu tamamlanmadan testlerin geçtiği iddia edilmez. Bu beş test, tüm Firestore/Storage kurallarının kapsamlı güvenlik denetimi yerine başlangıç regresyon setidir; yeni kural/özellikler için kapsam genişletilmelidir.
