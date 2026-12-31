---
title: Bilgisayardan neyin çıktığını görün
description: Kloster hangi verileri bilgisayarınızda tutar, sağlayıcınıza ne gönderir ve bunlar nasıl silinir.
---

Kloster AI Studio bilgisayarınızda çalışır ve verilerini orada saklar. Model başka bir yerde çalıştığı için bazı verilerin çıkması gerekir. Bu sayfa iki tarafı da listeler, böylece onu hangi projelerde kullanacağınıza karar verebilirsiniz.

## Bilgisayarınızda kalanlar

- **Projenizin dosyaları.** Uygulama onları seçtiğiniz klasörden okur. Projeyi yüklemez ve kopyalamaz.
- **Sohbetler, çalışmalar ve komut çıktıları.** Kullanıcı profilinizdeki tek bir veritabanı dosyasında, `kloster.db` içinde tutulurlar. Eklenen resimler de oradadır.
- **Sağlayıcı anahtarlarınız ve MCP sunucularının anahtarları.** İşletim sisteminizin kimlik bilgisi deposundadırlar.
- **MCP sunucularınız ve becerileriniz.** Sunucu listesi ve her becerinin bir kopyası aynı veritabanındadır.
- **Ayarlarınız,** örneğin uygulamanın dili.

- **Kısa bir sorun listesi.** Bir şey başarısız olduğunda uygulama saati, kendi sürümünü ve bir kodu not eder; projenizden kod, anahtar ya da ileti yazmaz. En çok 50 kaydı 30 gün tutar.
- **Veritabanının güncellemeden önceki bir kopyası,** güncelleme veritabanını değiştiriyorsa. Uygulama onu 30 gün geçtikten sonraki açılışta siler.

{{#accounts-only}}Bir Kloster hesabı açabilirsiniz ama uygulamadaki hiçbir şey için gerekmez. Açarsanız sunucumuz e-posta adresinizi ve IP adresinizi alır; görevlerinizi, dosyalarınızı ve anahtarlarınızı hiçbir zaman almaz.{{/accounts-only}}{{#no-accounts}}Kloster hesabı yoktur.{{/no-accounts}} Uygulama kullanım istatistiği ve çökme raporu göndermez. Yardım isterseniz **Ayarlar**’ı, sonra **Yardım**’ı açın. **Bir sorun bildirin** altında metni okuyun, sonra kopyalayın ya da onu e-posta programınıza koyan **E-posta yaz** seçeneğini seçin. Siz gönderene kadar hiçbir şey çıkmaz.

## Sağlayıcınıza gidenler

Bir ileti gönderdiğinizde uygulama seçtiğiniz sağlayıcıya şunları gönderir:

- Soru modunda iletinizi, sohbetin önceki iletilerini ve eklediğiniz dosyaların kopyalarını
- Düzenle ve Ajan modlarında iletinizi, eklediğiniz dosyaların adlarını, projenin adını, en üst düzeydeki dosyalarının listesini ve modelin okumak istediği her dosya bölümünü
- kararlarınızın sonuçlarını: hangi değişikliklerin uygulandığını ve sizin ya da otomatik pilotun çalıştırdığı komutların çıktısını
- Düzenle ve Ajan modlarında açık olan MCP sunucularının ve becerilerin adlarını, açıklamalarını ve araçlarını, modelin okuduğu becerileri ve sunucuların yanıtlarını
- Düzenle ve Ajan modlarında modelin aynı çalışmanın önceki turlarında kendisi için aldığı notları. Sağlayıcıların çoğu bunları yalnızca kendilerinin okuyabileceği bir biçimde gönderir ve geri bekler. Uygulama onları çalışma bitene kadar veritabanında tutar, sonra siler.
- eklediğiniz resimleri ve projenizdeki `AGENTS.md` ya da `CLAUDE.md` dosyasının kurallarını
- Düzenle ve Ajan modlarında sizin ya da otomatik pilotun izin verdiği web sayfalarının metnini

Bu veriler sağlayıcı ayarlarınızdaki adrese gider. Sonrasında ne olacağı sağlayıcıya bağlıdır. Koşullarında iki şeyi okuyun: istemlerin ne kadar saklandığını ve eğitim için kullanılıp kullanılmadığını. API kullanım kuralları çoğu zaman aynı şirketin sohbet sitesinin kurallarından farklıdır. OpenRouter anahtarıyla veriler OpenRouter’a, oradan da seçtiğiniz modeli çalıştıran şirkete gider.

## MCP sunucuları ne alır

Siz **Ayarlar** içinde, **MCP sunucuları** altında bir tane ekleyene kadar hiç yoktur. Sonra model, sunucunun bir işlemini isteyebilir, örneğin bir arama ya da yeni bir kayıt. Bir şey gönderilmeden önce sunucuyu, işlemi ve tüm verileri görürsünüz. Otomatik pilot bunları sormadan gönderir.

İnternetteki bir sunucu bu verileri, onun için girdiğiniz anahtarları ve IP adresinizi alır. Bilgisayarınızdaki bir sunucu, tüm kullanıcı haklarınıza sahip bir programdır: kendi başına dosya okuyabilir ve ağı kullanabilir, Kloster onu sınırlamaz. Yalnızca güvendiğiniz sunucuları ekleyin, artık kullanmadıklarınızı kaldırın.

## Web siteleri ne alır

Düzenle ve Ajan modlarında model bir web sayfasını okumak isteyebilir. Bir şey gönderilmeden önce adresin tamamını görürsünüz. Otomatik pilot sayfayı sormadan açar. Site adresi, IP adresinizi ve uygulamanın adıyla sürümünü alır; çerez ve oturum bilgisi almaz. Bir adres projenizden sözcükler taşıyabilir, bu yüzden onu sonuna kadar okuyun.

## GitHub ne görür

Bizim kurulum dosyamızla kurulan uygulama, açıldığında ve her 12 saatte bir GitHub’a yeni sürüm olup olmadığını sorar. İstek, sürümünüzü, sisteminizi ya da sizinle ilgili bir şey içermez. Her web sunucusu gibi GitHub da IP adresinizi görür. “Güncelle ve yeniden başlat” düğmesine basarsanız uygulama yeni sürümü GitHub’dan indirir. Kendi başına hiçbir şey kurmaz.

Bu aramayı Ayarlar’da, Güncellemeler altında kapatabilirsiniz. Kaynak koddan derlediğiniz bir kopya hiç arama yapmaz.

## Bağlantılara ne olur

Yanıttaki bir bağlantı tarayıcınızda açılır, ama yalnızca siz izin verirseniz. Önce sisteminiz siteyi ve adresin tamamını gösterir. Adresi okuyun: model, projenizin bir parçasını adrese koymuş olabilir ve site onu alır.

## Neler geri tutulur

Genellikle gizli bilgi içeren dosyalar modele gösterilmez ve eklenemez. Bilinen jeton biçimleri komut çıktısından çıkarılır. İkisi de delikleri olan güvenlik ağlarıdır. Neyi kaçırdıklarını [Parolaları ve anahtarları istemlerden uzak tutun](/guides/keep-secrets-out-of-prompts/) rehberi anlatır.

## Veritabanı nerede

| Sistem  | Klasör                                            |
| ------- | ------------------------------------------------- |
| Windows | `%APPDATA%\ai.kloster.studio`                     |
| macOS   | `~/Library/Application Support/ai.kloster.studio` |
| Linux   | `~/.local/share/ai.kloster.studio`                |

**Veritabanı 0.2.5 sürümünden itibaren şifrelidir.** Anahtarı sisteminizin parola deposunda durur. **Ayarlar → Güvenlik** bölümünden bir kurtarma dosyası kaydedebilirsiniz: o dosya ve anahtar olmadan geçmiş açılamaz, örneğin sistem yeniden kurulduktan sonra. Bu dosyayı ayrı bir yerde saklayın ve kimseye göstermeyin. Şifreleme, kullanıcı hesabınızla çalışan diğer programları durdurmaz, çünkü onlar da parola deposuna başvurabilir. Parola deposu olmayan bir bilgisayarda (Linux’ta olabilir) veritabanı okunabilir kalır ve **Ayarlar → Güvenlik** bunu söyler. BitLocker ya da FileVault gibi disk şifrelemesini açmak yine de faydalıdır.

## Verilerinizi silin

- Bir görevi iletileriyle birlikte silmek için görevi açın ve başlığının yanındaki çöp kutusunu seçin. Uygulama son 30 günde güncellendiyse güncellemeden önceki kopya görevi hâlâ içerebilir. Bu, yukarıdaki klasördeki `kloster-before-update.db` dosyasıdır ve onu silebilirsiniz.
- Sorun listesini silmek için ayarlarda, **Yardım** altında **Listeyi temizle** seçeneğini seçin.
- Her şeyi silmek için uygulamayı kapatın ve yukarıdaki klasörü silin. Sonra sisteminizin kimlik bilgisi deposundan `ai.kloster.studio` ile başlayan girdileri kaldırın.

Yerel verileri silmek, bir sağlayıcının sakladıklarını silmez. Bunun için sağlayıcının kendi araçlarını kullanın.

## İşte kullanmadan önce

Kodun kime ait olduğunu ve bölümlerini kullanmak istediğiniz sağlayıcıya gönderip gönderemeyeceğinizi sorun. Birçok şirketin izin verilen sağlayıcılar listesi vardır. Sizinki hiçbirine izin vermiyorsa kendi bilgisayarınızdaki bir model bir seçenektir: yerel bir sunucuyla istemler makineden çıkmaz.
