# Closed beta: finding 10–20 testers

This page is for the owner. The tester page itself is in six languages:
[English](testers.en.md), [Русский](testers.ru.md), [Oʻzbekcha](testers.uz.md),
[Español](testers.es.md), [Türkçe](testers.tr.md), [简体中文](testers.zh.md).

The goal is to learn where people stop. A test run is finished only when nobody lost data and every
blocking mistake is fixed (see [README](README.md)).

## 1. Who to invite

Choose 10–20 people, not only friends who will say it is good.

- About half write code every day; the other half are still learning.
- At least three use Windows 10 or 11; at least one uses macOS and one uses Linux/Ubuntu.
- At least three use the app in Russian, two in Uzbek, two in English, two in Spanish, one in
  Turkish, and one in Simplified Chinese (or as close as the group allows).
- Include at least one person who is not a developer and one who works on a real project.
- Everyone connects a model themselves: a free one through OpenRouter, or their own key, for which they
  pay the model company. Never ask for, accept, or forward a tester's key.

Where to look: personal contacts, a local developer chat or Telegram/Discord group, a university or
coworking space, and a short public post with the download link. Ask for 30–40 minutes, not a favour
that lasts a week.

## 2. Before sending invitations

1. Finish the owner smoke test from [README](README.md): real key, one Ask question, one Edit change,
   one Agent task. Then sign in with OpenRouter and do the same with a free model, because most testers
   start that way. Do not send a build you have not opened yourself.
2. Version 0.2.2 is published. The download page of the website always leads to the newest version. Unsigned
   installers will show a Windows or macOS warning; tell testers to download only from you.
3. Pick the tester page in the tester's language and check that its UI words match the installer.
4. Copy [roster.csv](roster.csv) to a private spreadsheet (not this public repository) and number
   testers; do not put real names, emails, or keys in the repository.
5. Copy [observations.csv](observations.csv) to a private spreadsheet for each test round.

## 3. Invitation text

Replace `{name}` and `{task}` before sending. Send one message per person, not a mass forward. Some free
models are weak with tools, so invite at least five people who have a key of their own.

### English

```text
Hi {name}! I am making Kloster AI Studio, a desktop app where AI helps with code and asks before it
changes anything. Could you try it for 30–40 minutes on {task}?

You can start for free: sign in with OpenRouter inside the app and choose a free model. Your own Claude,
OpenAI, or Gemini key works too. Please use a copy of a project.

Download: https://www.kloster-ai.com/download/
What to try: https://github.com/mirakbar20/Kloster-AI-Studio/blob/main/docs/beta/testers.en.md

The installer is not signed yet, so Windows or macOS will warn you. Tell me where you got stuck, even if
nothing broke. Please send no keys or passwords.
```

### Русский

```text
Привет, {name}! Я делаю Kloster AI Studio — программу для компьютера, где ИИ помогает с кодом и
спрашивает, прежде чем что-то менять. Сможешь потратить 30–40 минут и попробовать её на такой задаче:
{task}?

Начать можно бесплатно: войди в программе через OpenRouter и выбери бесплатную модель. Свой ключ Claude,
OpenAI или Gemini тоже подойдёт. Возьми, пожалуйста, копию проекта.

Скачать: https://www.kloster-ai.com/ru/download/
Что попробовать: https://github.com/mirakbar20/Kloster-AI-Studio/blob/main/docs/beta/testers.ru.md

Установщик пока не подписан, поэтому Windows или macOS предупредит об этом. Напиши, где застрял(а), даже
если ничего не сломалось. Ключи и пароли не присылай.
```

### Oʻzbekcha

```text
Salom, {name}! Men Kloster AI Studio dasturini yaratyapman. Unda AI kod yozishga yordam beradi va biror
narsani oʻzgartirishdan oldin soʻraydi. 30–40 daqiqa vaqt ajratib, uni shu vazifada sinab koʻrasizmi: {task}?

Bepul boshlash mumkin: dasturda OpenRouter orqali kiring va bepul model tanlang. Claude, OpenAI yoki Gemini
kalitingiz boʻlsa, u ham ishlaydi. Iltimos, loyihaning nusxasini oling.

Yuklab olish: https://www.kloster-ai.com/uz/download/
Nimani sinash kerak: https://github.com/mirakbar20/Kloster-AI-Studio/blob/main/docs/beta/testers.uz.md

Oʻrnatgich hali imzolanmagan, shuning uchun Windows yoki macOS ogohlantiradi. Qayerda toʻxtab qolganingizni
yozing, hech narsa buzilmagan boʻlsa ham. Kalit va parollarni yubormang.
```

### Español

```text
Hola, {name}: estoy creando Kloster AI Studio, una aplicación de escritorio en la que la IA ayuda con el
código y pregunta antes de cambiar nada. ¿Podrías probarla durante 30–40 minutos con {task}?

Puedes empezar gratis: inicia sesión con OpenRouter en la aplicación y elige un modelo gratis. También sirve
tu propia clave de Claude, OpenAI o Gemini. Usa una copia de un proyecto, por favor.

Descarga (página en inglés): https://www.kloster-ai.com/download/
Qué probar: https://github.com/mirakbar20/Kloster-AI-Studio/blob/main/docs/beta/testers.es.md

El instalador aún no está firmado, así que Windows o macOS te avisará. Cuéntame dónde te atascaste, aunque
nada se haya roto. No envíes claves ni contraseñas.
```

### Türkçe

```text
Merhaba {name}! Kloster AI Studio'yu yapıyorum: yapay zekânın kodda yardım ettiği ve bir şeyi değiştirmeden
önce sorduğu bir masaüstü uygulaması. 30–40 dakika ayırıp şu işte dener misin: {task}?

Ücretsiz başlayabilirsin: uygulamada OpenRouter ile giriş yap ve ücretsiz bir model seç. Kendi Claude, OpenAI
veya Gemini anahtarın da olur. Lütfen projenin bir kopyasını kullan.

İndirme (İngilizce sayfa): https://www.kloster-ai.com/download/
Neleri denemeli: https://github.com/mirakbar20/Kloster-AI-Studio/blob/main/docs/beta/testers.tr.md

Yükleyici henüz imzalı değil, bu yüzden Windows veya macOS uyarır. Hiçbir şey bozulmasa bile nerede takıldığını
yaz. Anahtar veya parola gönderme.
```

### 简体中文

```text
你好，{name}！我在做 Kloster AI Studio，一款由 AI 协助写代码的桌面应用，它在改动任何内容之前都会先问你。
你能花 30–40 分钟，用它试试 {task} 吗？

可以免费开始：在应用中用 OpenRouter 登录，然后选择一个免费模型。你自己的 Claude、OpenAI 或 Gemini 密钥也可以。
请使用项目的副本。

下载（英文页面）：https://www.kloster-ai.com/download/
可以试什么：https://github.com/mirakbar20/Kloster-AI-Studio/blob/main/docs/beta/testers.zh.md

安装程序尚未签名，所以 Windows 或 macOS 会发出警告。请告诉我你在哪里卡住了，即使没有出现故障。
请不要发送密钥或密码。
```

## 4. During the test

- For the first five people, watch the screen or sit nearby if they agree. Do not help unless they
  are stuck for more than two minutes; write down where they stopped and how long it took.
- Record every observation in the private copy of [observations.csv](observations.csv). Use tester
  numbers, never names, and remove the example row.
- Read [test-plan.md](test-plan.md) for the scenarios and severity table.
- Ask the five closing questions from the tester page at the end.
- If someone sends a key by mistake, tell them to revoke it at the provider immediately and issue a
  new one. Do not copy the key anywhere else.

## 5. After the test

Classify each issue as data loss (stop and fix immediately), blocker (fix before the next round),
confusing (fix if three people hit it), or minor (fix at the end). Fix blockers, publish a new build,
and ask the same person to repeat the step that failed. Keep the filled roster and observations out
of the public repository.

A round counts as complete when:

- every tester completed the main steps or explained why not;
- nobody lost data;
- no blocker remains open;
- every fixed blocker was re-tested by the person who found it.
