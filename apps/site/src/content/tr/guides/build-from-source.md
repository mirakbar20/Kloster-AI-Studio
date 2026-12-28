---
title: Kloster AI Studio’yu kaynak koddan derleyin
description: Windows, Linux ve macOS’ta gereken araçlar, dört komut ve sık görülen sorunların çözümleri.
---

{{#published}}
Çoğu insanın bu sayfaya ihtiyacı yoktur: onun yerine [kurulum dosyasını indirin](/download/). Önce kodu okumak ya da değiştirmek istiyorsanız uygulamayı kendiniz derleyin.

{{/published}}
{{#unpublished}}
Henüz herkese açık bir kurulum dosyası yok. Çıkana kadar uygulamayı kendiniz derleyebilirsiniz.

{{/unpublished}}
Dört komut yeter. İlk derleme yavaştır, çünkü uygulamanın yerel bölümünü de derler.

## Neler denendi

| Sistem           | Durum                                                                     |
| ---------------- | ------------------------------------------------------------------------- |
| Windows 10 ve 11 | Derlendi, kuruldu ve kullanıldı                                           |
| Ubuntu           | Otomatik testlerimiz kurdu, başlattı ve kaldırdı                          |
| macOS            | Otomatik testlerimiz kurdu, başlattı ve kaldırdı: Intel çipli macOS 15, Apple çipli macOS 26 |

## Araçları kurun

Her sistemde şunlar gerekir:

- **Node.js** 20.19 ya da daha yenisi. Biz 24 sürümünü kullanıyoruz.
- **pnpm** 12. `corepack enable` çalıştırın; Node.js’inizde Corepack yoksa `npm install -g pnpm@12` kullanın.
- **Rust**, güncel kararlı sürüm, [rustup.rs](https://rustup.rs/) adresinden.
- **Git**.

**Windows’ta** ayrıca “C++ ile masaüstü geliştirme” bileşeniyle Visual Studio Build Tools 2022’yi ve güncel bir Windows SDK’yı kurun. WebView2, Windows 11’in zaten bir parçasıdır.

**Ubuntu ya da Debian’da** sistem kitaplıklarını kurun:

```bash
sudo apt-get install -y libwebkit2gtk-4.1-dev libayatana-appindicator3-dev librsvg2-dev libdbus-1-dev
```

Diğer sistemler için [Tauri’nin ön koşullar listesini](https://tauri.app/start/prerequisites/) izleyin.

## Derleyip başlatın

```bash
git clone https://github.com/mirakbar20/Kloster-AI-Studio.git
cd Kloster-AI-Studio
pnpm install
pnpm tauri dev
```

Uygulama kendi penceresinde açılır. `tauri` olmadan `pnpm dev`, onun yerine tarayıcıda bir önizleme açar. Önizleme arayüzü gösterir, ama proje açamaz ve görev gönderemez.

## Kendiniz için kurulum dosyası yapın

Bu, üzerinde bulunduğunuz sistemin kurulum dosyalarını oluşturur:

```bash
pnpm --filter @kloster/desktop tauri build
```

Onları `apps/desktop/src-tauri/target/release/bundle/` içinde bulursunuz: Windows’ta bir kurulum dosyası, macOS’ta bir `.dmg`, Linux’ta bir AppImage ve bir `.deb`. Kurulum dosyasını çalıştırdığınızda Windows, imzalı olmadığı için bir SmartScreen uyarısı gösterir. Kendi derlediğiniz bir dosyada bu beklenir. Başkasının gönderdiği bir dosyada aynı uyarıyı geçmeyin.

Kendi derlediğiniz kopya yeni sürüm aramaz. Güncellemek için yeni kaynak kodu alıp yeniden derleyin.

## İlk başlatma

1. **Bir proje klasörü seçin.** Tüm kullanıcı klasörünüzü değil, tek bir projeyi seçin. Dosya araçları onun içindeki her şeye ulaşabilir, dışındaki hiçbir şeye ulaşamaz.
2. **Bir model bağlayın.** Adımları [Kendi yapay zekâ sağlayıcınızı bağlayın](/guides/connect-an-ai-provider/) rehberi anlatır.
3. **İlk görevinizi yazın.** Soru modunda bir soruyla başlayın.

## Sık görülen sorunlar

**“Port 1420 is already in use.”** Başka bir kopya hâlâ çalışıyor. Penceresini kapatın ya da terminaldeki sürecini sonlandırın.

**Windows’ta “link.exe not found”.** Build Tools’ta C++ bileşeni eksik. Onu Visual Studio Installer’da ekleyin ve yeni bir terminal açın.

**Linux’ta “webkit2gtk” içeren bir kitaplık eksik.** Yukarıdaki paketler kurulu değil ya da dağıtımınız 4.1 sürümü için çok eski.

**Disk dolu.** Rust derleme klasörü birkaç gigabayta kadar büyür. `apps/desktop/src-tauri/target` klasörünü istediğiniz zaman silebilirsiniz. Sonraki derleme onu yeniden oluşturur.

**Uygulama açılıp hemen kapanıyor.** Aynı anda yalnızca bir kopya çalışabilir. Zaten açık olan bir pencere arayın.

Başka bir şey ters giderse sisteminizi, komutu ve çıktının son satırlarını yazarak [bir kayıt açın](https://github.com/mirakbar20/Kloster-AI-Studio/issues). Önce metinden kişisel verileri çıkarın.
