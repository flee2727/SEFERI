# SEFERÎ AI Assistant Worker

Bu servis Cloudflare Workers Free + Workers AI ücretsiz günlük kotasıyla çalışacak şekilde hazırlanmıştır. Firebase istemcisinin API anahtarını veya model sırrını uygulamaya koymaz.

## Güvenlik

- Firebase ID token Google Secure Token JWKS ile RS256 doğrulanır.
- E-posta doğrulaması ve aktif şirket profili zorunludur.
- Kullanıcının Firebase ID token'ı Firestore REST çağrılarında tekrar kullanılır; Firestore kuralları veri kapsamını uygular.
- Sürücü sorgusu `companyCode + driverId`, yönetici sorgusu `companyCode` ile sınırlandırılır.
- En fazla 10 yetkili sefer kaydı AI bağlamına alınır; hassas belge ve tam GPS koordinatı gönderilmez.
- Kullanıcı başına dakikada 12 istek sınırı bulunur.
- AI model yanıtı öneridir; veri yoksa modelin kayıt uydurmaması sistem talimatıyla belirtilir.

## Yayınlama

1. Cloudflare hesabında Workers Free ve Workers AI erişimini etkinleştir.
2. Bu klasörde terminal açıp `npx wrangler login` çalıştır.
3. `npx wrangler deploy` ile Worker'ı yayınla.
4. Oluşan `https://seferi-ai.<hesap-alt-alani>.workers.dev` adresini Expo derleme ortamında `EXPO_PUBLIC_SEFERI_ASSISTANT_URL` olarak tanımla.
5. Yeni APK'yı yeniden oluştur.

## Ücretsiz kullanım sınırı

Workers AI ücretsiz planda günlük 10.000 Neuron tahsisi sunar. Günlük tahsis aşılırsa ücretsiz planda yeni model istekleri günlük sıfırlanmaya kadar başarısız olur; bu yapı ücretli modele otomatik geçiş yapmaz. Model ve kota değişiklikleri Cloudflare tarafından değiştirilebilir.

## Sınırlamalar

Bu Worker'ın kaynak kodu hazırdır; Cloudflare hesabına giriş ve yayınlama bu depodan otomatik yapılamaz. Worker yayınlanmadan ve gerçek URL Expo ortamına eklenmeden mobil uygulama AI yanıtı vermez. Canlı Firebase kuralları değiştirilmez.
