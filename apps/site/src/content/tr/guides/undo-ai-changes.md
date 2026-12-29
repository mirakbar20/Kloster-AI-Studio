---
title: Yapay zekâ dosyalarımı sildi ya da bozdu. Nasıl geri alırım?
description: Durun, bakın ve geri getirin. Silinen dosyalar, kaybolan commit’ler ve değişiklikler için Git komutları ve Git yoksa ne yapmalı.
---

Bir yardımcı bir dosyayı sildi, işinizin üzerine yazdı ya da projeyi sıfırlayan bir komut çalıştırdı. Sakin ve doğru sırayla davranırsanız bunların neredeyse hepsi geri alınabilir. Aceleniz olsa bile ilk bölümden başlayın.

## Onarmadan önce durun

1. Yardımcıyı durdurun. Az önce bozduğu şeyi düzeltmesini istemeyin: her yeni adım, hâlâ kurtarılabilecek bir şeyin üzerine yazabilir.
2. Düzenleyicinizi kapatmayın. Açık bir dosyada eski metin duruyor olabilir ve **Geri Al** onu getirebilir.
3. Gizli `.git` klasörüyle birlikte tüm proje klasörünü başka bir yere kopyalayın. Artık korkmadan deneyebilirsiniz.

Sonra ne olduğuna bakın:

```bash
git status
git diff
```

Git bunun bir depo olmadığını söylerse Git’te olmayan dosyalarla ilgili bölüme geçin.

## Bir dosya değişti ya da silindi ve commit’lenmişti

Bu komut tek bir dosyayı son commit’inizdeki hâline döndürür:

```bash
git restore --source=HEAD --staged --worktree -- src/cart.ts
```

Dosya silinmişse de çalışır. Dikkat edin: o dosyada son commit’ten sonraki her şeyi, kendi değişikliklerinizi de atar. Bir bölümünü saklamak istiyorsanız önce dosyayı kopyalayın.

İşe `git reset --hard` ya da `git clean` ile başlamayın. İlki commit’lenmemiş bütün değişiklikleri atar. İkincisi Git’in tanımadığı dosyaları siler ve Git onları geri getiremez.

## Commit’ler kayboldu

Yanlış bir `git reset --hard` komutundan sonra commit’ler genellikle hâlâ oradadır. Git nerede olduğunuzun günlüğünü tutar:

```bash
git reflog
```

Son iyi satırı bulun, örneğin `HEAD@{1}`, ve ona bir ad verin:

```bash
git branch rescue "HEAD@{1}"
```

Eski durumunuz artık `rescue` dalındadır. Başka hiçbir şey değişmedi, yani önce bakabilirsiniz. Git kaybolan commit’leri bu günlükte normalde en az 30 gün saklar, ama yalnızca yapıldıkları bilgisayarda.

## Dosyayı eklediniz ama commit’lemediniz

Dosya bir kez `git add` komutundan geçtiyse Git’te adsız bir kopyası vardır:

```bash
git fsck --lost-found
```

`.git/lost-found/other` klasörüne bakın. Oradaki dosyaların adı yerine uzun numaraları vardır, bu yüzden içlerinde hatırladığınız bir satırı arayın.

## Dosya hiç Git’te olmadı

- **Düzenleyiciniz.** VS Code yerel bir geçmiş tutar: dosyayı ya da aynı adla yeni bir dosyayı açın ve **Timeline** bölümüne bakın. JetBrains programlarında **Local History** vardır.
- **Çöp kutusu.** Oraya bakın, ama bir komutun sildiği dosya genellikle oradan geçmez.
- **Yedekler.** Windows’ta Dosya Geçmişi, macOS’ta Time Machine ya da bulut klasörünüzdeki eski sürümler.
- **Konuşma.** Yardımcı dosyayı okuduysa metni hâlâ orada olabilir.

Hiçbiri işe yaramazsa ve dosya önemliyse o diski kullanmayı bırakın ve başka bir diskten bir kurtarma programı deneyin.

## Bir dahaki sefere korkmamak için

1. İş bitmemiş olsa bile her görevden önce commit yapın.
2. Yardımcı kendi dalında çalışsın.
3. İşinizi sık sık uzak bir depoya gönderin. Proje klasörü silinirse Git geçmişi de onunla gider.
4. Komutları tek tek onaylayın ve [önce okuyun](/guides/check-a-command/). Dosyaları düzenlemelerden çok komutlar siler.
5. Bir yardımcıya canlı bir veritabanının parolasını asla vermeyin.

## Kloster’da nasıl çalışır

Kloster AI Studio’da yardımcı yalnızca önerir. Farkı görür, onaylar ve ikinci bir adımda dosyaya yazarsınız. Dosya bu arada değiştiyse uygulama yazmayı reddeder. Komutlar da onayınızı bekler.

Yazdıktan sonra fikriniz değişirse değişikliği açın ve **Bu değişikliği geri al** seçeneğini seçin. Dosya görevden önceki hâline döner, ama yalnızca o zamandan beri kimse değiştirmediyse.

Bilmeniz gereken sınırlar var. Geri alma, uygulamanın yazdığı dosyaları kapsar, bir komutun yaptıklarını değil. Onaylanan bir komut sizin yetkilerinizle çalışır ve dosya silebilir, bu yüzden güvenceniz yine Git’tir. [Otomatik pilot](/guides/ask-edit-or-agent/) ise size hiç sormaz, bu yüzden onu yalnızca her şeyin commit’lendiği bir projede kullanın.
