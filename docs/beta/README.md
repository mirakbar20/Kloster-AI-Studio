# Yopiq sinov: loyiha egasi uchun

> For the owner: how to give the app to 10–20 people and learn where they get stuck. In Uzbek, because
> the owner runs it. Tester pages: [Uzbek](testers.uz.md), [Russian](testers.ru.md),
> [English](testers.en.md), [Spanish](testers.es.md), [Turkish](testers.tr.md),
> [Chinese](testers.zh.md).

Maqsad bitta: odamlar qayerda toʻxtab qolishini bilish. Sinov tugadi deyish uchun ikki shart bor:

- hech kimning maʼlumoti yoʻqolmagan
- hech kim vazifasini bajara olmay qolmagan, yoki bunga sabab boʻlgan xato tuzatilgan

## 1. Oldin oʻzingiz sinang

Dasturni oʻz kompyuteringizga oʻrnating va haqiqiy kalit bilan bitta savol, bitta tahrir va bitta
topshiriq bering. Keyin OpenRouter orqali kirib, bepul model bilan ham shuni takrorlang: koʻp sinovchi shunday
boshlaydi. Oʻzingizda ishlamagan narsani boshqaga bermang.

## 2. Yangilanish kaliti

Yangilanish kaliti allaqachon yaratilgan: ochiq kalit `tauri.conf.json` ichida, maxfiy kalit va parol
esa loyiha egasida va GitHub Actions sirlarida saqlanadi. Maxfiy kalit va parolni ikki xavfsiz joyda
saqlang, ularni hech kimga bermang yoki repozitoriyga qoʻymang. Kalitni faqat almashtirish kerak
boʻlganda qaytadan yarating — eski kalit bilan imzolangan nusxalar yangi kalitli versiyaga oʻta
olmaydi.

## 3. Faylni bering

**0.2.4 versiyasi chiqarilgan.** Sinovchilarga saytdagi yuklab olish sahifasini yuboring:
<https://www.kloster-ai.com/uz/download/>. U doim eng yangi versiyaga olib boradi, keyingi versiyalar esa
ularga dasturning oʻzida taklif qilinadi. Yangi versiya chiqarish: [how-to-release.md](../releases/how-to-release.md).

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
- Kamida uchtasi dasturni rus tilida ishlatsin; yangi tillar uchun ham kamida bittadan sinovchi
  topishga harakat qiling (ispan, turk, xitoy).
- Har biriga oʻz tilidagi sahifani yuboring: [oʻzbekcha](testers.uz.md), [ruscha](testers.ru.md),
  [inglizcha](testers.en.md), [ispancha](testers.es.md), [turkcha](testers.tr.md),
  [xitoycha](testers.zh.md). Tayyor taklif matnlari: [recruitment.md](recruitment.md).

Modelni har kim oʻzi ulaydi: OpenRouter orqali bepul yoki oʻz kaliti bilan, unda model uchun oʻzi toʻlaydi.
Bepul modellar baʼzan vositalar bilan yomon ishlaydi, shuning uchun kamida besh kishining oʻz kaliti boʻlsin.
Kalitingizni hech kimga bermang.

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

## 7. Qoʻshimcha fayllar

- [recruitment.md](recruitment.md) — 10–20 sinovchini qanday topish va olti tilda tayyor taklif
  matnlari.
- [test-plan.md](test-plan.md) — sinov ssenariylari, xatolar ogʻirligi va qabul shartlari.
- [roster.csv](roster.csv) — sinovchilar roʻyxati shabloni; toʻldirilganini bu yerga qoʻymang.
- [../i18n/native-review.md](../i18n/native-review.md) — olti til, oʻrnatgich va beta-sahifalarini
  ona tilida tekshirish uchun roʻyxat va imzo jadvali.
