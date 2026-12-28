---
title: Kloster AI Studio’yu indirin
description: Uygulama ilk kez nasıl açılır ve neye ihtiyacınız var.
---

{{#unpublished}}
## Neden henüz dosya yok

Kurulum dosyaları Windows, macOS ve Ubuntu’daki otomatik testlerimizde çalışıyor ama ilk sürüm çıkmadı. O zamana kadar lütfen başka bir siteden gelen Kloster kurulum dosyasına güvenmeyin. [Uygulamayı kaynak kodundan derleyebilirsiniz](/guides/build-from-source/).

{{/unpublished}}
{{#published}}
## İlk açılış

Dosyalar [projenin GitHub’daki sürümlerinden]({{repository}}/releases/latest) gelir. Lütfen başka bir siteden alınan Kloster kurulum dosyasını kullanmayın.

{{#windows-unsigned}}
### Windows

Kurulum dosyamızın henüz ücretli bir imzası yok, bu yüzden Windows onu kimin yaptığını bilemez. “Windows kişisel bilgisayarınızı korudu” iletisini gösterir. Dosyayı aşağıda anlatıldığı gibi denetleyin, sonra **Ek bilgi** ve **Yine de çalıştır** seçeneklerini seçin.

{{/windows-unsigned}}
{{#macos-unsigned}}
### macOS

Uygulamamız henüz Apple’a kayıtlı değil, bu yüzden macOS onu hemen açmaz.

1. `.dmg` dosyasını açın ve uygulamayı Uygulamalar klasörüne sürükleyin.
2. Uygulamayı bir kez açın. macOS onu denetleyemediğini söyler. İletiyi, uygulamayı çöp sepetine taşımadan kapatın.
3. **Sistem Ayarları**’nı, sonra **Gizlilik ve Güvenlik** bölümünü açın. Aşağı inin ve **Yine de Aç** seçeneğini seçin.

macOS yalnızca bir kez sorar.

{{/macos-unsigned}}
{{#linux}}
### Linux

Ubuntu ve Debian’da `.deb` dosyasını uygulama merkeziyle açın ya da terminalde kurun:

```bash
sudo apt install ./Kloster-AI-Studio-linux-x64.deb
```

AppImage, kurmadığınız tek bir dosyadır. Çalışmasına izin verin, sonra başlatın:

```bash
chmod +x Kloster-AI-Studio-linux-x64.AppImage
./Kloster-AI-Studio-linux-x64.AppImage
```

FUSE’un eksik olduğunu söylerse şöyle başlatın:

```bash
./Kloster-AI-Studio-linux-x64.AppImage --appimage-extract-and-run
```

Uygulamanın anahtar saklayabilmesi için GNOME Keyring gibi çalışan bir parola hizmeti gerekir.

{{/linux}}
## Dosyayı denetleyin

Her sürümün bir [SHA-256 sağlama toplamı]({{repository}}/releases/latest/download/SHA256SUMS) listesi vardır. Dosyanızın toplamı listedeyse dosya yayımladığımız haliyle gelmiştir. Toplamı şu komut gösterir:

| Sistem  | Komut                   |
| ------- | ----------------------- |
| Windows | `Get-FileHash <dosya>`  |
| macOS   | `shasum -a 256 <dosya>` |
| Linux   | `sha256sum <dosya>`     |

## Yeni sürümler

Yeni bir sürüm çıkınca uygulama size haber verir ve “Güncelleme ve yeniden başlatma” düğmesine bastığınızda onu kurar. Görevleriniz ve ayarlarınız kalır. `.deb` kendini güncelleyemez: yeni dosyayı eskisinin üzerine kurun.

{{/published}}
## Başka ne gerekir

- OpenAI, Anthropic, Google Gemini ya da OpenRouter’dan bir anahtar; ya da bilgisayarınızda bir modelle Ollama; ya da OpenAI API ile uyumlu bir sunucu. [Bir sağlayıcı nasıl bağlanır](/guides/connect-an-ai-provider/)
- Bilgisayarınızda bir proje klasörü. Uygulama uzaktaki klasörleri açmaz.

## Fiyatı

Uygulama ücretsizdir. Kendi anahtarınızla hesap gerekmez; kullandığınız kadarını yapay zekâ sağlayıcınız kendi fiyatlarıyla ücretlendirir.
