---
title: AI yozgan oʻzgarishni tekshirish
description: Qaysi tartibda oʻqish, tekshiriladigan besh narsa va qachon hammasini tashlab, qaytadan boshlagan maʼqul.
---

Yordamchi bir necha soniyada qirq qator yozadi. Ularni diqqat bilan oʻqishga bir necha daqiqa ketadi va oʻzgarish yaxshimi, yoʻqmi, aynan shu daqiqalar hal qiladi. Bu yerda vaqtingiz xato ehtimoli eng koʻp joylarga ketadigan oʻqish tartibi yozilgan.

## Koddan emas, fayllar roʻyxatidan boshlang

Biror qatorni oʻqishdan oldin qaysi fayllar oʻzgarganiga qarang va har birini kutganmidingiz, oʻylab koʻring. Siz kirish formasiga tekshiruv qoʻshishni soʻragansiz. Formaning oʻzgarishi kutilgan. Yigʻish sozlamalarining oʻzgarishi esa yoʻq, undagi har bir qator chiroyli koʻrinsa ham.

Kutilmagan fayl odatda uch narsadan birini bildiradi:

- Vazifa noaniq edi va yordamchi uni kengaytirdi.
- Yordamchi xatoga duch keldi va xato yoʻqolishi uchun boshqa narsani oʻzgartirdi.
- Loyihada yordamchiga siz soʻramagan ishni buyurgan matn bor.

Uchala holatda ham avval shu faylni rad eting va u nega kerak boʻlganini soʻrang. Qolganini keyin qabul qilsangiz boʻladi.

## Avval oʻchirilgan, keyin qoʻshilgan qatorlarni oʻqing

Qoʻshilgan qatorlar oson yoqadi, chunki oʻzini oʻzi tushuntiradi. Dasturning ishi esa oʻchirilgan qatorlarda yoʻqoladi. Har bir oʻchirilgan qator nima qilganini ayting va bu ish endi qayerda bajarilishini toping. Topa olmasangiz, bu yo xato, yo hech kim soʻramagan tozalash.

Oʻchirilgan tekshiruvlar, xatolarni ushlash va testlarga ikki marta qarang. Oʻtmagani uchun oʻchirilgan test notoʻgʻri oʻzgarishni tayyor qilib koʻrsatadigan eng koʻp uchraydigan yoʻllardan biri.

## Qoʻshilgan kodda besh narsani tekshiring

1. **Chekka holatlar.** Boʻsh, juda uzun va umuman yoʻq qiymat bilan nima boʻladi?
2. **Mavjud boʻlmagan nomlar.** Baʼzan model nomi toʻgʻri eshitiladigan, lekin aslida yoʻq funksiya yoki parametrni chaqiradi. Muharrir yoki tiplarni tekshirish vositasi ularni koʻzingizdan tezroq topadi.
3. **Yoʻqolib qolgan xatolar.** Oddiy qiymat qaytaradigan `catch` blokini va nosozlikni yashiradigan standart qiymatlarni qidiring.
4. **Yangi bogʻliqliklar.** Har biri notanish odam yozgan kod. Nomi toʻgʻri yozilganini va u kerakmi, tekshiring.
5. **Takrorlar.** Loyihada shunday funksiya allaqachon bor boʻlishi mumkin. Yordamchidan uni qidirishni soʻrang.

## Mashina tekshira oladigan narsani mashina tekshirsin

Oʻzgarish yozilgach, tiplarni tekshirish va testlarni ishga tushiring hamda chiqqan matnning oxirgi qatorlarini oʻzingiz oʻqing. Suhbatdagi «Hamma testlar oʻtdi» degan gap natija emas, shunchaki gap. Yordamchi test qoʻshgan boʻlsa, yangi kodni bir marta ataylab buzing va test oʻtmasligiga ishonch hosil qiling.

## Klosterda bu qanday ishlaydi

Tahrir va Topshiriq usullarida har bir oʻzgargan fayl suhbatda alohida qator boʻlib chiqadi. Qatorni ochsangiz, oʻzgarishlar qator raqamlari bilan koʻrinadi. Keng oynada ular suhbat yonida turadi. Uzun oʻzgarmagan qismlar yigʻilgan boʻladi va nechta qator yashiringani koʻrinadi.

Vazifa uchun avtopilotni yoqmagan boʻlsangiz, keyin ikkita alohida qadam bor:

1. **Oʻzgarishni tasdiqlash** qaroringizni yozib qoʻyadi. Diskdagi fayl hali eskicha.
2. **Faylga yozish** faylning oʻzini oʻzgartiradi.

Ikkinchi qadam bir nechta faylni tasdiqlab, yana bir oʻylab, baribir toʻxtay olishingiz uchun kerak. Yozishdan oldin dastur faylni oʻzgarish tayyorlangan versiya bilan solishtiradi. Oraliqda faylni siz yoki boshqa dastur oʻzgartirgan boʻlsa, u yozmaydi va sizning tahriringiz yoʻqolmaydi.

Oʻzgarishni rad etsangiz, qayta soʻraganda sababini ayting. Tahrir va Topshiriq usullarida yangi ish faqat yangi xabaringizdan boshlanadi, shuning uchun vazifani takrorlab, sababini qoʻshing: «Email tekshiruvi `validate.ts` da boʻlishi kerak, u yerda allaqachon bor.»

## Qachon toʻxtab, qaytadan boshlash kerak

Uch marta tuzatish soʻrasangiz-u, oʻzgarish kattalashaversa, hammasini rad eting. Vazifani bilib olganlaringiz bilan qaytadan yozing: qaysi faylga tegish, qaysi funksiyadan foydalanish va qanday natija kerakligi. Ikkinchi marta boshlash koʻpincha toʻrtinchi marta tuzatishdan tezroq.
