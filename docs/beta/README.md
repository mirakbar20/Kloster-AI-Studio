# Yopiq sinov: loyiha egasi uchun

> For the owner: how to give the app to 10–20 people and learn where they get stuck. In Uzbek, because
> the owner runs it. The page for testers is in [Uzbek](testers.uz.md), [Russian](testers.ru.md), and
> [English](testers.en.md).

Maqsad bitta: odamlar qayerda toʻxtab qolishini bilish. Sinov tugadi deyish uchun ikki shart bor:

- hech kimning maʼlumoti yoʻqolmagan
- hech kim vazifasini bajara olmay qolmagan, yoki bunga sabab boʻlgan xato tuzatilgan

## 1. Oldin oʻzingiz sinang

Dasturni oʻz kompyuteringizga oʻrnating va haqiqiy kalit bilan bitta savol, bitta tahrir va bitta
topshiriq bering. Oʻzingizda ishlamagan narsani boshqaga bermang.

## 2. Yangilanish kalitini yarating

[How to release](../releases/how-to-release.md) sahifasidagi «Once: the update key» boʻlimini bajaring.
Kalitsiz yigʻilgan dastur oʻzini hech qachon yangilay olmaydi. Unda har bir tuzatishdan keyin hammaga
faylni qayta yuborasiz.

## 3. Faylni bering

**Tavsiya: GitHubda versiya chiqarish.** Oʻsha sahifadagi «Each version» qadamlarini bajaring. Keyin
sinovchilarga versiya sahifasining havolasini yuborasiz, keyingi versiyalar esa ularga dasturning oʻzida
taklif qilinadi. Repozitoriy ochiq, shuning uchun bu sahifani boshqalar ham koʻra oladi.

**Faqat tanishlar koʻrsin desangiz:** GitHubda Actions → Installers → oxirgi yashil ishni oching, pastdagi
fayllardan keraklisini yuklab oling va oʻzingiz yuboring. Ular 14 kun turadi. Yangilanishlarni ham har
safar shunday yuborasiz.

| Tizim                   | Fayl                                      |
| ----------------------- | ----------------------------------------- |
| Windows 10 va 11        | `Kloster-AI-Studio-windows-x64-setup.exe` |
| macOS, Apple protsessor | `Kloster-AI-Studio-macos-arm64.dmg`       |
| macOS, Intel protsessor | `Kloster-AI-Studio-macos-x64.dmg`         |
| Ubuntu va Debian        | `.deb` bilan tugaydigan fayl              |

Oʻrnatgichlar hali imzolanmagan, Windows va macOS ogohlantiradi. Sinovchilar sahifasida nima qilish
yozilgan.

## 4. Odamlarni tanlang

- 10–20 kishi. Yarmi har kuni kod yozadiganlar, yarmi endi oʻrganayotganlar.
- Kamida uchtasi Windows 10 yoki 11 da boʻlsin. macOS va Linuxda ham kamida bittadan.
- Kamida uchtasi dasturni rus tilida ishlatsin.
- Har biriga oʻz tilidagi sahifani yuboring: [oʻzbekcha](testers.uz.md), [ruscha](testers.ru.md),
  [inglizcha](testers.en.md).

Har kimga oʻz kaliti kerak, model uchun oʻzi toʻlaydi. Buni oldindan ayting. Kalitingizni hech kimga
bermang.

## 5. Kuzating

Birinchi besh kishining yonida oʻtiring yoki ekranini koʻrib turing. Yordam bermang, faqat yozing: qayerda
toʻxtadi, nima dedi, necha daqiqa ketdi. Ikki daqiqadan ortiq qotib qolsa, yordam bering va buni ham yozing.

Yozuvlar uchun jadval: [observations.csv](observations.csv). Uni Google Sheets yoki Excelda oching, birinchi
qatordagi misolni oʻchiring. **Toʻldirilgan jadvalni bu repozitoriyga qoʻymang**, u hammaga ochiq. Ism
oʻrniga raqam yozing.

«Ogʻirligi» ustuniga bittasini yozing:

| Soʻz        | Maʼnosi                                    | Qachon tuzatiladi          |
| ----------- | ------------------------------------------ | -------------------------- |
| maʼlumot    | Fayl, vazifa yoki matn yoʻqoldi            | Darhol, sinov toʻxtatiladi |
| toʻsiq      | Vazifani oxirigacha bajarib boʻlmadi       | Keyingi versiyada          |
| chalgʻitish | Bajardi, lekin adashdi yoki yordam soʻradi | Uch kishida takrorlansa    |
| mayda       | Soʻz, rang, joylashuv                      | Oxirida                    |

## 6. Hisobotni oʻqing

Sinovchi **Sozlamalar → Muammo haqida xabar berish** boʻlimidan matn nusxalab yuboradi. Dasturning oʻzi hech
narsa yubormaydi. Matnni jadvalga qoʻying yoki shu loyihada ishlayotgan Claudega bering: unda qaysi buyruq
yoki ekran qanday kod bilan toʻxtagani yozilgan. Kimdir adashib kalitini yuborsa, darhol ayting: uni model
egasining saytida oʻchirib, yangisini yaratsin.
