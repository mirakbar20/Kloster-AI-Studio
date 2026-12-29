---
title: Kendi yapay zekâ sağlayıcınızı bağlayın
description: OpenAI, Anthropic, Gemini ya da OpenRouter için anahtar ekleyin veya kendi bilgisayarınızdaki bir modeli kullanın.
---

Kloster AI Studio bir modelle gelmez. Kendi anahtarınızla bir sağlayıcı bağlarsınız ve uygulama onunla doğrudan bilgisayarınızdan konuşur. Arada bir Kloster sunucusu yoktur.

## Neye ihtiyacınız var

Şunlardan biri:

- **OpenAI**, **Anthropic** ya da **Google Gemini** API’si için bir anahtar
- isteklerinizi birçok şirketin modellerine ileten **OpenRouter** hizmeti için bir anahtar
- modelleri kendi bilgisayarınızda, anahtarsız çalıştıran ücretsiz program **Ollama**
- anahtarlı ya da anahtarsız, **OpenAI API ile uyumlu** bir sunucunun adresi

API anahtarı, bir sohbet sitesinin aboneliğiyle aynı şey değildir. Onu sağlayıcının geliştirici konsolunda oluşturursunuz ve kullanım ayrıca ücretlendirilir. Başlamadan önce orada aylık bir harcama sınırı koyun. Sürprizlere karşı en basit koruma budur.

Anahtarı şu sayfalardan birinde oluşturun ve hemen kopyalayın, çünkü sağlayıcıların çoğu onu yalnızca bir kez gösterir:

- Claude için [platform.claude.com/settings/keys](https://platform.claude.com/settings/keys)
- ChatGPT’nin arkasındaki modeller için [platform.openai.com/api-keys](https://platform.openai.com/api-keys)
- Gemini için [aistudio.google.com/apikey](https://aistudio.google.com/apikey)
- OpenRouter için [openrouter.ai/settings/keys](https://openrouter.ai/settings/keys)

## Anahtarı ekleyin

Uygulamayı ilk başlattığınızda sizden bir proje klasörü, sonra anahtarı ister. Daha sonra aynısını ayarlarda yaparsınız:

1. **Ayarlar**’ı açın ve **Modeller ve anahtarlar** bölümünü bulun.
2. Sağlayıcınızın anahtarını yapıştırın ve **Bağlan** seçeneğini seçin. Uygulama sağlayıcıdan model listesini ister. Bu olursa anahtar çalışıyor demektir.
3. Bir modele deneme sorusu göndermek için altındaki **Modeller**’i açın.
4. Modeli ana sayfada ya da bir görevde, ileti kutusunda seçin.

Model listesi sağlayıcıdan gelir, bu yüzden yeni modeller uygulama güncellenmeden görünür. Listedeki bir model yine de bir özelliği reddedebilir. Model araçları kabul etmiyorsa Düzenle ve Ajan modları daha basit bir biçime geçer.

## Birçok model için tek anahtar

OpenRouter’ı, sonra **OpenRouter ile giriş yap** seçeneğini seçin. Tarayıcınız açılır, orada erişime izin verirsiniz ve uygulama anahtarı kendisi kaydeder. İsterseniz bir anahtar da yapıştırabilirsiniz.

OpenRouter ile tek bir şirkete ödersiniz ve yüzlerce model arasından seçersiniz. Uygulamada liste şirketlere göre sıralanır, ücretsiz modeller en üsttedir.

Bazı modeller daha kısa ya da daha uzun düşünebilir. Onlar için modelin yanında düşükten en yükseğe düzeyler içeren bir menü görünür. Yüksek düzey zor görevlerde yardımcı olur, ama yanıt daha uzun sürer ve daha pahalıdır.

- Ücretsiz modellerin günlük bir sınırı vardır. Aralık 2026’da, kredi satın almamış bir hesap için günde 50 istekti. Ajan görevi her adımda bir istek gönderir, bu yüzden uzun bir görev sınırı bitirebilir.
- Kodunuz OpenRouter’a, oradan da modeli çalıştıran şirkete gider. Bu, Anthropic, OpenAI ya da Google’dan alınmış kendi anahtarınıza göre bir şirket daha demektir. Özellikle ücretsiz modeller için ikisinin de kurallarını okuyun.

## Kendi bilgisayarınızdaki modeller

[Ollama](https://ollama.com/download) modelleri bilgisayarınızda çalıştırır. Onu başlatın, araç kullanabilen bir model indirin, sonra uygulamada Ollama’yı ve **Modellerimi bul** seçeneğini seçin. Anahtar da ödeme de yoktur ve istemleriniz bilgisayardan çıkmaz. Ollama’nın kendi sunucularında çalıştırdığı modeller gösterilmez.

Büyük modellerden beklediğinizden azını bekleyin. Küçük bir model daha çok hata yapar, bir görev dakikalar sürebilir ve uzun bir görev daha çok bellek ister.

## Anahtar nerede tutulur

Anahtar, işletim sisteminizin kimlik bilgisi deposuna gider: Windows’ta Kimlik Bilgileri Yöneticisi, macOS’ta Anahtar Zinciri, Linux’ta Secret Service. Uygulamanın veritabanına, ayarlarına ya da günlüklerine yazılmaz. Kaydettikten sonra uygulama onu size yeniden gösteremez. Değiştirmek için yenisini yapıştırın.

Linux’ta GNOME Keyring gibi bir parola hizmetinin çalışıyor olması gerekir. O olmadan uygulama anahtar saklayamaz ve bunu size söyler.

## Kendi sunucunuzu kullanın

**Diğer** seçeneğini seçin. DeepSeek, Qwen, Kimi, GLM, Grok, Mistral, Groq ve LM Studio için adres listede hazırdır. OpenAI API ile uyumlu başka bir sunucunun adresini kendiniz girin. Aynı anda böyle tek bir sunucu bağlanabilir. Adres kuralları bilerek katıdır:

- Şifresiz `http` bu bilgisayar için kabul edilir, örneğin `http://localhost:1234/v1`.
- Özel ağınızdaki başka bir bilgisayar için şifresiz `http` yalnızca anahtarsız çalışır.
- Geri kalan her şey `https` gerektirir.
- Sunucu adresini değiştirirseniz kayıtlı anahtar silinir. Anahtar, girdiğiniz sunucuya aittir, bu yüzden onu yeniden yapıştırmanız gerekir.

Kendi bilgisayarınızdaki bir modelle istemleriniz oradan çıkmaz.

## Çalışmazsa

**Test, anahtarın kabul edilmediğini söylüyor.** Başta ya da sonda eksik bir karakter olup olmadığına ve anahtarın seçtiğiniz sağlayıcıya ait olduğuna bakın. Bazı sağlayıcılar yeni anahtar çalışmadan önce bir ödeme yöntemi de ister.

**Model listesi boş.** Sunucunuz liste sunmuyor olabilir. Modellerin adresini belgelerinde arayın.

**Dün çalışıyordu.** Önce sağlayıcının konsolunda kullanımınıza ve harcama sınırınıza bakın.

**Bağlantı iş yerinde başarısız oluyor.** Şirket ağı adresi engelliyor olabilir. Uygulama yönlendirmeleri izlemez, bu yüzden ağın giriş sayfası da başarısız bir bağlantı gibi görünür.
