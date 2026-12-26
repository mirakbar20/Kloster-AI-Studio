---
title: Oʻz modelingizni ulash
description: OpenAI, Anthropic, Gemini yoki OpenRouter kalitini qoʻshing yoki kompyuteringizdagi modelni ulang.
---

Kloster AI Studio ichida tayyor model yoʻq. Uni oʻz kalitingiz bilan ulaysiz va dastur model egasiga toʻgʻridan-toʻgʻri kompyuteringizdan murojaat qiladi. Oʻrtada Kloster serveri yoʻq.

## Nimalar kerak

Quyidagilardan biri:

- **OpenAI**, **Anthropic** yoki **Google Gemini** API kaliti
- **OpenRouter** kaliti: bu xizmat soʻrovlaringizni koʻp kompaniyalarning modellariga uzatadi
- **Ollama**: modellarni kompyuteringizda ishga tushiradigan bepul dastur, kalitsiz
- **OpenAI API bilan mos** server manzili, kalit bilan yoki kalitsiz

API kaliti chat saytidagi obunadan boshqa narsa. Kalit dasturchilar uchun boʻlimda yaratiladi va uning haqi alohida olinadi. Ishni boshlashdan oldin oʻsha yerda oylik xarajat chegarasini qoʻying. Kutilmagan hisobdan saqlanishning eng oddiy yoʻli shu.

Kalitni quyidagi sahifalardan birida yarating va darhol nusxa oling, chunki odatda u faqat bir marta koʻrsatiladi:

- Claude uchun [platform.claude.com/settings/keys](https://platform.claude.com/settings/keys)
- ChatGPT ishlaydigan modellar uchun [platform.openai.com/api-keys](https://platform.openai.com/api-keys)
- Gemini uchun [aistudio.google.com/apikey](https://aistudio.google.com/apikey)
- OpenRouter uchun [openrouter.ai/settings/keys](https://openrouter.ai/settings/keys)

## Kalitni qoʻshing

Dastur birinchi ochilganda avval loyiha papkasini, keyin kalitni soʻraydi. Keyinroq xuddi shuni sozlamalarda qilasiz:

1. **Sozlamalar** ichidan **Modellar va kalitlar** boʻlimini toping.
2. Kalitni qoʻyib, **Ulash** tugmasini bosing. Dastur modellar roʻyxatini soʻraydi. Roʻyxat kelsa, kalit ishlayapti.
3. Pastdagi **Modellar** qismini ochib, bittasiga sinov savolini yuboring.
4. Yozish maydonida, bosh sahifada yoki vazifa ichida modelni tanlang.

Roʻyxat model egasidan keladi, shuning uchun yangi modellar dasturni yangilamasangiz ham chiqadi. Roʻyxatdagi model baribir biror ishni qila olmasligi mumkin. Model vositalarni qabul qilmasa, Tahrir va Topshiriq usullari soddaroq shaklga oʻtadi.

## Koʻp model uchun bitta kalit

OpenRouterni tanlab, **OpenRouter orqali kirish** tugmasini bosing. Brauzer ochiladi, u yerda ruxsat berasiz va dastur kalitni oʻzi saqlaydi. Kalitni qoʻlda qoʻyish ham mumkin.

OpenRouter bilan bitta kompaniyaga toʻlaysiz va yuzlab modeldan tanlaysiz. Dasturda roʻyxat kompaniyalar boʻyicha ajratilgan, bepul modellar eng yuqorida turadi.

Baʼzi modellar kamroq yoki uzoqroq oʻylay oladi. Ular uchun model yonida daraja tanlovi chiqadi: pastdan maksimalgacha. Yuqori daraja murakkab vazifalarda yordam beradi, lekin javob uzoqroq keladi va qimmatroq turadi.

- Bepul modellarning kunlik chegarasi bor. 2026-yil dekabrda hali kredit sotib olmagan hisob uchun bu kuniga 50 ta soʻrov edi. Topshiriq usulida har bir qadam alohida soʻrov boʻladi, shuning uchun uzun vazifa chegarani tugatishi mumkin.
- Kodingiz OpenRouterga, undan esa model ishlayotgan kompaniyaga boradi. Bu Anthropic, OpenAI yoki Googlening oʻz kaliti bilan ishlashdan bitta kompaniyaga koʻp. Ikkalasining ham qoidalarini oʻqing, ayniqsa bepul modellar uchun.

## Kompyuteringizdagi modellar

[Ollama](https://ollama.com/download) modellarni kompyuteringizda ishga tushiradi. Uni ishga tushiring, vositalardan foydalana oladigan modelni yuklab oling, soʻng dasturda Ollamani tanlab, **Modellarimni topish** tugmasini bosing. Kalit ham, toʻlov ham kerak emas, soʻrovlaringiz kompyuterdan chiqmaydi. Ollama oʻz serverlarida ishlatadigan modellar koʻrsatilmaydi.

Ulardan katta modellardek natija kutmang. Kichik model koʻproq xato qiladi, vazifa bir necha daqiqa olishi mumkin, uzun vazifaga esa koʻproq xotira kerak.

## Kalit qayerda saqlanadi

Kalit tizimingizning parollar omboriga tushadi: Windowsda Credential Manager, macOSda Keychain, Linuxda Secret Service. U dastur bazasiga, sozlamalariga va jurnallariga yozilmaydi. Saqlaganingizdan keyin dastur uni sizga qayta koʻrsata olmaydi. Almashtirish uchun yangisini qoʻying.

Linuxda parollar xizmati ishlab turishi kerak, masalan GNOME Keyring. Usiz dastur kalitni saqlay olmaydi va buni aytadi.

## Oʻz serveringiz

**Boshqa** variantini tanlang. DeepSeek, Qwen, Kimi, GLM, Grok, Mistral, Groq va LM Studio manzillari roʻyxatda tayyor. OpenAI API bilan mos boshqa server manzilini oʻzingiz kiriting. Bir vaqtda bitta shunday server ulanadi. Manzil uchun qoidalar ataylab qattiq:

- Oddiy `http` shu kompyuterning oʻzi uchun qabul qilinadi, masalan `http://localhost:1234/v1`.
- Ichki tarmogʻingizdagi boshqa kompyuter uchun oddiy `http` faqat kalitsiz ishlaydi.
- Qolgan hamma holatda `https` kerak.
- Server manzilini oʻzgartirsangiz, saqlangan kalit oʻchiriladi. Kalit qaysi server uchun kiritilgan boʻlsa, oʻshanga tegishli, shuning uchun uni qaytadan qoʻyasiz.

Model oʻz kompyuteringizda ishlasa, soʻrovlaringiz undan chiqmaydi.

## Ishlamasa

**Tekshiruv kalit qabul qilinmaganini aytyapti.** Boshida yoki oxirida belgi tushib qolmaganini va kalit tanlangan kompaniyaniki ekanini tekshiring. Baʼzan yangi kalit toʻlov usuli qoʻshilgandan keyingina ishlaydi.

**Modellar roʻyxati boʻsh.** Serveringiz roʻyxat bermasligi mumkin. Uning hujjatlaridan modellar manzilini qidiring.

**Kecha ishlayotgan edi.** Avval model egasining saytida qancha sarflaganingizni va chegara qanchaligini koʻring.

**Ishxonada ulanmayapti.** Manzilni kompaniya tarmogʻi toʻsib qoʻygan boʻlishi mumkin. Dastur boshqa manzilga yoʻnaltirishlarga ergashmaydi, shuning uchun tarmoqqa kirish sahifasi ham ulanish xatosi boʻlib koʻrinadi.
