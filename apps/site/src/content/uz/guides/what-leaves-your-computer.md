---
title: Kompyuteringizdan nima chiqib ketadi
description: Kloster kompyuterda nimani saqlaydi, model egasiga nimani yuboradi va bularni qanday oʻchirish mumkin.
---

Kloster AI Studio kompyuteringizda ishlaydi va maʼlumotlarini ham oʻsha yerda saqlaydi. Lekin bir qismi tashqariga chiqadi, chunki model boshqa joyda ishlaydi. Dasturni qaysi loyihalarda ishlatishni hal qilishingiz uchun bu yerda ikkala tomon ham yozilgan.

## Kompyuteringizda nima qoladi

- **Loyiha fayllari.** Dastur ularni siz tanlagan papkadan oʻqiydi. Loyihani hech qayerga yuklamaydi va nusxalamaydi.
- **Yozishmalar, model ishi va buyruqlar natijasi.** Hammasi foydalanuvchi profilingizdagi bitta `kloster.db` baza faylida turadi. Qoʻshilgan rasmlar ham shu yerda.
- **Kalitlaringiz, jumladan MCP-serverlar kalitlari.** Ular tizimning parollar omborida.
- **MCP-serverlaringiz va skilllaringiz.** Serverlar roʻyxati va har bir skill nusxasi oʻsha bazada turadi.
- **Sozlamalaringiz,** masalan dastur tili.

- **Muammolarning qisqa roʻyxati.** Biror narsa ishlamasa, dastur vaqtni, oʻz versiyasini va xato kodini yozib qoʻyadi. Loyihangiz kodi, kalitlar va xabarlar unda yoʻq. Koʻpi bilan 50 ta yozuv 30 kun saqlanadi.
- **Bazaning yangilanishdan oldingi nusxasi,** agar yangilanish bazani oʻzgartirsa. 30 kun oʻtgach, dastur uni ochilganda oʻchiradi.

{{#accounts-only}}Kloster hisobini ochish mumkin, lekin dasturning ishlashi uchun u kerak emas. Hisobga kirsangiz, serverimiz pochta va IP manzilingizni oladi, vazifalar, fayllar va kalitlarni esa hech qachon olmaydi.{{/accounts-only}}{{#no-accounts}}Kloster hisobi yoʻq.{{/no-accounts}} Dastur statistika va nosozlik hisobotlarini yubormaydi. Yordam kerak boʻlsa, **Sozlamalar**, keyin **Yordam** boʻlimini oching. **Muammo haqida xabar berish** qismida matnni oʻqing, soʻng nusxalang yoki **Email yozish** tugmasini bosing: matn pochta dasturingizda ochiladi. Oʻzingiz yubormaguningizcha hech narsa ketmaydi.

## Model egasiga nima ketadi

Xabar yuborganingizda dastur siz tanlagan kompaniyaga quyidagilarni yuboradi:

- Savol usulida: xabaringiz, suhbatdagi oldingi xabarlar va siz qoʻshgan fayllar nusxasi
- Tahrir va Topshiriq usullarida: xabaringiz, qoʻshilgan fayllar nomi, loyiha nomi, uning eng yuqori papkasidagi fayllar roʻyxati va model oʻqishni soʻragan har bir fayl qismi
- qarorlaringiz natijasi: qaysi oʻzgarishlar yozilgani va siz ishga tushirgan buyruqlar nima chiqargani
- Tahrir va Topshiriq usullarida: yoqilgan MCP-serverlar va skilllarning nomi, tavsifi va vositalari, model oʻqigan skilllar va serverlar javobi
- Tahrir va Topshiriq usullarida: model oʻsha ishning oldingi qadamlarida oʻzi uchun yozgan qaydlar. Odatda ular faqat model egasi oʻqiy oladigan shaklda keladi va u ularni qaytarib kutadi. Dastur ularni ish tugaguncha bazada saqlaydi, keyin oʻchiradi.
- siz qoʻshgan rasmlar va loyihangizdagi `AGENTS.md` yoki `CLAUDE.md` faylining qoidalari
- Tahrir va Topshiriq usullarida: siz yoki avtopilot ruxsat bergan internet sahifalarining matni

Bu maʼlumot sozlamalaringizdagi model manziliga boradi. Keyin nima boʻlishini model egasi hal qiladi. Uning shartlaridan ikki narsani oʻqing: soʻrovlar qancha saqlanadi va ular modelni oʻrgatishga ishlatiladimi. API uchun qoidalar koʻpincha oʻsha kompaniyaning chat saytidagidan farq qiladi. OpenRouter kaliti bilan maʼlumot OpenRouterga, undan esa tanlangan model ishlayotgan kompaniyaga boradi.

## MCP-serverlar nima oladi

**Sozlamalar**ning **MCP-serverlar** boʻlimida oʻzingiz qoʻshmaguningizcha ular yoʻq. Keyin model serverdan biror amalni soʻrashi mumkin, masalan qidirishni yoki yangi yozuv ochishni. Server, amal va barcha maʼlumotni yuborishdan oldin koʻrasiz. Avtopilot ularni soʻramasdan yuboradi.

Internetdagi server shu maʼlumotni, unga kiritgan kalitlaringizni va IP manzilingizni oladi. Kompyuteringizdagi server — bu barcha huquqlaringiz bilan ishlaydigan dastur: u fayllarni oʻzi oʻqiy oladi va tarmoqqa chiqa oladi, Kloster uni cheklamaydi. Faqat ishonchli serverlarni qoʻshing, keraksizlarini oʻchiring.

## Saytlar nima oladi

Tahrir va Topshiriq usullarida model internetdagi sahifani oʻqishni soʻrashi mumkin. Biror narsa yuborilishidan oldin butun manzilni koʻrasiz. Avtopilot uni soʻramasdan ochadi. Sayt sahifa manzilini, IP manzilingizni, dastur nomi va versiyasini oladi, cookie va hisoblaringizni olmaydi. Manzilda loyihangizdan soʻzlar boʻlishi mumkin, shuning uchun uni oxirigacha oʻqing.

## GitHub nimani koʻradi

Oʻrnatgichimizdan oʻrnatilgan dastur ochilganda va har 12 soatda GitHubdan yangi versiya bor-yoʻqligini soʻraydi. Soʻrovda versiyangiz, tizimingiz va siz haqingizda hech narsa yoʻq. Har qanday veb-server kabi GitHub IP manzilingizni koʻradi. «Yangilash va qayta ochish» tugmasini bossangiz, dastur yangi versiyani GitHubdan yuklab oladi. Oʻzicha hech narsa oʻrnatmaydi.

Bu qidiruvni sozlamalarning «Yangilanishlar» boʻlimida oʻchirish mumkin. Koddan oʻzingiz yigʻgan dastur hech qachon qidirmaydi.

## Havolalar bilan nima boʻladi

Javobdagi havola brauzeringizda ochiladi, lekin faqat siz ruxsat bersangiz. Avval tizim saytni va butun manzilni koʻrsatadi. Uni oʻqing: model manzilga loyihangizning bir qismini qoʻshib qoʻygan boʻlishi mumkin, sayt esa uni oladi.

## Nimalar yuborilmaydi

Odatda maxfiy maʼlumot turadigan fayllar modelga koʻrsatilmaydi va ularni qoʻshib boʻlmaydi. Maʼlum turdagi tokenlar buyruq natijasidan olib tashlanadi. Ikkalasi ham teshigi bor himoya toʻri. Ular nimani oʻtkazib yuborishi [«Parol va kalitlarni sunʼiy intellektga yubormaslik»](/guides/keep-secrets-out-of-prompts/) qoʻllanmasida yozilgan.

## Baza qayerda turadi

| Tizim   | Papka                                             |
| ------- | ------------------------------------------------- |
| Windows | `%APPDATA%\ai.kloster.studio`                     |
| macOS   | `~/Library/Application Support/ai.kloster.studio` |
| Linux   | `~/.local/share/ai.kloster.studio`                |

**Baza shifrlangan** (0.2.5 versiyadan boshlab). Kalit tizimingizning parollar omborida saqlanadi. **Sozlamalar → Xavfsizlik** boʻlimida tiklash faylini saqlab qoʻyishingiz mumkin: usiz va kalitsiz tarixni ochib boʻlmaydi, masalan tizim qayta oʻrnatilgandan keyin. Bu faylni alohida saqlang va hech kimga koʻrsatmang. Shifrlash sizning foydalanuvchingiz nomidan ishlayotgan boshqa dasturlardan himoya qilmaydi, chunki ular ham parollar omboriga murojaat qila oladi. Parollar ombori boʻlmagan kompyuterda (Linuxda shunday boʻlishi mumkin) baza oʻqiladigan holda qoladi va **Sozlamalar → Xavfsizlik** buni aytadi. BitLocker yoki FileVault kabi disk shifrlashni baribir yoqib qoʻygan maʼqul.

## Maʼlumotlaringizni oʻchirish

- Bitta vazifani xabarlari bilan oʻchirish uchun uni ochib, nomi yonidagi savat belgisini bosing. Dastur oxirgi 30 kunda yangilangan boʻlsa, vazifa yangilanishdan oldingi nusxada qolgan boʻlishi mumkin. Bu yuqoridagi papkadagi `kloster-before-update.db` fayli, uni oʻchirsangiz boʻladi.
- Muammolar roʻyxatini oʻchirish uchun sozlamalarning **Yordam** boʻlimida **Roʻyxatni tozalash** tugmasini bosing.
- Hammasini oʻchirish uchun dasturni yoping va yuqoridagi papkani oʻchiring. Keyin tizimning parollar omboridan `ai.kloster.studio` bilan boshlanadigan yozuvlarni olib tashlang.

Kompyuterdagi maʼlumotni oʻchirish model egasi saqlaganini oʻchirmaydi. Buning uchun uning oʻz sozlamalaridan foydalaning.

## Ishxonada ishlatishdan oldin

Kod kimga tegishli ekanini va uning qismlarini tanlagan kompaniyangizga yuborish mumkinligini soʻrang. Koʻp tashkilotlarda ruxsat berilganlar roʻyxati bor. Hech biriga ruxsat boʻlmasa, kompyuteringizdagi model toʻgʻri keladi: mahalliy server bilan soʻrovlar kompyuterdan chiqmaydi.
