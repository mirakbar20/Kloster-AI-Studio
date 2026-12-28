---
title: Yapay zekâ çalıştırmadan önce komutu denetleyin
description: Önerilen bir komut nasıl okunur, program içindeki program nasıl fark edilir ve gizli karakterler nasıl bulunur.
---

Bir yapay zekâ asistanı komut çalıştırmak istediğinde, dosya değişikliğine göre daha fazlasını ister. Dosya değişikliği satır satır okunabilir ve geri alınabilir. Komut ise ağınıza, diğer klasörlerinize ve hesaplarınıza ulaşabilir; yaptıklarının bir kısmı geri alınamaz. Evet demeden önce bir komut şöyle okunur.

## Önce programı, sonra argümanları okuyun

İlk sözcük, ne kadar güç verdiğinizi söyler. Üç grup işe yarar:

- **Yalnızca bakar.** `git status`, `git diff` ve `git log` proje hakkında bilgi yazdırır.
- **Projenizin kodunu çalıştırır.** `pnpm test`, `cargo build` ve `npm run lint` olağan isteklerdir, ama projenin betiklerinde ne varsa onu çalıştırırlar. O betikleri siz yazmadıysanız onaylamadan önce `package.json` dosyasını açıp betiği okuyun.
- **Dışarı ulaşır.** `curl`, `docker`, `aws`, `git push` ve paket kuran her şey başka bilgisayarlarla konuşur ya da sistemi değiştirir.

Son gruptaki bir komut için tek cümleyle söyleyebileceğiniz bir neden gerekir. Neden “asistan istedi” ise bu yetmez.

## Komut içindeki komuta dikkat edin

Tehlikeli bölüm çoğu zaman ilk sözcük değildir. `env`, `xargs`, `time` ve `sudo`, satırın ilerisinde adı geçen başka bir programı başlatır. `-c` ve `-e` gibi seçenekler koca bir programı metin olarak geçirir:

```text
python3 -c "import urllib.request; ..."
```

`-c` ya da `-e` sonrasındaki metni, tamamını okumanız gereken bir betik sayın. Uzunsa onu dosya olarak isteyin. Bir dosya fark olarak incelenebilir ve geçmişinizde kalır.

## Gizlenen karakterleri arayın

Metin, göremediğiniz karakterler içerebilir: komutun geri kalanını gözden uzaklaştıran satır sonları, uzun boşluk dizileri, sıfır genişlikli karakterler ve okuma yönünü çeviren işaretler. Bu, zararlı bir komutu zararsız göstermek için bilinen bir hiledir.

İki alışkanlık yardımcı olur. Bir web sayfasından kopyaladığınız hiçbir şeyi önce düz bir metin düzenleyicide okumadan terminale yapıştırmayın. Onayınızı isterken komutu “…” ile kısaltan araçlara da dikkat edin, çünkü sürpriz tam satırın sonunda olur.

## Nerede çalıştığını ve ne zaman durduğunu denetleyin

Projenizde güvenli olan bir komut, bir üst klasörde felaket olabilir, bu yüzden çalışma klasörünü denetleyin. Sonra komutun nasıl bittiğini sorun. Geliştirme sunucusu hiç bitmez, bu yüzden sonuç bekleyen bir asistan için kötü bir seçimdir. Onun yerine bir test ya da derleme isteyin.

## Kloster’da bu nasıl işler

Asistan yalnızca komut önerebilir. Ardından uygulama şunları yapar:

- Programı ve her argümanı eksiksiz, her satırda bir tane olacak şekilde gösterir. Hiçbir şey kısaltılmaz. Gizli karakterler `[U+200B]` ya da `[40 spaces]` gibi görünür işaretlerle gösterilir.
- Düşük, orta ya da yüksek risk etiketi verir. Düşük, yalnızca okuyan komutların kısa bir listesidir. Etiket bir öneridir, koruma değildir.
- `bash` ve `cmd` gibi kabukları doğrudan program olarak reddeder; `env` ya da `xargs` ile başlatıldıklarında da.
- Onayladığınızda işletim sisteminiz aynı komutla ikinci bir pencere gösterir. Uygulamanın içindeki sayfa o düğmeye sizin yerinize basamaz. Bu pencereyi ve onayınızı yalnızca [Otomatik pilot](/guides/ask-edit-or-agent/) atlar; onu da bir görev için siz açar ve riski kabul edersiniz.
- Onaydan sonra henüz hiçbir şey çalışmamıştır. **Komutu çalıştır** onu başlatır ve komut en geç iki dakika sonra durur.

## Onayın size vermediği şey

Komutlar **yalıtılmış değildir**. Onaylanan komut sizin kullanıcı hesabınızla çalışır, yani proje dışındaki dosyaları okuyabilir ve ağı kullanabilir. Uygulama önce ortam değişkenlerinin çoğunu kaldırır, bu da birçok jetonu ulaşılmaz kılar, ama programın çevresine duvar örmez.

Komutu kendiniz yazmayacaksanız reddedin. Güvenmediğiniz bir şeyi çalıştırmanız gerekiyorsa içinde değer verdiğiniz hiçbir şey olmayan bir sanal makine ya da kapsayıcı kullanın.
