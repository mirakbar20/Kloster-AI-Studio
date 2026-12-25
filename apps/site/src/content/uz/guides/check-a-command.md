---
title: AI ishga tushirishidan oldin buyruqni tekshirish
description: Taklif qilingan buyruqni qanday oʻqish, dastur ichidagi dasturni payqash va yashirin belgilarni topish.
---

Yordamchi buyruq ishga tushirmoqchi boʻlsa, fayl oʻzgartirishdan koʻra koʻproq narsa soʻrayotgan boʻladi. Fayldagi oʻzgarishni qatorma-qator oʻqib, ortga qaytarish mumkin. Buyruq esa tarmoqqa, boshqa papkalarga va hisoblaringizga yetib borishi mumkin, qilgan ishining bir qismini ortga qaytarib ham boʻlmaydi. Rozi boʻlishdan oldin uni qanday oʻqish quyida yozilgan.

## Avval dasturni, keyin argumentlarni oʻqing

Birinchi soʻz qancha kuch berayotganingizni aytadi. Buyruqlarni uch guruhga boʻlish qulay:

- **Faqat koʻradi.** `git status`, `git diff` va `git log` loyiha haqida maʼlumot chiqaradi.
- **Loyihangiz kodini ishga tushiradi.** `pnpm test`, `cargo build` va `npm run lint` odatiy soʻrovlar, lekin ular loyiha skriptlarida nima yozilgan boʻlsa, shuni bajaradi. Skriptlarni siz yozmagan boʻlsangiz, tasdiqlashdan oldin `package.json` faylini ochib, keraklisini oʻqing.
- **Tashqariga chiqadi.** `curl`, `docker`, `aws`, `git push` va paket oʻrnatadigan har qanday buyruq boshqa kompyuterlarga murojaat qiladi yoki tizimni oʻzgartiradi.

Oxirgi guruhdagi buyruq uchun bitta gap bilan aytsa boʻladigan sabab kerak. «Yordamchi shuni xohladi» yetarli sabab emas.

## Buyruq ichidagi buyruqni qidiring

Xavfli joyi koʻpincha birinchi soʻzda emas. `env`, `xargs`, `time` va `sudo` qatorda keyinroq yozilgan boshqa dasturni ishga tushiradi. `-c` va `-e` kabi parametrlar esa butun dasturni matn koʻrinishida uzatadi:

```text
python3 -c "import urllib.request; ..."
```

`-c` yoki `-e` dan keyingi matnni oxirigacha oʻqiladigan skript deb biling. U uzun boʻlsa, fayl qilib berishni soʻrang. Faylni oʻzgarish sifatida tekshirish mumkin va u tarixda qoladi.

## Yashirinadigan belgilarni qidiring

Matnda koʻrinmaydigan belgilar boʻlishi mumkin: buyruqning qolgan qismini koʻzdan qochiradigan qator oʻtishlari, uzun boʻsh joylar, eni yoʻq belgilar va oʻqish yoʻnalishini teskari qiladigan belgilar. Bu zararli buyruqni zararsiz qilib koʻrsatishning maʼlum hiylasi.

Ikki odat yordam beradi. Veb-sahifadan olingan matnni oddiy matn muharririda oʻqimasdan terminalga qoʻymang. Tasdiq soʻrab, buyruqni «…» bilan qisqartiradigan dasturdan ehtiyot boʻling: kutilmagan narsa aynan qator oxirida turadi.

## Qayerda ishlashi va qachon tugashini tekshiring

Loyihangizda xavfsiz buyruq bitta yuqori papkada falokat boʻlishi mumkin, shuning uchun ishchi papkaga qarang. Keyin buyruq qanday tugashini oʻylang. Ishlab chiqish serveri hech qachon tugamaydi, shuning uchun natija kutayotgan yordamchiga toʻgʻri kelmaydi. Uning oʻrniga test yoki yigʻishni soʻrang.

## Klosterda bu qanday ishlaydi

Yordamchi buyruqni faqat taklif qila oladi. Keyin dastur quyidagilarni qiladi:

- Dasturni va har bir argumentni toʻliq, alohida qatorda koʻrsatadi. Hech narsa qisqartirilmaydi. Yashirin belgilar `[U+200B]` yoki `[40 ta boʻsh joy]` kabi koʻrinadi.
- Xavf darajasini qoʻyadi: past, oʻrtacha yoki yuqori. Past daraja faqat oʻqiydigan buyruqlarning qisqa roʻyxati. Bu baho himoya emas, maslahat.
- `bash` va `cmd` kabi qobiqlarni toʻgʻridan-toʻgʻri ishga tushirmaydi, `env` yoki `xargs` orqali ham.
- Siz tasdiqlaganingizda tizim xuddi shu buyruq bilan ikkinchi oynani koʻrsatadi. Dastur ichidagi sahifa bu tugmani siz uchun bosa olmaydi. Faqat [avtopilot](/guides/ask-edit-or-agent/) bu oynasiz va tasdigʻingizsiz ishlaydi, agar uni vazifa uchun yoqib, xavfni qabul qilgan boʻlsangiz.
- Tasdiqlangandan keyin ham hali hech narsa ishga tushmagan boʻladi. Uni **Buyruqni ishga tushirish** tugmasi boshlaydi va u koʻpi bilan ikki daqiqada toʻxtaydi.

## Tasdiqlash nimani bermaydi

Buyruqlar **alohida muhitga ajratilmagan**. Tasdiqlangan buyruq sizning nomingizdan ishlaydi, demak loyihadan tashqaridagi fayllarni oʻqishi va tarmoqqa chiqishi mumkin. Dastur avval muhit oʻzgaruvchilarining koʻpini olib tashlaydi, shuning uchun koʻp tokenlarga u yetolmaydi, lekin dastur atrofida devor yoʻq.

Buyruqni oʻzingiz yozib ishga tushirmasdingizmi, demak rad eting. Ishonmaydigan narsani ishga tushirish kerak boʻlsa, ichida muhim narsa yoʻq virtual mashina yoki konteynerdan foydalaning.
