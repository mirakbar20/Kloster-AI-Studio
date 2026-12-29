---
title: Kod için yapay zekâyı kendi bilgisayarınızda çalıştırın
description: Ollama’nın neye ihtiyacı var, hangi model belleğinize sığar, bağlam boyutu neden önemli ve küçük bir modelden ne beklemeli.
---

Kendi bilgisayarınızdaki bir modelin günlük sınırı yoktur, istek başına ücreti yoktur ve kodunuz evde kalır. Karşılığında işi bilgisayarınız yapar ve yanıtlar büyük ücretli modellerinkinden zayıftır. Bu rehber, belleğinize sığan bir model seçmenize ve en yaygın hatadan, yani çok küçük bir bağlamdan kaçınmanıza yardım eder.

## Neye ihtiyacınız var

[Ollama](https://ollama.com/download) modelleri indirip çalıştıran ücretsiz bir programdır. Her şeyi bellek belirler. Modelin tamamı ekran kartınızın belleğine sığmalıdır. Sığmazsa bir bölümü işlemcide çalışır. Bu olur, ama çok daha yavaştır.

İndirme boyutu iyi bir ilk tahmindir. Modelin aklında tutacağı metin için birkaç gigabayt ekleyin, düzenleyicinize ve tarayıcınıza da yer bırakın.

## Araç kullanabilen bir model seçin

Bir yardımcı dosyaları araçlarla okur ve değişiklikleri araçlarla önerir. Araç kullanamayan bir model yalnızca sohbet edebilir, bu yüzden [Ollama kitaplığındaki](https://ollama.com/search?c=tools) sayfasında `tools` işaretini arayın. Aralık 2026’daki boyutlarıyla birkaç örnek:

- `qwen3:4b` 2,5 GB’lık bir indirmedir. Neredeyse her yere sığar ve kısa sorular için iyidir.
- `qwen3:8b` 5,2 GB’tır. 8 GB’lık bir kart için makul bir başlangıçtır.
- `gpt-oss:20b` 14 GB’tır ve hızlı olması için 16 GB ya da daha büyük bir kart ister.
- `qwen3-coder:30b` 19 GB’tır. Kod için yapılmıştır ve 24 GB ya da daha fazlasını ister.

Adı `-cloud` ile biten modeller bilgisayarınızda çalışmaz. Ollama onları kendi sunucularında çalıştırır, yani metniniz bilgisayarınızdan çıkar.

## Başlatın ve nerede çalıştığına bakın

```bash
ollama pull qwen3:8b
ollama run qwen3:8b
ollama ps
```

İlk komut modeli indirir, ikincisi bir sohbet açar. Model yüklüyken üçüncüsünü başka bir terminalde çalıştırın. `PROCESSOR` sütunu modelin nerede çalıştığını gösterir. İstediğiniz `100% GPU` değeridir. Büyük bir bölümü CPU’daysa daha küçük bir model alın.

## Bağlam: dosyanızı neden unutur

Bağlam, modelin aynı anda gördüğü her şeydir: göreviniz, okuduğu dosyalar ve kendi yanıtları. 24 GB’tan az belleği olan bir kartta Ollama yaklaşık 4000 token ile başlar. Bu, kabaca orta boy bir dosyadır. Gerisi sığmadığında model şikâyet etmez. Başını hiç görmemiş gibi yanıt verir.

[Ollama’nın önerisi](https://docs.ollama.com/context-length) kod araçları için en az 64.000 token’dır. Boyutu Ollama uygulamasının ayarlarından değiştirirsiniz. Daha büyük bir bağlam daha çok bellek ister, bu yüzden sonra modelin nerede çalıştığına yeniden bakın.

Kartınız buna yetmiyorsa daha küçük görevler verin: bir dosya, bir değişiklik, sonra yeni bir görev.

## Küçük bir model neyi iyi yapar

- Bir işlevi ya da hata iletisini açıklar.
- Zaten çalışan kod için test yazar.
- Adları değiştirir ve tek dosyada basit değişiklikler yapar.
- Düzenli ifade ya da kısa bir betik yazar.

Birçok dosyaya yayılan değişikliklerde, az bilinen kitaplıklarda ve çok adımlı uzun görevlerde daha zayıftır. İşlevleri de daha sık uydurur, bu yüzden [her değişikliği](/guides/review-an-ai-change/) okuyun ve testlerinizi çalıştırın.

## Gerçekten gizli mi

Ollama, model bilgisayarınızda çalışırken istemlerinizi görmediğini söyler. Dışarıya yine de iki şey metin gönderebilir: bir `-cloud` modeli ve yardımcınıza bağladığınız bir araç, örneğin web araması. Bunlar olmadan ağ kablosunu çekip çalışmaya devam bile edebilirsiniz.

## Kloster’da nasıl çalışır

Ollama’yı başlatın, Kloster AI Studio’da onu, sonra **Modellerimi bul** seçeneğini seçin. Anahtar da hesap da yoktur.

Bağlamı uygulama kendisi ayarlar. Yaklaşık 16.000 token ile başlar ve bir görev gerektirdiğinde 131.000’e kadar çıkar, bu yüzden Ollama’da bir şey değiştirmeniz gerekmez. Büyüdüğünde Ollama modeli yeniden yükler ve o adım daha uzun sürer. Ollama’nın kendi sunucularında çalıştırdığı modeller gösterilmez.

LM Studio kullanıyorsanız **Diğer** seçeneğini seçin. Adresi listede hazırdır. İkisi hakkında daha fazlası [model bağlama rehberindedir](/guides/connect-an-ai-provider/).
