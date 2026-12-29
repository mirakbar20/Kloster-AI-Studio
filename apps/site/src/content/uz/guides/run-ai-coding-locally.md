---
title: Kod uchun sunʼiy intellektni oʻz kompyuteringizda ishga tushirish
description: Ollama uchun nima kerak, qaysi model xotiraga sigʻadi, kontekst hajmi nega muhim va kichik modeldan nima kutish mumkin.
---

Kompyuteringizdagi modelning kunlik chegarasi yoʻq, soʻrovlar uchun pul toʻlamaysiz, kod esa uyda qoladi. Buning evaziga kompyuteringiz ishlaydi va javoblar katta pullik modellarnikidan kuchsizroq boʻladi. Bu qoʻllanma sizga mos modelni tanlashga va eng koʻp uchraydigan xatodan, yaʼni juda kichik kontekstdan qochishga yordam beradi.

## Nima kerak

[Ollama](https://ollama.com/download) modellarni yuklab olib ishga tushiradigan bepul dastur. Hammasini xotira hal qiladi. Model toʻliq videokarta xotirasiga sigʻishi kerak. Sigʻmasa, bir qismi protsessorda ishlaydi. Bu mumkin, lekin ancha sekin.

Dastlabki baho uchun yuklama hajmi yetarli. Model yodda tutadigan matn uchun yana bir necha gigabayt qoʻshing, muharrir va brauzerga ham joy qoldiring.

## Vositalardan foydalana oladigan modelni tanlang

Yordamchi fayllarni vositalar orqali oʻqiydi va oʻzgarishlarni ular orqali taklif qiladi. Ularsiz model faqat gaplasha oladi, shuning uchun [Ollama kutubxonasi](https://ollama.com/search?c=tools)dagi sahifasidan `tools` belgisini qidiring. Bir nechta misol, hajmlar 2026-yil dekabr holatiga koʻra:

- `qwen3:4b` yuklamasi 2,5 GB. Deyarli hamma joyga sigʻadi, qisqa savollarga yaraydi.
- `qwen3:8b` hajmi 5,2 GB. 8 GB xotirali videokarta uchun yaxshi boshlanish.
- `gpt-oss:20b` hajmi 14 GB. Tez ishlashi uchun 16 GB yoki undan koʻp xotirali videokarta kerak.
- `qwen3-coder:30b` hajmi 19 GB. Kod uchun yaratilgan, unga 24 GB yoki undan koʻp kerak.

Nomi `-cloud` bilan tugaydigan modellar sizning kompyuteringizda ishlamaydi. Ollama ularni oʻz serverlarida ishlatadi va matningiz kompyuterdan chiqadi.

## Ishga tushiring va qayerda ishlayotganini koʻring

```bash
ollama pull qwen3:8b
ollama run qwen3:8b
ollama ps
```

Birinchi buyruq modelni yuklab oladi, ikkinchisi chatni ochadi. Model yuklangan paytda uchinchisini boshqa terminalda bajaring. `PROCESSOR` ustuni model qayerda ishlayotganini koʻrsatadi. U yerda `100% GPU` boʻlsa yaxshi. Katta qismi CPUda boʻlsa, kichikroq model oling.

## Kontekst: model nega faylingizni unutadi

Kontekst model bir vaqtda koʻradigan hamma narsadir: vazifangiz, oʻqilgan fayllar va uning oʻz javoblari. Xotirasi 24 GBdan kam videokartada Ollama taxminan 4000 tokendan boshlaydi. Bu bitta oʻrtacha fayl atrofida. Qolgani sigʻmasa, model shikoyat qilmaydi. U shunchaki boshini hech qachon koʻrmagandek javob beradi.

[Ollama maslahatiga koʻra](https://docs.ollama.com/context-length), kod bilan ishlash uchun kamida 64 000 token kerak. Hajmni Ollama dasturi sozlamalarida oʻzgartirasiz. Katta kontekstga koʻproq xotira kerak, shuning uchun keyin model qayerda ishlayotganini yana tekshiring.

Videokarta bunga yetmasa, kichikroq vazifalar bering: bitta fayl, bitta oʻzgarish, keyin yangi vazifa.

## Kichik model nimani yaxshi qiladi

- Funksiya yoki xato xabarini tushuntiradi.
- Ishlab turgan kod uchun test yozadi.
- Nomlarni almashtiradi va bitta faylda sodda oʻzgarishlar qiladi.
- Muntazam ifoda yoki qisqa skript yozadi.

Koʻp fayldagi oʻzgarishlar, kam uchraydigan kutubxonalar va koʻp qadamli uzun vazifalar unga qiyinroq. U funksiyalarni ham koʻproq oʻylab topadi, shuning uchun [har bir oʻzgarishni](/guides/review-an-ai-change/) oʻqing va testlarni ishga tushiring.

## Bu haqiqatan ham maxfiymi

Ollama yozishicha, model kompyuteringizda ishlaganda u soʻrovlaringizni koʻrmaydi. Matnni tashqariga ikki narsa yuborishi mumkin: `-cloud` modeli va yordamchiga oʻzingiz ulagan vosita, masalan internetdan qidirish. Ularsiz tarmoq kabelini sugʻurib ham ishlashda davom etsa boʻladi.

## Klosterda bu qanday ishlaydi

Ollamani ishga tushiring, Kloster AI Studio ichida uni tanlang va **Modellarimni topish** tugmasini bosing. Kalit ham, hisob ham kerak emas.

Kontekst hajmini dastur oʻzi belgilaydi. U taxminan 16 000 tokendan boshlaydi va vazifa talab qilsa 131 000 gacha oshiradi, shuning uchun Ollamada hech narsani oʻzgartirish shart emas. Hajm oshganda Ollama modelni qaytadan yuklaydi va oʻsha qadam uzoqroq davom etadi. Ollama oʻz serverlarida ishlatadigan modellar koʻrsatilmaydi.

LM Studio ishlatsangiz, **Boshqa** variantini tanlang. Uning manzili roʻyxatda tayyor. Ikkalasi haqida batafsil [modelni ulash haqidagi qoʻllanmada](/guides/connect-an-ai-provider/).
