---
title: Oʻz modelingizni ulash
description: OpenAI, Anthropic yoki Gemini kalitini qoʻshing yoki kompyuteringizdagi modelni ulang.
---

Kloster AI Studio ichida tayyor model yoʻq. Uni oʻz kalitingiz bilan ulaysiz va dastur model egasiga toʻgʻridan-toʻgʻri kompyuteringizdan murojaat qiladi. Oʻrtada Kloster serveri yoʻq.

## Nimalar kerak

Quyidagilardan biri:

- **OpenAI**, **Anthropic** yoki **Google Gemini** API kaliti
- **OpenAI API bilan mos** server manzili, kalit bilan yoki kalitsiz

API kaliti chat saytidagi obunadan boshqa narsa. Kalit dasturchilar uchun boʻlimda yaratiladi va uning haqi alohida olinadi. Ishni boshlashdan oldin oʻsha yerda oylik xarajat chegarasini qoʻying. Kutilmagan hisobdan saqlanishning eng oddiy yoʻli shu.

Kalitni quyidagi sahifalardan birida yarating va darhol nusxa oling, chunki odatda u faqat bir marta koʻrsatiladi:

- Claude uchun [platform.claude.com/settings/keys](https://platform.claude.com/settings/keys)
- ChatGPT ishlaydigan modellar uchun [platform.openai.com/api-keys](https://platform.openai.com/api-keys)
- Gemini uchun [aistudio.google.com/apikey](https://aistudio.google.com/apikey)

## Kalitni qoʻshing

Dastur birinchi ochilganda avval loyiha papkasini, keyin kalitni soʻraydi. Keyinroq xuddi shuni sozlamalarda qilasiz:

1. **Sozlamalar** ichidan **Modellar va kalitlar** boʻlimini toping.
2. Kalitni qoʻyib, **Ulash** tugmasini bosing. Dastur modellar roʻyxatini soʻraydi. Roʻyxat kelsa, kalit ishlayapti.
3. Pastdagi **Modellar** qismini ochib, bittasiga sinov savolini yuboring.
4. Yozish maydonida, bosh sahifada yoki vazifa ichida modelni tanlang.

Roʻyxat model egasidan keladi, shuning uchun yangi modellar dasturni yangilamasangiz ham chiqadi. Roʻyxatdagi model baribir biror ishni qila olmasligi mumkin. Model vositalarni qabul qilmasa, Tahrir va Topshiriq usullari soddaroq shaklga oʻtadi.

## Kalit qayerda saqlanadi

Kalit tizimingizning parollar omboriga tushadi: Windowsda Credential Manager, macOSda Keychain, Linuxda Secret Service. U dastur bazasiga, sozlamalariga va jurnallariga yozilmaydi. Saqlaganingizdan keyin dastur uni sizga qayta koʻrsata olmaydi. Almashtirish uchun yangisini qoʻying.

Linuxda parollar xizmati ishlab turishi kerak, masalan GNOME Keyring. Usiz dastur kalitni saqlay olmaydi va buni aytadi.

## Oʻz serveringiz

OpenAI bilan mos variantni tanlab, server manzilini kiriting. Qoidalar ataylab qattiq:

- Oddiy `http` shu kompyuterning oʻzi uchun qabul qilinadi, masalan `http://localhost:11434/v1`.
- Ichki tarmogʻingizdagi boshqa kompyuter uchun oddiy `http` faqat kalitsiz ishlaydi.
- Qolgan hamma holatda `https` kerak.
- Server manzilini oʻzgartirsangiz, saqlangan kalit oʻchiriladi. Kalit qaysi server uchun kiritilgan boʻlsa, oʻshanga tegishli, shuning uchun uni qaytadan qoʻyasiz.

Model oʻz kompyuteringizda ishlasa, soʻrovlaringiz undan chiqmaydi.

## Ishlamasa

**Tekshiruv kalit qabul qilinmaganini aytyapti.** Boshida yoki oxirida belgi tushib qolmaganini va kalit tanlangan kompaniyaniki ekanini tekshiring. Baʼzan yangi kalit toʻlov usuli qoʻshilgandan keyingina ishlaydi.

**Modellar roʻyxati boʻsh.** Serveringiz roʻyxat bermasligi mumkin. Uning hujjatlaridan modellar manzilini qidiring.

**Kecha ishlayotgan edi.** Avval model egasining saytida qancha sarflaganingizni va chegara qanchaligini koʻring.

**Ishxonada ulanmayapti.** Manzilni kompaniya tarmogʻi toʻsib qoʻygan boʻlishi mumkin. Dastur boshqa manzilga yoʻnaltirishlarga ergashmaydi, shuning uchun tarmoqqa kirish sahifasi ham ulanish xatosi boʻlib koʻrinadi.
