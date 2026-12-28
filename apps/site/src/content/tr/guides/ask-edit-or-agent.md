---
title: Soru, Düzenle ve Ajan arasında seçim yapın
description: Model her modda neyi görebilir, ne önerebilir ve görevinize hangisi uyar.
---

Kloster AI Studio’da bir modelle çalışmanın üç yolu vardır. Bunlar, modelin neyi görebildiği ve ne önerebildiği bakımından ayrılır. Üçünde de, otomatik pilotu açmadıkça, siz başka bir karar verene kadar dosyalarınız olduğu gibi kalır.

## Soru: kod hakkında sorular

Soru bir sohbettir. Model iletilerinizi ve eklediğiniz dosyaları görür, metinle yanıt verir. Projenizde arama yapamaz, dosya değiştiremez ve komut öneremez.

Şunlar için kullanın:

- bir işlevi ya da hata iletisini anlamak
- bir sorunu çözmenin iki yolunu karşılaştırmak
- yazdığınız kod hakkında ikinci bir görüş almak

Projeden her biri en çok 32 KB olan en çok dört metin dosyası ekleyebilirsiniz. Model, eklediğiniz andaki kopyayı alır. Dosyayı sonra düzenlerseniz yeniden ekleyin. Düzenle ve Ajan modlarında ek bir işarettir: model adı alır ve dosyayı kendisi okur.

3 MB’ye kadar PNG, JPEG ya da WebP biçiminde bir resim de ekleyebilir veya `Ctrl+V` ile yapıştırabilirsiniz (Mac’te `Cmd+V`). Model tüm modlarda resmin kendisini alır. Her model resim göremez. Sağlayıcı sizinkinin göremediğini bildirirse uygulama sizi uyarır.

## Düzenle: belirli tek bir değişiklik

Düzenle modunda model çevreye de bakabilir. Proje klasöründeki dosyaları listeleyebilir, arayabilir ve dosyaların bölümlerini okuyabilir. Sonra değişiklikler önerir; test çalıştırmak gibi bir komut da önerebilir.

Bu modda bir çalışma kısadır: modelle en çok on tur ve 40 araç çağrısı. Tek cümleyle anlatabileceğiniz işlere uyar:

- “Siparişler sayfasına yükleniyor durumu ekle.”
- “Bu seçeneğin adını değiştir ve kullanıldığı her yeri güncelle.”

## Ajan: birkaç adımlı iş

Ajan modunda aynı araçlar ve daha geniş bir alan vardır: en çok 25 tur ve 100 araç çağrısı. Model, sohbette **Detaylar** altında okuyabileceğiniz kısa bir planla başlar.

Modelin başlamadan önce bir şeyi öğrenmesi gerekiyorsa bunu kullanın:

- “Bu testin Windows’ta neden başarısız olduğunu bul ve düzelt.”
- “Tarih yardımcılarını tek dosyaya taşı ve tüm içe aktarmalar çalışmaya devam etsin.”

## MCP sunucuları ve beceriler

Düzenle ve Ajan modlarında modele daha fazla olanak verebilirsiniz. İkisi de **Ayarlar**’dadır ve başlangıçta boştur.

- **MCP sunucusu** ek araçlar sunar, örneğin tarayıcı, veritabanı ya da GitHub için. Her işlem, komut gibi onayınızı bekler. Kloster bir sunucunun yaptığını geri alamaz.
- **Beceri**, kod inceleme gibi tek bir iş türü için yönergedir. Model onu göreve uyduğunda okur. Kendiniz yazabilir ya da içinde `SKILL.md` olan bir klasör ekleyebilirsiniz.

## Web sayfaları

Düzenle ve Ajan modlarında model, örneğin belgeler gibi herkese açık bir sayfayı okumak isteyebilir. Önce adresin tamamını görür ve onu bir komut gibi onaylarsınız. Uygulama sonra sayfayı oturumlarınız olmadan açar ve metnini modele verir. Kendi ağınızdaki adresler reddedilir. Model web’de kendi başına arama yapamaz. Bunun için bir MCP sunucusu ekleyin.

## Projenizin kuralları

İşin nasıl yapılmasını istediğinizi projenin ana klasöründeki `AGENTS.md` ya da `CLAUDE.md` dosyasına yazın, örneğin testlerin nasıl çalıştırılacağını. Uygulama onu üç modda da modele verir. İki dosya da varsa `AGENTS.md` kullanılır. Kurallar onayınızı ortadan kaldıramaz.

## Hangisini seçmeli

| İstediğiniz                                          | Mod     |
| ---------------------------------------------------- | ------- |
| Bir şeyi anlamak                                     | Soru    |
| Bir şeyi değiştirmek ve yerini biliyorsunuz          | Düzenle |
| Bir şeyi değiştirmek, ama modelin önce bakması gerek | Ajan    |

Emin değilseniz Soru ile başlayın. En az jetonu o kullanır ve yanıt çoğu zaman diğer ikisi için görevi nasıl yazacağınızı söyler.

## Gönderdiğinizde ne olur

Soru modunda yanıt sözcük sözcük görünür ve onu istediğiniz an durdurabilirsiniz. Durdurulan ya da başarısız olan yanıtta **Tekrar dene** düğmesi vardır. Uzunluk sınırına ulaşan yanıt bunu söyler ve **Yanıtı devam ettir** düğmesini gösterir.

Düzenle ve Ajan modlarında çalışma sohbette görünür. Bir karar gerektiğinde önerilen her dosyanın ve komutun olduğu bir liste görürsünüz. Her biri iki adım ister: onaylarsınız, sonra işi **Dosyaya yazın** ya da **Komutu çalıştır** yapar. Karar verilecek bir şey kalmayınca **Devam Et** sonuçları modele geri verir.

Turlarını ya da araç çağrılarını bitiren çalışma duraklar. Uygulama **Devam Et** ile kaç tane daha verileceğini söyler ve şimdiye kadarki işin buna değip değmediğine siz karar verirsiniz.

Bir çalışma beklerken uygulamayı kapatabilirsiniz. Bir sonraki açılışta ana sayfa, görevi **Hazır oluyorsunuz** altında gösterir.

Yazılmış bir değişiklik hakkında fikrinizi mi değiştirdiniz? **Bu değişikliği geri al** dosyayı görevden önceki hâline döndürür. Dosya o zamandan beri değiştirildiyse olduğu gibi kalır.

## Otomatik pilot: her adımda sormadan

Otomatik pilot, ileti kutusunun altındaki bir anahtardır. Siz açıp riski kabul edene kadar kapalıdır. Açıkken uygulama, önerilen her dosya değişikliğini, komutu ve MCP sunucusu işlemini, sisteminizin ikinci penceresi olmadan kendisi onaylayıp yapar ve sonuçları modele geri verir. Modelin istediği sayfaları da okur.

Yalnızca açtığınız görevde ve yalnızca o görev ekranda açıkken çalışır. Bir değişiklik ya da komut başarısız olduğunda, bir komutu durdurduğunuzda, bir sonuç bilinmediğinde ve uygulamayı kapattığınızda kapanır. Turlar ya da araç çağrıları bitince sizi bekler.

Komutlar proje klasörüyle sınırlı değildir. Otomatik pilotu yalnızca güvendiğiniz bir projede ve işiniz Git’te ya da başka bir kopyada kayıtlıyken kullanın.

## Maliyeti

Uygulama ücretsizdir. Kendi anahtarınızla hesap gerekmez ve sağlayıcınız jetonları kendi fiyatlarıyla ücretlendirir. Çok dosya okumak çok jeton harcar, yani kesin bir görev aynı zamanda daha ucuzdur.
