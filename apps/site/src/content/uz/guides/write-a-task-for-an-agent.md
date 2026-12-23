---
title: AI oxiriga yetkaza oladigan vazifa yozish
description: Har bir vazifaga kerak toʻrt narsa, vazifa qancha boʻlishi va qachon qaytadan boshlash kerakligi.
---

Bir necha qadamda ishlaydigan yordamchi bitta xabar bilan juda koʻp ish qilishi mumkin. Hamma qadamini notoʻgʻri narsaga sarflashi ham mumkin. Farq asosan xabarda. Maxsus soʻzlar kerak emas, lekin toʻrt narsa har safar yordam beradi.

## Qayerda, nima, qanday tekshirish va nimaga tegmaslikni ayting

Ikki vazifani solishtiring:

> Kirish formasini yaxshila.

> `src/auth/login-form.ts` faylida email notoʻgʻri yoki parol boʻsh boʻlsa, xato koʻrsat. Bizda bor `isEmail` funksiyasidan foydalan. Tarmoq kodiga tegma. Oxirida `src/auth` dagi testlarni ishga tushir.

Ikkinchisi uzunroq, lekin unda toʻrt narsani taxmin qilish shart emas: qaysi fayl, «yaxshila» nimani anglatadi, yangi funksiya yozish kerakmi va ish qachon tugaydi.

- **Qayerda.** Fayl yoki papkani ayting. Bilmasangiz, shunday deb yozing va avval topishni soʻrang: «Jami summa qayerda hisoblanishini top va biror narsani oʻzgartirishdan oldin menga ayt.»
- **Nima.** Tasavvuringizdagi kodni emas, foydalanuvchi yoki test koʻradigan natijani tasvirlang.
- **Qanday tekshirish.** Buyruqni ayting yoki bitta holatni yozing: «Mahsuloti yoʻq buyurtma 0,00 koʻrsatishi kerak.»
- **Nimaga tegmaslik.** Bitta qator sizni oʻzgaruvchilaringiz nomi ham almashtirilgan oʻzgarishdan saqlaydi.

## Tekshirsa boʻladigan darajada kichik qiling

Toʻgʻri oʻlcham yordamchi qila oladigan ish emas, siz diqqat bilan oʻqiy oladigan ishdir. Beshtadan koʻp fayl yoki ikki yuzdan koʻp oʻzgargan qator kutayotgan boʻlsangiz, vazifani boʻling. Qulay boʻlish yoʻli:

1. Avval tegiladigan fayllar bilan reja soʻrang. Rejani tuzating, bu arzon.
2. Keyin kodni ishlashini oʻzgartirmasdan koʻchiring.
3. Shundan soʻng ishlashini oʻzgartiring.

Bitta oʻzgarishda ham koʻchirish, ham yangi xatti-harakat boʻlsa, tekshirish qiyin, chunki har bir qator yangi koʻrinadi.

## Sababini ayting

«1000 dan qimmat buyurtmani ikkinchi marta tasdiqlatish kerak, chunki raqamni xato yozganlar pulini qaytarishni soʻrayapti.» Shunday yozsangiz, model siz unutgan holatga duch kelganda ham oqilona tanlaydi. Sababsiz esa vazifani soʻzma-soʻz bajaradi va shu yerda toʻxtaydi.

## Faktlarni boshingizda emas, vazifada saqlang

Yordamchi sinov serveri sekinligini, `utils-old.ts` tez orada oʻchirilishini yoki dushanba kuni dizayn oʻzgarganini bilmaydi. Yangi hamkasbingizga buni aytish kerak boʻlsa, vazifaga ham yozing. Doim toʻgʻri boʻladigan faktlarni bir marta yozish uchun loyihadagi faylga qoʻying.

## Davom ettirish yoki qaytadan boshlash

Uzun suhbatda eski xabarlar model oʻqiy oladigan joyni band qiladi va uni oldingi vazifaga tortadi. Mavzu oʻzgarsa, **Yangi vazifa** tugmasini bosing.

Ish notoʻgʻri ketsa, u bilan uzoq bahslashmang. Oʻzgarishlarni rad eting, birinchi xabarga yetishmagan faktni qoʻshing va qayta yuboring.

## Klosterda bu qanday ishlaydi

Topshiriq usulida har bir ishning chegarasi bor: modelga 25 tagacha murojaat va fayl oʻqish yoki qidirish kabi 100 tagacha amal. Tahrir usulida kamroq: oʻnta murojaat va 40 ta amal. Chegarada ish toʻxtab turadi, uni davom ettirishingiz mumkin. Siz kerak boʻlganda ham toʻxtab kutadi. Oʻzgarish va buyruqlar dasturni yopsangiz ham suhbatda qoladi, **Davom etish** esa oʻsha joydan boshlaydi.

Har bir ish oʻzi bilan yuborilgan xabardan boshlanadi va oldingi suhbatni oʻqimaydi. Shuning uchun har bir vazifani oʻzi yetarli qilib yozing, bitta suhbatdagi ikkinchisini ham.

Chegaralar ataylab qoʻyilgan. Har bir murojaat token sarflaydi, sigʻmagan vazifa esa koʻpincha ikkita vazifa boʻlishi kerak edi.
