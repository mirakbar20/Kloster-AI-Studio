---
title: Kod uchun sunʼiy intellektdan qanday qilib bepul foydalanish mumkin
description: Bepul modellar, Geminiga bepul kirish va oʻz kompyuteringizdagi modellar. Ularning chegaralari, kodingiz qayerga borishi va qaysi birini tanlash.
---

Sunʼiy intellekt pullik obunasiz ham kod bilan jiddiy yordam bera oladi. Buning uchta halol yoʻli bor va har birining oʻz narxi bor, faqat u pul emas: kunlik chegara, maʼlumotlaringiz yoki kompyuteringizning ishi. Bu yerda ularni solishtiramiz. Barcha chegaralar 2026-yil dekabr holatiga koʻra berilgan.

## Pul toʻlamaslikning uch yoʻli

- **OpenRouterdagi bepul modellar.** Bitta hisob koʻp modelni ochadi, ularning bir qismi bepul, lekin kunlik chegarasi bor.
- **Gemini APIga bepul kirish.** Google baʼzi modellarini maʼlum chegarada tekinga beradi.
- **Oʻz kompyuteringizdagi model.** Chegara ham, hisob ham yoʻq, lekin yetarli xotira kerak.

Chat saytidagi bepul hisob boshqa narsa. U yerda model bilan brauzerda gaplashasiz, lekin u API kalitini bermaydi. Fayllaringiz bilan ishlaydigan dasturga esa aynan kalit kerak.

## OpenRouterdagi bepul modellar

Bepul modellarning nomi `:free` bilan tugaydi. [Chegaralar](https://openrouter.ai/docs/api-reference/limits) avval kredit sotib olganingizga bogʻliq:

- 10 tadan kam kredit olingan boʻlsa, bepul modellarga kuniga 50 ta soʻrov yuborish mumkin.
- 10 ta yoki undan koʻp kredit olingan boʻlsa, kuniga 1000 ta soʻrov. Bitta kredit bir AQSH dollariga teng.
- Ikkala holatda ham bir daqiqada koʻpi bilan 20 ta soʻrov.

Balansingiz noldan pastga tushmasin. Manfiy balansda hatto bepul modellar ham javob bermasligi mumkin.

Birinchi vazifadan oldin maxfiylik sozlamalarini koʻring. OpenRouter matningizni model ishlayotgan kompaniyaga uzatadi va baʼzi kompaniyalar undan oʻz modellarini oʻrgatish uchun foydalanishi mumkin. Buni taqiqlasa boʻladi, bepul va pullik modellar uchun alohida. Shundan keyin bepul modellar kamayishi mumkin.

## Geminiga bepul kirish

Google baʼzi modellarga [bepul kirish](https://aistudio.google.com/docs/pricing) beradi. Chegaralar kalitga emas, loyihaga qarab hisoblanadi, ularni [AI Studio](https://aistudio.google.com/rate-limit) ichida koʻrasiz. Kunlik hisob Tinch okeani vaqti bilan yarim tunda yangidan boshlanadi.

Avval [shartlar](https://aistudio.google.com/docs/terms)dagi ikki joyni oʻqing. APIdan 18 yoshdan foydalanish mumkin. Bepul kirishda esa Google yuborganlaringizdan mahsulotlarini yaxshilash uchun foydalanadi va ularni odamlar oʻqishi mumkin. Googlening oʻzi u yerga maxfiy narsa yubormaslikni soʻraydi. Pullik kirishda soʻrovlaringiz bu maqsadda ishlatilmaydi.

## Soʻrov nima va nega 50 tasi tez tugaydi

Chatdagi bitta savol bitta soʻrovdir. Qadamlab ishlaydigan yordamchi boshqacha: u faylni oʻqiydi, qidiradi, yana bir faylni oʻqiydi va oʻzgarish taklif qiladi. Har bir qadam soʻrov hisoblanadi. Oʻn qadamli vazifa 50 tadan oʻntasini oladi, shuning uchun ish kuni besh vazifadan keyin tugashi mumkin.

Chegarani choʻzishga toʻrtta odat yordam beradi:

1. Avval soʻrang, keyin oʻzgartiring. Kod haqidagi bitta yaxshi savol koʻp ortiqcha qadamni tejaydi.
2. Faylni ayting. «`src/cart.ts` ichiga qara» desangiz, qidirish kerak boʻlmaydi.
3. Bir vaqtda bitta vazifa bering va natija qanday boʻlishini ayting.
4. Yangi mavzu uchun yangi vazifa boshlang. Uzun suhbat har bir qadamda qaytadan yuboriladi.

## Qaysi birini tanlash kerak

- **Bugunoq sinab koʻrish uchun:** OpenRouterdagi bepul model. Bu bir necha daqiqa oladi, kuchsiz kompyuter ham yetadi.
- **Yopiq kod uchun:** oʻz kompyuteringizdagi model. [Uni qanday ishga tushirishni](/guides/run-ai-coding-locally/) oʻqing.
- **Har kungi ish uchun:** oylik xarajat chegarasi qoʻyilgan pullik kalit. Ishlatganingiz uchun toʻlaysiz, kuchli modellar esa kichik bepul modellardan kamroq xato qiladi.

Bepul modellar paydo boʻlib, yoʻqolib turadi. Bittasi yoʻqolsa yoki sekin javob bersa, roʻyxatdan boshqasini tanlang.

## Klosterda bu qanday ishlaydi

Kloster AI Studio Windows, macOS va Linux uchun bepul dastur. Uning oʻz modeli yoʻq, shuning uchun yuqoridagi uchtadan birini ulaysiz:

- OpenRouter uchun **OpenRouter orqali kirish** tugmasini bosing. Bepul modellar roʻyxat boshida turadi.
- Gemini uchun kalitingizni qoʻying.
- Ollama uchun uni ishga tushirib, **Modellarimni topish** tugmasini bosing. Kalit kerak emas.

Soʻrovlar kompyuteringizdan toʻgʻridan-toʻgʻri siz tanlagan kompaniyaga boradi, orada Kloster serveri yoʻq. Barcha qadamlar [modelni ulash haqidagi qoʻllanmada](/guides/connect-an-ai-provider/).
