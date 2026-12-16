# Pusula 3.5 — Android APK Derleme Rehberi

Bu paket, **CoinMarketCap tarzı canlı piyasalar + TradingView tarzı teknik analiz** özelliklerini birleştiren **Pusula 3.5** uygulamasının tam Android Studio / Gradle projesini içerir.

## Kullanılan Ücretsiz (Anahtarsız) Canlı API'ler
- **CoinGecko Public API:** İlk 25 kripto para, piyasa değeri, 24s hacim, 1s/24s/7g değişim, 7 günlük mini grafikler ve küresel piyasa istatistikleri.
- **Binance Public REST API:** Canlı mum grafikleri (`1d`–`1H`) ve 24s anlık fiyatlar.
- **Alternative.me API:** Canlı Korku & Açgözlülük Endeksi (0–100).
- **Open ER-API:** Canlı `USD/TRY` ve `EUR/TRY` döviz kurları (tüm kripto fiyatlarını tek tıkla ₺ olarak görme).

## Yöntem 1: Android Studio Kurmadan 2 Dakikada APK Alma (GitHub Actions)
1. GitHub'da ücretsiz yeni bir depo (repository) oluşturun.
2. Bu ZIP içindeki tüm dosyaları depoya yükleyin (`.github/workflows/build-apk.yml` dahil).
3. GitHub'da **Actions** sekmesine tıklayın ve **Pusula Android APK Derle** iş akışının bitmesini bekleyin (~2 dk).
4. İş akışı tamamlanınca alt kısımdaki **Artifacts → Pusula-3.5-APK** bağlantısından `app-debug.apk` dosyasını indirip telefonunuza kurun.

## Yöntem 2: Android Studio ile Derleme
1. ZIP dosyasını bir klasöre çıkarın ve Android Studio'da **Open** diyerek bu klasörü açın.
2. Gradle senkronizasyonu tamamlandıktan sonra üst menüden **Build → Build Bundle(s) / APK(s) → Build APK(s)** seçeneğine tıklayın.
3. Oluşan APK dosyasını `app/build/outputs/apk/debug/app-debug.apk` yolundan telefonunuza aktarın.
