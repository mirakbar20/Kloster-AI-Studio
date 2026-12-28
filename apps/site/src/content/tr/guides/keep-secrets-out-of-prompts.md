---
title: Parolaları ve anahtarları istemlerden uzak tutun
description: Gizli bilgiler bir isteme nereden sızar, proje bunu önleyecek şekilde nasıl kurulur ve biri dışarı çıktıysa ne yapılır.
---

Bir yapay zekâ modeline gönderdiğiniz her şey bilgisayarınızdan çıkar. Sağlayıcı onu alır ve koşullarında yazdığı süre boyunca saklar. Kodun çoğu için bu sorun değildir. Bir parola için sorundur ve gizli bilgiler istemlerle, insanların sandığından daha sık, çoğunlukla yanlışlıkla yolculuk eder.

## Nereden sızarlar

- **Eklenen dosyalar.** Bir ayarı sormak için yapılandırma dosyası eklersiniz. Veritabanı parolası dört satır aşağıdadır.
- **Terminal çıktısı.** Bir hata yapıştırırsınız. Hatanın üstünde araç tüm ortamını yazdırmıştır.
- **Günlükler.** İstek günlüklerinde başlıklarda ya da web adreslerinde sıkça oturum jetonları bulunur.
- **Bağlantı dizeleri.** `postgres://app:hunter2@db.example.com/shop` adrese benzer, ama içinde bir parola vardır.
- **Testler ve örnekler.** Birisi iki yıl önce “şimdilik” gerçek bir anahtar kullanmıştır.

Dosyaları kendisi okuyan bir asistan bir yol daha ekler: ilgili göründüğü için gizli bilgi içeren bir dosyayı açabilir.

## Projeyi, sızması zor olacak şekilde kurun

1. Gizli bilgileri `.env`, `*.pem` ve `credentials.json` gibi standart adlı dosyalarda tutun. Araçlar bu adları bilir ve atlayabilir.
2. Gerçek değerler içermeyen bir örnek dosyayı depoya ekleyin. `.env.example`, insanlara ve asistanlara hangi ayarların olduğunu söyler, böylece kimsenin gerçek dosyayı açması gerekmez.
3. Gizli bilgileri kodda ortamdan okuyun. Böylece bir kaynak dosyayı paylaşmak her zaman güvenlidir.
4. Gerçek dosyaları `.gitignore` dosyasına ilk hatadan sonra değil, ilk gün ekleyin.

## Metni yapıştırmadan önce temizleyin

Bir kez baştan sona okuyun; uzun rastgele dizeleri, `key`, `token`, `secret` ve `password` sözcüklerini ve bir web adresinde iki noktadan sonra gelen her şeyi arayın. Değeri değiştirin ama biçimi koruyun:

```text
Authorization: Bearer [silindi]
postgres://app:[silindi]@db.example.com/shop
```

Modelin size yardım etmek için biçime ihtiyacı vardır. Değere hiçbir zaman ihtiyacı olmaz.

## Bir gizli bilgi çıktıysa

Sohbeti silmek onu geri getirmez. Gizli bilgiyi herkese açılmış sayın:

1. Yenisini oluşturun ve kullanmaya başlayın.
2. Eskisini, onu veren hizmette kapatın.
3. Aradaki süre için o hizmetin etkinlik günlüğüne bakın.
4. İsteme nasıl girdiğini bulun ve o yolu kapatın.

Bunları bu sırayla yapın. Kimin suçlu olduğunu bulmak bekleyebilir. Eski anahtar bekleyemez.

## Kloster’da bu nasıl işler

Genellikle gizli bilgi içeren dosyalar dosya ağacında gizlenir; önizlenemez, eklenemez ve asistan tarafından okunamaz. Liste `.env` dosyalarını, özel anahtarları, bulut ve paket yöneticisi kimlik bilgilerini, parola veritabanlarını, Terraform durumunu ve bunların tümünün yedek kopyalarını kapsar. `.example` ile biten dosyalar görünür kalır.

Komut çıktısında yaygın jeton biçimleri aranır ve eşleşmeler, metin kaydedilmeden ya da gönderilmeden önce kaldırılır. Bu yalnızca bilinen biçimleri yakalar. Sıradan bir sözcüğe benzeyen parola geçer, bu yüzden yukarıdaki okuma önerisi hâlâ geçerlidir.

Kendi sağlayıcı anahtarınız işletim sisteminizin kimlik bilgisi deposunda tutulur. Uygulama, siz kaydettikten sonra onu bir daha göstermez.
