---
title: Sunʼiy intellekt fayllarimni oʻchirdi yoki buzdi. Ularni qanday qaytaraman?
description: Toʻxtang, qarang va tiklang. Oʻchgan fayllar, yoʻqolgan kommitlar va tahrirlar uchun Git buyruqlari hamda Git boʻlmasa nima qilish kerak.
---

Yordamchi faylni oʻchirdi, ishingiz ustidan yozib yubordi yoki loyihani boshiga qaytaradigan buyruqni bajardi. Shoshmasdan, tartib bilan ishlasangiz, bularning deyarli hammasini qaytarish mumkin. Vaqtingiz kam boʻlsa ham birinchi boʻlimdan boshlang.

## Avval toʻxtang

1. Yordamchini toʻxtating. Hozirgina buzgan narsasini tuzatishni undan soʻramang: har bir yangi qadam hali saqlab qolish mumkin boʻlgan narsani ustidan yozib yuborishi mumkin.
2. Muharrirni yopmang. Ochiq faylda eski matn qolgan boʻlishi mumkin va uni **Bekor qilish** qaytaradi.
3. Butun loyiha papkasini, yashirin `.git` papkasi bilan birga, boshqa joyga nusxalang. Endi qoʻrqmasdan sinab koʻrsa boʻladi.

Keyin nima boʻlganini koʻring:

```bash
git status
git diff
```

Git bu repozitoriy emas deb javob bersa, Gitda boʻlmagan fayllar haqidagi boʻlimga oʻting.

## Fayl oʻzgargan yoki oʻchgan, lekin kommitda bor edi

Bu buyruq bitta faylni oxirgi kommitdagi holatiga qaytaradi:

```bash
git restore --source=HEAD --staged --worktree -- src/cart.ts
```

U fayl oʻchirilgan boʻlsa ham ishlaydi. Ehtiyot boʻling: shu fayldagi oxirgi kommitdan keyingi hamma narsa, oʻz tahrirlaringiz ham yoʻqoladi. Biror qismini saqlamoqchi boʻlsangiz, avval fayldan nusxa oling.

Ishni `git reset --hard` yoki `git clean` bilan boshlamang. Birinchisi kommit qilinmagan barcha oʻzgarishlarni tashlab yuboradi. Ikkinchisi Git bilmaydigan fayllarni oʻchiradi va Git ularni qaytara olmaydi.

## Kommitlar yoʻqoldi

Xato `git reset --hard` dan keyin kommitlar odatda hali joyida boʻladi. Git qayerda boʻlganingizni kundalikka yozib boradi:

```bash
git reflog
```

Oxirgi yaxshi qatorni toping, masalan `HEAD@{1}`, va unga nom bering:

```bash
git branch rescue "HEAD@{1}"
```

Eski holat endi `rescue` tarmogʻida turibdi. Boshqa hech narsa oʻzgarmadi, shuning uchun avval koʻrib chiqsangiz boʻladi. Git yoʻqolgan kommitlarni kundalikda odatda kamida 30 kun saqlaydi, lekin faqat ular yaratilgan kompyuterda.

## Fayl qoʻshilgan, lekin kommit qilinmagan

Fayl bir marta boʻlsa ham `git add` dan oʻtgan boʻlsa, Gitda uning nomsiz nusxasi bor:

```bash
git fsck --lost-found
```

`.git/lost-found/other` papkasiga qarang. U yerda fayllar nom oʻrniga uzun raqamlar bilan turadi, shuning uchun ichidan yodingizda qolgan qatorni qidiring.

## Fayl Gitda hech qachon boʻlmagan

- **Muharrir.** VS Code mahalliy tarixni saqlaydi: faylni yoki xuddi shu nomli yangi faylni ochib, **Timeline** qismiga qarang. JetBrains dasturlarida **Local History** bor.
- **Savat.** U yerga ham qarang, lekin buyruq bilan oʻchirilgan fayl odatda savatga tushmaydi.
- **Zaxira nusxalar.** Windowsda File History, macOSda Time Machine yoki bulutdagi papkangizning eski versiyalari.
- **Suhbat.** Yordamchi faylni oʻqigan boʻlsa, matni hali oʻsha yerda turgan boʻlishi mumkin.

Hech biri yordam bermasa va fayl muhim boʻlsa, oʻsha diskdan foydalanishni toʻxtating va tiklash dasturini boshqa diskdan ishga tushiring.

## Keyingi safar qoʻrqinchli boʻlmasligi uchun

1. Har bir vazifadan oldin, ish tugamagan boʻlsa ham, kommit qiling.
2. Yordamchi alohida tarmoqda ishlasin.
3. Ishingizni masofadagi repozitoriyga tez-tez yuboring. Loyiha papkasi oʻchsa, Git tarixi ham u bilan ketadi.
4. Buyruqlarni bittadan tasdiqlang va [avval ularni oʻqing](/guides/check-a-command/). Fayllarni tahrirlardan koʻra koʻproq buyruqlar oʻchiradi.
5. Yordamchiga ishlab turgan maʼlumotlar bazasining parolini hech qachon bermang.

## Klosterda bu qanday ishlaydi

Kloster AI Studio ichida yordamchi faqat taklif qiladi. Farqni koʻrasiz, tasdiqlaysiz va ikkinchi qadamda faylga yozasiz. Shu orada fayl oʻzgargan boʻlsa, dastur yozishni rad etadi. Buyruqlar ham tasdigʻingizni kutadi.

Yozgandan keyin fikringiz oʻzgarsa, oʻzgarishni ochib, **Oʻzgarishni qaytarish** tugmasini bosing. Fayl vazifadan oldingi holiga qaytadi, lekin faqat undan keyin uni hech kim oʻzgartirmagan boʻlsa.

Bilishingiz kerak boʻlgan chegaralar ham bor. Qaytarish dastur yozgan fayllarga tegishli, buyruq qilgan ishlarga emas. Tasdiqlangan buyruq sizning huquqlaringiz bilan ishlaydi va fayllarni oʻchira oladi, shuning uchun himoyangiz baribir Git. [Avtopilot](/guides/ask-edit-or-agent/) esa umuman soʻramaydi, shuning uchun uni faqat hamma narsa kommit qilingan loyihada yoqing.
