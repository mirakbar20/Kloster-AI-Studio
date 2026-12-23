---
title: Parol va kalitlarni sunʼiy intellektga yubormaslik
description: Maxfiy maʼlumot soʻrovga qanday tushadi, loyihani qanday sozlash kerak va biror narsa chiqib ketsa, nima qilish kerak.
---

AI modeliga yuborgan hamma narsangiz kompyuteringizdan chiqib ketadi. Model egasi uni oladi va shartlarida yozilgan muddatcha saqlaydi. Kodning koʻp qismi uchun bu muammo emas. Parol uchun esa muammo, maxfiy maʼlumotlar esa soʻrovlarga oʻylaganingizdan koʻproq, odatda tasodifan tushib qoladi.

## Ular qayerdan tushadi

- **Qoʻshilgan fayllar.** Bitta sozlama haqida soʻrash uchun faylni qoʻshasiz. Baza paroli toʻrt qator pastda turadi.
- **Terminal natijasi.** Xatoni nusxalab qoʻyasiz. Xatoning tepasida dastur hamma muhit oʻzgaruvchilarini chiqargan boʻladi.
- **Jurnallar.** Soʻrovlar jurnalida sarlavha yoki manzil ichida tokenlar koʻp uchraydi.
- **Ulanish satrlari.** `postgres://app:hunter2@db.example.com/shop` manzilga oʻxshaydi, lekin ichida parol bor.
- **Test va misollar.** Ikki yil oldin kimdir haqiqiy kalitni «hozircha» deb qoʻyib ketgan.

Fayllarni oʻzi oʻqiydigan yordamchi yana bitta yoʻl qoʻshadi: maxfiy fayl kerakli koʻrinsa, uni ochishi mumkin.

## Loyihani sir chiqishi qiyin boʻladigan qilib sozlang

1. Maxfiy maʼlumotni `.env`, `*.pem`, `credentials.json` kabi odatiy nomli fayllarda saqlang. Dasturlar bu nomlarni taniydi va chetlab oʻtadi.
2. Repozitoriyga haqiqiy qiymatlarsiz namuna fayl qoʻying. `.env.example` qanday sozlamalar borligini koʻrsatadi, asl faylni ochishga hojat qolmaydi.
3. Kodda maxfiy qiymatlarni muhit oʻzgaruvchilaridan oʻqing. Shunda kod faylini bemalol ulashsa boʻladi.
4. Haqiqiy fayllarni `.gitignore` ga birinchi xatodan keyin emas, birinchi kunning oʻzida qoʻshing.

## Matnni qoʻyishdan oldin tozalang

Uni bir marta boshidan oxirigacha oʻqing. Uzun tasodifiy satrlarni, `key`, `token`, `secret` va `password` soʻzlarini hamda manzilda ikki nuqtadan keyin turgan narsani qidiring. Qiymatni almashtiring, shaklini qoldiring:

```text
Authorization: Bearer [olib tashlandi]
postgres://app:[olib tashlandi]@db.example.com/shop
```

Yordam berish uchun modelga shakl kerak. Qiymatning oʻzi hech qachon kerak emas.

## Maxfiy maʼlumot chiqib ketgan boʻlsa

Yozishmani oʻchirish uni qaytarmaydi. Uni endi hamma biladi deb hisoblang:

1. Yangisini yarating va ishga tushiring.
2. Eskisini bergan xizmatda uni oʻchirib qoʻying.
3. Oʻsha xizmatda shu vaqt ichidagi harakatlar jurnalini koʻring.
4. U soʻrovga qanday tushganini aniqlang va shu yoʻlni yoping.

Aynan shu tartibda qiling. Aybdorni qidirish kutib turadi. Eski kalit kuta olmaydi.

## Klosterda bu qanday ishlaydi

Odatda maxfiy maʼlumot turadigan fayllar fayllar roʻyxatida koʻrinmaydi. Ularni ochib ham, qoʻshib ham boʻlmaydi, yordamchi ularni oʻqiy olmaydi. Roʻyxatda `.env` fayllari, yopiq kalitlar, bulut va paket menejerlariga kirish maʼlumotlari, parollar bazalari, Terraform holati va bularning zaxira nusxalari bor. `.example` bilan tugaydigan fayllar koʻrinib turadi.

Buyruq natijasida dastur maʼlum turdagi tokenlarni qidiradi va matn saqlanishi yoki yuborilishidan oldin ularni olib tashlaydi. Faqat maʼlum turlari topiladi. Oddiy soʻzga oʻxshagan parol oʻtib ketadi, shuning uchun matnni oʻqib chiqish maslahati kuchida qoladi.

Oʻz kalitingiz tizimning parollar omborida saqlanadi. Saqlaganingizdan keyin dastur uni qayta koʻrsatmaydi.
