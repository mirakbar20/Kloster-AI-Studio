---
title: Bir yapay zekâ ajanının bitirebileceği bir görev yazın
description: Her görevin ihtiyaç duyduğu dört bilgi, görevin ne kadar küçük olması gerektiği ve ne zaman baştan başlanacağı.
---

Birkaç adımda çalışan bir ajan, tek bir iletiden şaşırtıcı miktarda iş bitirebilir. Tüm adımlarını yanlış şeye de harcayabilir. Fark çoğunlukla iletidedir. Özel sözcükler gerekmez, ama dört bilgi her zaman yardımcı olur.

## Nerede, ne, nasıl denetleneceğini ve neye dokunulmayacağını söyleyin

Şu iki görevi karşılaştırın:

> Giriş formunu iyileştir.

> `src/auth/login-form.ts` dosyasında, e-posta geçerli değilse ya da parola boşsa bir hata göster. Zaten var olan `isEmail` yardımcısını kullan. Ağ kodunu değiştirme. Sonunda `src/auth` içindeki testleri çalıştır.

İkincisi daha uzundur, ama dört tahmini ortadan kaldırır: hangi dosya, “iyileştirme”nin ne demek olduğu, yeni bir yardımcı yazılıp yazılmayacağı ve işin ne zaman bittiği.

- **Nerede.** Dosyayı ya da klasörü adıyla yazın. Bilmiyorsanız bunu söyleyin ve önce onu isteyin: “Toplamın nerede hesaplandığını bul ve hiçbir şeyi değiştirmeden önce bana söyle.”
- **Ne.** Hayal ettiğiniz kodu değil, bir kullanıcının ya da testin göreceği sonucu anlatın.
- **Nasıl denetlenir.** Bir komut adı verin ya da bir durum anlatın: “Ürünü olmayan bir sipariş 0,00 göstermeli.”
- **Neye dokunulmaz.** Tek bir satır, değişkenlerinizi de yeniden adlandıran bir farktan sizi kurtarır.

## İncelenebilecek kadar küçük yapın

Doğru boyut, ajanın yapabildiği kadar değildir. Sizin dikkatle okuyabildiğiniz kadardır. Yaklaşık beş dosyadan ya da iki yüz değişen satırdan fazlasını bekliyorsanız görevi bölün. Kesmek için iyi yerler:

1. Önce, dokunacağı dosyalarla birlikte bir plan isteyin. Planı düzeltin, bu ucuzdur.
2. Sonra davranışı değiştirmeden kodu taşıyın.
3. Sonra davranışı değiştirin.

Aynı farkta hem taşıma hem davranış değişikliği varsa incelemek zordur, çünkü her satır yeni görünür.

## Nedenini söyleyin

“1.000’in üzerindeki siparişler ikinci bir onay istesin, çünkü yazım hataları yüzünden desteğe iade istekleri geliyor” demek, unuttuğunuz bir durumla karşılaşınca modelin akıllıca seçim yapmasını sağlar. Neden olmazsa görevi harfi harfine izler ve orada durur.

## Bilgileri kafanızda değil, görevde tutun

Ajan, deneme sunucusunun yavaş olduğunu, `utils-old.ts` dosyasının silinmek üzere olduğunu ya da tasarımın pazartesi günü değiştiğini bilmez. Yeni bir iş arkadaşının bilmesi gerekecekse yazın. Her zaman geçerli olan bilgiler projedeki bir dosyaya aittir, böylece onları bir kez yazarsınız.

## Devam mı, baştan mı

Uzun bir sohbette eski iletiler, modelin okuyabildiği alanda yer kaplar ve onu önceki göreve geri çeker. Konu değişince **Yeni görev** seçin.

Bir çalışma kötü gidiyorsa onunla uzun süre tartışmayın. Değişiklikleri reddedin, eksik bilgiyi ilk iletiye ekleyin ve yeniden gönderin.

## Kloster’da bu nasıl işler

Ajan modunda her çalışmanın bir sınırı vardır: modelle en çok 25 tur ve dosya okuma ya da arama gibi en çok 100 araç çağrısı. Düzenle modu daha küçüktür: on tur ve 40 araç çağrısı. Sınıra gelince çalışma duraklar ve devam etmesine izin verebilirsiniz. Çalışmanın size ihtiyacı olduğunda durur ve bekler. Değişiklikler ve komutlar, uygulamayı kapattıktan sonra da sohbette kalır ve **Devam Et** oradan sürdürür.

Her çalışma, onunla gönderdiğiniz iletiden başlar ve önceki sohbeti okumaz. Bu yüzden her görevi, aynı sohbetteki ikincisi de dahil, tek başına anlaşılacak şekilde yazın.

Sınırlar bilerek konmuştur. Her tur jeton harcar ve sığmayan bir görev çoğu zaman iki görev olmalıydı.
