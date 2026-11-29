# Escape Studio

Türkçe, tarayıcıda çalışan dikey fizik videosu stüdyosu. Müzik, fizik hesapları ve kodlama cihazda kalır.

## Kullanım

Chrome veya Edge ile açın. Bir müzik dosyasını yükleme alanına bırakın ve **Video oluştur** düğmesine basın. Doğrulama bittiğinde **MP4 indir** düğmesi açılır. Otomatik mod 2.000 halka, 60 saniye hedef, 1080 × 1920 ve 60 FPS ile başlar. Gerçek süre son halkanın geçilmesine bağlıdır. Profesyonel moddan tohum, fizik, filtre, kamera ve toplu üretim ayarları değiştirilebilir. Müzik ve video içeren proje kaydı isteğe bağlıdır.

## Kurulum ve doğrulama

Node.js 22.13+ veya 24 LTS ve npm kullanın. Dosyaları doğrudan açmak yerine localhost veya HTTPS üzerinden çalıştırın.

```sh
npm ci
npm run dev
npm run typecheck
npm run lint
npm test
npm run build
npm run test:e2e
npm start
```

Geliştirme sunucusu varsayılan olarak 3000 portunu kullanır. Playwright kurulu Google Chrome ile production build'i 3217 portunda sınar. Edge için STUDIO_BROWSER=msedge seçilebilir. Tarayıcı testi kendi telifsiz WAV örneğini oluşturur. STUDIO_TEST_MP3 ve STUDIO_TEST_OUTPUT ortam değişkenleri gerçek MP3 girişini ve indirilen videonun kaydedileceği yolu seçer.

## Mimari

- Next.js App Router, React, TypeScript, Tailwind CSS, shadcn/ui Input ve Lucide.
- Worker içinde sabit adımlı dairesel çarpışma hesabı, dönen yay uçları için sürekli temas araması, deterministik geçit planlaması ve bağımsız fizik doğrulaması. Sayaç tam geçiş olaylarını kullanır. Başarısız simülasyon dışa aktarılmaz.
- WebGL2 instanced çizim ve Canvas 2D geri dönüşü. Ön izleme ve kare kare dışa aktarma aynı sahneyi örnekler.
- Web Audio ve OfflineAudioContext aynı filtre, reverb, stereo ve gain otomasyonunu kullanır. WebCodecs ve Mediabunny, AVC ve AAC kanallarını MP4 içinde birleştirir. AAC için gerektiğinde yerel WASM kodlayıcısı kullanılır.
- IndexedDB proje kitaplığı, JSON aktarımı ve sıralı toplu çıktı için ZIP.

## Yayın

Vercel'de GitHub deposunu içe aktarın, framework olarak Next.js ve build komutu olarak npm run build seçin. Ortam değişkeni veya kalıcı sunucu gerekmez. Önce preview dağıtımını sınayın, ardından production'a yükseltin.

## Sınırlar

H.264 desteği çalışma zamanında denetlenir. Bellek ve kodlayıcı kapasitesi özellikle 4K ve uzun toplu render'ları sınırlar. Video kareleri sırayla kodlanır ancak tamamlanan sıkıştırılmış dosyalar, ZIP ve çevrimdışı PCM ses bellekte tutulur. Hedef bitrate cihazın gerçek ortalamasından farklı olabilir. Müzik formatlarının çözülebilmesi tarayıcıya bağlıdır. En parlak kapak modu zaman çizelgesinden 91 örneği karşılaştırır. Sistem BPM ve vuruşları tahmin eder. Kullanıcı yalnızca yayın hakkına sahip olduğu müzikleri kullanmalıdır.
