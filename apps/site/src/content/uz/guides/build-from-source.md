---
title: Kloster AI Studioni koddan yigʻish
description: Windows, Linux va macOSda nimalarni oʻrnatish kerak, toʻrtta buyruq va koʻp uchraydigan muammolar yechimi.
---

{{#published}}
Koʻpchilikka bu sahifa kerak emas: [oʻrnatgichni yuklab oling](/download/). Avval kodni oʻqimoqchi yoki oʻzgartirmoqchi boʻlsangiz, dasturni oʻzingiz yigʻing.

{{/published}}
{{#unpublished}}
Tayyor oʻrnatgich hali yoʻq. U chiqquncha dasturni oʻzingiz yigʻishingiz mumkin.

{{/unpublished}}
Buning uchun toʻrtta buyruq kerak. Birinchi yigʻish uzoq davom etadi, chunki dasturning tizimga bogʻliq qismi kompilyatsiya qilinadi.

## Nimalar sinalgan

| Tizim          | Holati                                                         |
| -------------- | -------------------------------------------------------------- |
| Windows 10, 11 | Yigʻilgan, oʻrnatilgan va ishlatilgan                          |
| Ubuntu         | Avtomatik sinovlarimiz dasturni oʻrnatadi, ochadi va oʻchiradi |
| macOS          | Avtomatik sinovlarimiz ham xuddi shuni bajaradi: Intel chipli macOS 15 va Apple chipli macOS 26 |

## Kerakli dasturlarni oʻrnating

Har qanday tizimda quyidagilar kerak:

- **Node.js** 20.19 yoki yangiroq. Biz 24-versiyadan foydalanamiz.
- **pnpm** 12. `corepack enable` buyrugʻini bering. Node.js versiyangizda Corepack boʻlmasa, `npm install -g pnpm@12`.
- **Rust**, hozirgi barqaror versiyasi, [rustup.rs](https://rustup.rs/) saytidan.
- **Git**.

**Windowsda** Visual Studio Build Tools 2022 ni «Desktop development with C++» bandi bilan va yangi Windows SDKni ham oʻrnating. WebView2 Windows 11 tarkibida bor.

**Ubuntu va Debianda** tizim kutubxonalarini oʻrnating:

```bash
sudo apt-get install -y libwebkit2gtk-4.1-dev libayatana-appindicator3-dev librsvg2-dev libdbus-1-dev
```

Boshqa tizimlar uchun [Tauri talablari roʻyxatiga](https://tauri.app/start/prerequisites/) qarang.

## Yigʻing va oching

```bash
git clone https://github.com/mirakbar20/Kloster-AI-Studio.git
cd Kloster-AI-Studio
pnpm install
pnpm tauri dev
```

Dastur oʻz oynasida ochiladi. `tauri` soʻzisiz `pnpm dev` esa brauzerda koʻrib chiqish sahifasini ochadi. Unda interfeys koʻrinadi, lekin loyiha ochib yoki vazifa yuborib boʻlmaydi.

## Oʻzingiz uchun oʻrnatgich

Bu buyruq hozirgi tizimingiz uchun oʻrnatgich yaratadi:

```bash
pnpm --filter @kloster/desktop tauri build
```

Ular `apps/desktop/src-tauri/target/release/bundle/` ichida paydo boʻladi: Windowsda oʻrnatgich fayli, macOSda `.dmg`, Linuxda AppImage va `.deb`. Oʻrnatgichni ochganingizda Windows SmartScreen ogohlantirishini koʻrsatadi, chunki fayl imzolanmagan. Oʻzingiz yigʻgan fayl uchun bu odatiy hol. Xuddi shunday faylni sizga boshqa odam yuborgan boʻlsa, ogohlantirishni chetlab oʻtmang.

Oʻzingiz yigʻgan dastur yangi versiyalarni qidirmaydi. Yangilash uchun yangi kodni olib, qaytadan yigʻing.

## Birinchi ochilish

1. **Loyiha papkasini tanlang.** Butun foydalanuvchi papkasini emas, bitta loyihani tanlang. Fayl bilan ishlash vositalari shu papka ichidagi hamma narsani koʻradi, tashqarisidagi hech narsani koʻrmaydi.
2. **Modelni ulang.** Qadamlar [«Oʻz modelingizni ulash»](/guides/connect-an-ai-provider/) qoʻllanmasida yozilgan.
3. **Birinchi vazifani yozing.** Savol usulida bitta savoldan boshlang.

## Koʻp uchraydigan muammolar

**«Port 1420 is already in use».** Dasturning boshqa nusxasi ishlab turibdi. Uning oynasini yoping yoki terminaldagi jarayonini toʻxtating.

**Windowsda «link.exe not found».** Build Tools ichida C++ qismlari yetishmayapti. Ularni Visual Studio Installer orqali qoʻshing va yangi terminal oching.

**Linuxda «webkit2gtk» soʻzi bor kutubxona topilmayapti.** Yuqoridagi paketlar oʻrnatilmagan yoki tizimingiz eski boʻlib, unda 4.1 versiyasi yoʻq.

**Diskda joy tugadi.** Rust yigʻish papkasi bir necha gigabaytgacha oʻsadi. `apps/desktop/src-tauri/target` papkasini istalgan payt oʻchirish mumkin, keyingi yigʻish uni qayta yaratadi.

**Dastur ochilib, darhol yopiladi.** Bir vaqtda faqat bitta nusxa ishlaydi. Allaqachon ochiq turgan oynani qidiring.

Boshqa muammo chiqsa, [GitHubda murojaat qoldiring](https://github.com/mirakbar20/Kloster-AI-Studio/issues) va tizimingizni, buyruqni hamda chiqqan matnning oxirgi qatorlarini yozing. Yuborishdan oldin matndan shaxsiy maʼlumotlarni olib tashlang.
