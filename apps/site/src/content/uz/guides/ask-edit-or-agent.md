---
title: Savol, Tahrir yoki Topshiriq usulini tanlash
description: Har bir usulda model nimani koʻradi va taklif qila oladi hamda vazifangizga qaysi biri mos.
---

Kloster AI Studioda model bilan uch xil usulda ishlash mumkin. Ular model nimani koʻrishi va nimani taklif qila olishi bilan farq qiladi. Uchalasida ham siz boshqacha qaror qilmaguningizcha yoki avtopilotni yoqmaguningizcha fayllar oʻzgarmaydi.

## Savol: kodni tushunish

Bu suhbat. Model xabarlaringizni va siz qoʻshgan fayllarni koʻradi hamda matn bilan javob beradi. U loyihadan qidira olmaydi, fayl oʻzgartira olmaydi va buyruq taklif qila olmaydi.

Bu usul quyidagilar uchun qulay:

- funksiya yoki xato xabarini tushunish
- masalani yechishning ikki yoʻlini solishtirish
- oʻzingiz yozgan kod haqida yana bir fikr eshitish

Loyihadan toʻrttagacha matnli fayl qoʻshish mumkin, har biri 32 KB gacha. Model faylning siz qoʻshgan paytdagi nusxasini oladi. Keyin faylni oʻzgartirsangiz, uni qaytadan qoʻshing. Tahrir va Topshiriq usullarida qoʻshilgan fayl koʻrsatkich vazifasini bajaradi: model faqat nomini oladi va faylni oʻzi oʻqiydi.

Rasm ham qoʻshish mumkin: 3 MB gacha PNG, JPEG yoki WebP, yoki uni `Ctrl+V` bilan qoʻying (Macda `Cmd+V`). Barcha usullarda model rasmning oʻzini oladi. Rasmni hamma model ham koʻra olmaydi. Model egasi sizniki koʻra olmasligini bildirsa, dastur sizni ogohlantiradi.

## Tahrir: bitta aniq oʻzgarish

Bu usulda model atrofga ham qaray oladi: loyiha papkasi ichida fayllar roʻyxatini oladi, qidiradi va fayl qismlarini oʻqiydi. Keyin oʻzgarishlarni taklif qiladi. Buyruq ham taklif qilishi mumkin, masalan testlarni ishga tushirishni.

Bu yerda ish qisqa: modelga koʻpi bilan oʻn marta murojaat qilinadi va fayllar bilan 40 tagacha amal bajariladi. Bitta gap bilan aytsa boʻladigan ish uchun shu yetadi:

- «Buyurtmalar sahifasiga yuklanish belgisini qoʻsh.»
- «Bu parametr nomini oʻzgartir va u ishlatilgan hamma joyni yangila.»

## Topshiriq: bir necha qadamli ish

Imkoniyatlar oʻsha, joy koʻproq: 25 tagacha murojaat va 100 tagacha amal. Model avval qisqa reja tuzadi. Uni suhbatdagi **Batafsil** tugmasi ostida oʻqish mumkin.

Ishni boshlashdan oldin model biror narsani aniqlashi kerak boʻlsa, shu usulni tanlang:

- «Bu test nega Windowsda oʻtmayotganini top va tuzat.»
- «Sana bilan ishlaydigan funksiyalarni bitta faylga yigʻ, importlar buzilmasin.»

## MCP-serverlar va skilllar

Tahrir va Topshiriq usullarida modelga koʻproq imkoniyat berish mumkin. Ikkalasi ham **Sozlamalar**da qoʻshiladi, boshida u yer boʻsh.

- **MCP-server** yangi vositalar beradi, masalan brauzer, maʼlumotlar bazasi yoki GitHub uchun. Har bir amal buyruq kabi tasdigʻingizni kutadi. Server bajargan ishni Kloster qaytara olmaydi.
- **Skill** — bir turdagi ish uchun yoʻriqnoma, masalan kodni tekshirish uchun. Model uni vazifaga mos kelganda oʻqiydi. Uni oʻzingiz yozishingiz yoki `SKILL.md` fayli bor papkani qoʻshishingiz mumkin.

## Internetdagi sahifalar

Tahrir va Topshiriq usullarida model ochiq sahifani, masalan hujjatlarni oʻqishni soʻrashi mumkin. Avval butun manzilni koʻrasiz va uni buyruq kabi tasdiqlaysiz. Keyin dastur sahifani saytlardagi hisoblaringizsiz ochadi va matnini modelga beradi. Oʻz tarmogʻingiz ichidagi manzillar ochilmaydi. Model internetda oʻzi qidira olmaydi, buning uchun MCP-server qoʻshing.

## Loyihangiz qoidalari

Loyiha bilan qanday ishlash kerakligini uning asosiy papkasidagi `AGENTS.md` yoki `CLAUDE.md` fayliga yozing, masalan testlar qanday ishga tushirilishini. Dastur uni uchala usulda ham modelga beradi. Ikkala fayl ham boʻlsa, `AGENTS.md` olinadi. Qoidalar sizning tasdigʻingizni bekor qila olmaydi.

## Qaysi birini tanlash kerak

| Nima qilmoqchisiz                                            | Usul      |
| ------------------------------------------------------------ | --------- |
| Biror narsani tushunmoqchiman                                | Savol     |
| Oʻzgartirmoqchiman va joyini bilaman                         | Tahrir    |
| Oʻzgartirmoqchiman, lekin model avval qidirib koʻrishi kerak | Topshiriq |

Ishonchingiz komil boʻlmasa, Savoldan boshlang. U eng kam token sarflaydi va javobi koʻpincha vazifani qolgan ikki usul uchun qanday yozishni ham aytib beradi.

## Yuborganingizdan keyin nima boʻladi

Savol usulida javob soʻzma-soʻz chiqadi va uni istalgan payt toʻxtatish mumkin. Toʻxtatilgan yoki xato bilan tugagan javob ostida **Qayta urinish** tugmasi turadi. Javob uzunlik chegarasiga yetgan boʻlsa, dastur buni aytadi va **Javobni davom ettirish** tugmasini koʻrsatadi.

Tahrir va Topshiriq usullarida ish suhbatning oʻzida koʻrinadi. Qaroringiz kerak boʻlganda taklif qilingan barcha fayl va buyruqlar roʻyxati chiqadi. Har biri ikki qadamdan oʻtadi: avval tasdiqlaysiz, keyin **Faylga yozish** yoki **Buyruqni ishga tushirish** tugmasi uni bajaradi. Hal qiladigan narsa qolmagach, **Davom etish** tugmasi natijalarni modelga qaytaradi.

Murojaatlar yoki amallar tugasa, ish toʻxtab turadi. **Davom etish** yana nechtasini berishini dastur aytadi, davom ettirishga arziydimi, siz hal qilasiz.

Ish kutib turganda dasturni yopsangiz boʻladi. Keyingi safar ochganingizda vazifa bosh sahifadagi **Sizni kutmoqda** roʻyxatida turadi.

Yozilgan oʻzgarish haqida fikringiz oʻzgardimi? **Oʻzgarishni qaytarish** tugmasi faylni vazifadan oldingi holatiga qaytaradi. Fayl shundan keyin oʻzgartirilgan boʻlsa, oʻz holicha qoladi.

## Avtopilot: har qadamda soʻramasdan

Avtopilot xabar maydoni ostidagi tugma bilan yoqiladi. Uni oʻzingiz yoqib, xavfni qabul qilmaguningizcha u oʻchiq turadi. Yoqilganda dastur taklif qilingan har bir oʻzgarish, buyruq va MCP-server amalini oʻzi tasdiqlaydi va bajaradi, tizimning ikkinchi oynasini koʻrsatmaydi va natijalarni modelga qaytaradi. Model soʻragan sahifalarni ham oʻzi oʻqiydi.

U faqat siz yoqqan vazifada va faqat shu vazifa ekranda ochiq turganda ishlaydi. Oʻzgarish yoki buyruq bajarilmasa, siz buyruqni toʻxtatsangiz, natija nomaʼlum boʻlsa yoki dasturni yopsangiz, u oʻchadi. Murojaatlar yoki amallar tugasa, u sizni kutadi.

Buyruqlar loyiha papkasi bilan cheklanmagan. Avtopilotni faqat oʻzingiz ishonadigan loyihada va ishingiz Gitda yoki boshqa nusxada saqlangan boʻlsa yoqing.

## Narxi qancha

Dastur bepul. Oʻz kalitingiz bilan hisob ochish shart emas, model egasi tokenlar uchun oʻz narxi boʻyicha pul oladi. Koʻp fayl oʻqilsa, koʻp token ketadi, shuning uchun aniq yozilgan vazifa arzonroq tushadi.
