---
title: Kloster AI Studio dasturini yuklab olish
description: Dasturni birinchi marta qanday ochish va nimalar kerak boʻlishi.
---

{{#unpublished}}
## Nega hali fayl yoʻq

Oʻrnatgichlar Windows, macOS va Ubuntudagi avtomatik sinovlarimizda ishlayapti, lekin birinchi versiya hali chiqmagan. Ungacha boshqa saytlardagi Kloster oʻrnatgichlariga ishonmang. Dasturni [ochiq kodidan yigʻish](/guides/build-from-source/) mumkin.

{{/unpublished}}
{{#published}}
## Birinchi marta ochish

Fayllar [loyihaning GitHubdagi versiyalar sahifasida]({{repository}}/releases/latest) turadi. Boshqa saytlardagi Kloster oʻrnatgichlaridan foydalanmang.

{{#windows-unsigned}}
### Windows

Oʻrnatgichimizda hali pullik imzo yoʻq. Shuning uchun Windows uni kim yaratganini bilmaydi va «Windows protected your PC» oynasini chiqaradi. Faylni quyida yozilgandek tekshiring, keyin **More info** va **Run anyway** tugmalarini bosing. Ruscha Windowsda ular **Подробнее** va **Выполнить в любом случае** deb ataladi.

{{/windows-unsigned}}
{{#macos-unsigned}}
### macOS

Dastur hali Apple roʻyxatidan oʻtmagan, shuning uchun macOS uni darhol ochmaydi.

1. `.dmg` faylini oching va dasturni Applications papkasiga torting.
2. Dasturni bir marta oching. macOS uni tekshira olmasligini aytadi. **Done** tugmasini bosing.
3. **System Settings** ichidan **Privacy & Security** boʻlimini oching. Pastga tushib, **Open Anyway** tugmasini bosing.

macOS buni faqat bir marta soʻraydi.

{{/macos-unsigned}}
{{#linux}}
### Linux

Ubuntu va Debianda `.deb` faylini ilovalar markazi orqali oching yoki terminalda oʻrnating:

```bash
sudo apt install ./Kloster-AI-Studio-linux-x64.deb
```

AppImage bitta fayldan iborat, uni oʻrnatish shart emas. Ishga tushishiga ruxsat bering va oching:

```bash
chmod +x Kloster-AI-Studio-linux-x64.AppImage
./Kloster-AI-Studio-linux-x64.AppImage
```

FUSE yoʻq degan xabar chiqsa, shunday oching:

```bash
./Kloster-AI-Studio-linux-x64.AppImage --appimage-extract-and-run
```

Kalitni saqlash uchun kompyuterda parollar xizmati ishlab turishi kerak, masalan GNOME Keyring.

{{/linux}}
## Faylni tekshirish

Har bir versiya bilan birga [SHA-256 nazorat yigʻindilari]({{repository}}/releases/latest/download/SHA256SUMS) roʻyxati chiqadi. Faylingizning yigʻindisi shu roʻyxatda boʻlsa, fayl biz joylagan holatda yetib kelgan. Yigʻindini shu buyruq koʻrsatadi:

| Tizim   | Buyruq                 |
| ------- | ---------------------- |
| Windows | `Get-FileHash <fayl>`  |
| macOS   | `shasum -a 256 <fayl>` |
| Linux   | `sha256sum <fayl>`     |

## Yangi versiyalar

Yangi versiya chiqqanda dasturning oʻzi aytadi va «Yangilash va qayta ochish» tugmasini bossangiz, uni oʻrnatadi. Vazifalar va sozlamalar joyida qoladi. `.deb` oʻzini yangilay olmaydi: yangi faylni eskisining ustiga oʻrnating.

{{/published}}
## Yana nimalar kerak

- OpenAI, Anthropic, Google Gemini yoki OpenRouter kaliti, kompyuteringizdagi modelli Ollama yoxud OpenAI API bilan mos server. [Modelni qanday ulash kerak](/guides/connect-an-ai-provider/)
- Kompyuteringizdagi loyiha papkasi. Boshqa serverdagi papkalarni dastur ochmaydi.

## Narxi qancha

Dastur bepul. Oʻz kalitingiz bilan hisob ochish shart emas, modeldan foydalanganingiz uchun uning egasiga, oʻsha yerdagi narxlar boʻyicha toʻlaysiz.
