---
title: Kod için yapay zekâ ücretsiz nasıl kullanılır
description: Ücretsiz modeller, Gemini’nin ücretsiz düzeyi ve kendi bilgisayarınızdaki modeller. Sınırları, kodunuza ne olduğu ve hangisini seçeceğiniz.
---

Yapay zekâ, ücretli bir abonelik olmadan da kodunuza gerçekten yardım edebilir. Bunun üç dürüst yolu var ve her birinin para olmayan bir bedeli var: günlük bir sınır, verileriniz ya da kendi bilgisayarınızın emeği. Bu rehber onları Aralık 2026’daki sınırlarla karşılaştırır.

## Para ödememenin üç yolu

- **OpenRouter’daki ücretsiz modeller.** Tek bir hesap birçok modeli açar, bazıları ücretsizdir ama günlük sınırı vardır.
- **Gemini API’nin ücretsiz düzeyi.** Google bazı modellerini belirli sınırlar içinde ücretsiz verir.
- **Kendi bilgisayarınızdaki bir model.** Sınır da hesap da yoktur, ama yeterli bellek gerekir.

Bir sohbet sitesindeki ücretsiz hesap başka bir şeydir. Orada tarayıcıda bir modelle konuşursunuz, ama size API anahtarı vermez. Dosyalarınızla çalışan bir programa ise bu anahtar gerekir.

## OpenRouter’daki ücretsiz modeller

Ücretsiz modellerin adı `:free` ile biter. [Sınırlar](https://openrouter.ai/docs/api-reference/limits) daha önce kredi alıp almadığınıza bağlıdır:

- 10’dan az kredi almış bir hesap, ücretsiz modellere günde 50 istek gönderebilir.
- 10 ya da daha çok kredi almış bir hesap günde 1000 istek gönderebilir. Bir kredi bir ABD dolarıdır.
- İkisi için de dakikada en çok 20 istek vardır.

Bakiyenizi sıfırın üstünde tutun. Bakiye eksiye düşerse ücretsiz modeller bile yanıt vermeyebilir.

İlk görevden önce gizlilik ayarlarına bakın. OpenRouter metninizi modeli çalıştıran şirkete iletir ve bazı şirketler onu model eğitmek için kullanabilir. Bunu ücretsiz ve ücretli modeller için ayrı ayrı kapatabilirsiniz. Ondan sonra daha az ücretsiz model kalabilir.

## Gemini’nin ücretsiz düzeyi

Google bazı modeller için [ücretsiz bir düzey](https://aistudio.google.com/docs/pricing) sunar. Sınırlar anahtara değil projenize aittir ve onları [AI Studio](https://aistudio.google.com/rate-limit) içinde görürsünüz. Günlük sayım Pasifik saatiyle gece yarısı yeniden başlar.

Önce [koşullardaki](https://aistudio.google.com/docs/terms) iki noktayı okuyun. API’yi kullanmak için 18 yaşında ya da daha büyük olmanız gerekir. Ücretsiz düzeyde ise Google gönderdiklerinizi ürünlerini geliştirmek için kullanır ve bunları insanlar okuyabilir. Google da oraya gizli bir şey göndermemenizi ister. Ücretli düzeyde istemlerinizi bunun için kullanmaz.

## İstek nedir ve 50 istek neden çabuk biter

Sohbetteki bir soru bir istektir. Adım adım çalışan bir yardımcı farklıdır: bir dosya okur, arar, başka bir dosya okur ve bir değişiklik önerir. Her adım bir istektir. On adımlık bir görev 50 isteğin onunu harcar, bu yüzden bir öğleden sonra beş görevin ardından bitebilir.

Dört alışkanlık sınırı uzatır:

1. Önce sorun, sonra değiştirin. Kod hakkında iyi bir soru birçok gereksiz adımı önler.
2. Dosyayı söyleyin. “`src/cart.ts` içine bak” demek aramayı gereksiz kılar.
3. Her seferinde tek bir görev verin ve sonucun ne olması gerektiğini söyleyin.
4. Yeni bir konu için yeni bir görev başlatın. Uzun bir konuşma her adımda yeniden gönderilir.

## Hangisini seçmeli

- **Bugün denemek için:** OpenRouter’da ücretsiz bir model. Birkaç dakika sürer ve zayıf bir bilgisayar yeter.
- **Gizli kod için:** kendi bilgisayarınızdaki bir model. [Nasıl çalıştırılacağını](/guides/run-ai-coding-locally/) okuyun.
- **Her günkü iş için:** aylık harcama sınırı olan ücretli bir anahtar. Kullandığınız kadar ödersiniz ve güçlü modeller küçük ücretsiz modellerden daha az hata yapar.

Ücretsiz modeller gelir ve gider. Biri kaybolursa ya da yavaş yanıt verirse listeden başka birini seçin.

## Kloster’da nasıl çalışır

Kloster AI Studio; Windows, macOS ve Linux için ücretsiz bir uygulamadır. Kendi modeli yoktur, bu yüzden yukarıdaki üç yoldan birini bağlarsınız:

- OpenRouter için **OpenRouter ile giriş yap** seçeneğini seçin. Ücretsiz modeller listenin başındadır.
- Gemini için anahtarınızı yapıştırın.
- Ollama için onu başlatın ve **Modellerimi bul** seçeneğini seçin. Anahtar gerekmez.

İstekler bilgisayarınızdan doğrudan seçtiğiniz şirkete gider, arada bir Kloster sunucusu yoktur. Adımlar [model bağlama rehberindedir](/guides/connect-an-ai-provider/).
