---
title: Yapay zekânın yazdığı bir kod değişikliğini inceleyin
description: Hangi sırayla okumalı, neleri denetlemeli ve değişikliği ne zaman bırakıp baştan başlamalı.
---

Bir kod asistanı kırk satırı birkaç saniyede yazabilir. Onları doğru düzgün okumak birkaç dakika sürer ve değişikliğin iyi olup olmadığına bu bölüm karar verir. Bu rehber size bir okuma sırası verir, böylece o dakikaları hataların en olası olduğu yerlere harcarsınız.

## Koddan değil, dosya listesinden başlayın

Tek satır okumadan önce hangi dosyaların değiştiğine bakın ve her birini bekleyip beklemediğinizi sorun. Giriş formuna bir denetim istediniz. Formda bir değişiklik beklenir. Derleme ayarlarında bir değişiklik beklenmez, içindeki her satır düzgün görünse bile.

Beklenmeyen dosyalar genellikle şu üç şeyden birini gösterir:

- Görev açık değildi ve asistan onu genişletti.
- Asistan bir hatayla karşılaştı ve hata kaybolsun diye başka bir şeyi değiştirdi.
- Projede, asistana sizin istemediğiniz bir şeyi yapmasını söyleyen bir metin var.

Üç durumda da önce o dosyayı reddedin ve neden gerektiğini sorun. Geri kalanını sonra kabul edebilirsiniz.

## Silinen satırları eklenenlerden önce okuyun

Eklenen satırları beğenmek kolaydır, çünkü kendilerini açıklarlar. Silinen satırlar ise davranışın kaybolduğu yerdir. Silinen her satırın ne yaptığını söyleyin ve bunun şimdi nerede olduğunu bulun. Bulamıyorsanız ya bir hata ya da kimsenin istemediği bir temizlik bulmuşsunuz demektir.

Silinen denetimlere, silinen hata işlemeye ve silinen testlere iki kez bakın. Başarısız olduğu için silinen bir test, yanlış bir değişikliğin bitmiş görünmesinin en yaygın yollarından biridir.

## Eklenen kodda beş şeyi denetleyin

1. **Uç durumlar.** Boş bir değerle, çok uzun bir değerle ve eksik bir değerle ne olur?
2. **Var olmayan adlar.** Modeller bazen kulağa doğru gelen ama olmayan bir işlevi ya da seçeneği çağırır. Düzenleyiciniz ya da tür denetleyiciniz bunları gözünüzden daha hızlı bulur.
3. **Kaybolan hatalar.** Normal bir değer döndüren bir `catch` bloğu ya da bir hatayı gizleyen varsayılan değer arayın.
4. **Yeni bağımlılıklar.** Her biri bir yabancının kodudur. Adın yazılışını ve ona gerçekten ihtiyaç olup olmadığını denetleyin.
5. **Kopyalar.** Projede bunun için zaten bir yardımcı olabilir. Asistandan onu aramasını isteyin.

## Makinenin denetleyebildiğini makineye bırakın

Bir değişiklik yazıldıktan sonra tür denetleyicisini ve testleri çalıştırın ve çıktının son satırlarını kendiniz okuyun. Sohbetteki “Tüm testler geçti” bir cümledir, sonuç değildir. Asistan bir test eklediyse yeni kodu bir kez bilerek bozun ve testin başarısız olduğundan emin olun.

## Kloster’da bu nasıl işler

Düzenle ve Ajan modlarında değişen her dosya sohbette bir satır olarak görünür. Farkları satır numaralarıyla görmek için satırı açın. Geniş bir pencerede farklar sohbetin yanında durur. Uzun, değişmemiş bölümler katlanır ve kat, kaç satır gizlediğini söyler.

Görev için otomatik pilotu açmadıysanız ardından iki ayrı adım gelir:

1. **Değişikliği onayla** kararınızı kaydeder. Diskteki dosya hâlâ eski dosyadır.
2. **Dosyaya yazın** dosyayı değiştirir.

İkinci adım, birkaç dosyayı onaylayıp yeniden düşünebilmeniz ve yine de durabilmeniz için vardır. Uygulama yazmadan önce dosyayı, farkın hazırlandığı sürümle karşılaştırır. Bu arada siz ya da başka bir program dosyayı düzenlediyse yazmayı reddeder, böylece kendi düzenlemeniz silinmez.

Bir değişikliği reddederseniz yeniden isterken nedenini söyleyin. Düzenle ya da Ajan modundaki yeni bir çalışma yalnızca yeni iletinizden başlar, bu yüzden görevi tekrarlayın ve nedeni ekleyin: “E-posta denetimi `validate.ts` dosyasına ait, orada zaten bir tane var.”

## İncelemeyi ne zaman bırakıp baştan başlamalı

Üç düzeltme istediyseniz ve farklar büyümeye devam ediyorsa hepsini reddedin. Görevi öğrendiklerinizle yeniden yazın: dokunması gereken dosya, kullanması gereken yardımcı ve görmek istediğiniz sonuç. İkinci bir başlangıç çoğu zaman dördüncü bir onarımdan hızlıdır.
