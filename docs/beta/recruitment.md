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
- Everyone needs their own model key and pays the model company themselves. Never ask for, accept, or
  forward a tester's key.

Where to look: personal contacts, a local developer chat or Telegram/Discord group, a university or
coworking space, and a short public post with the download link. Ask for 30–40 minutes, not a favour
that lasts a week.

## 2. Before sending invitations

1. Finish the owner smoke test from [README](README.md): real key, one Ask question, one Edit change,
   one Agent task. Do not send a build you have not opened yourself.
2. Publish or prepare the installer and note its exact version, file name, and link. Unsigned
   installers will show a Windows or macOS warning; tell testers to download only from you.
3. Pick the tester page in the tester's language and check that its UI words match the installer.
4. Copy [roster.csv](roster.csv) to a private spreadsheet (not this public repository) and number
   testers; do not put real names, emails, or keys in the repository.
5. Copy [observations.csv](observations.csv) to a private spreadsheet for each test round.

## 3. Invitation text

Replace `{name}`, `{link}`, and `{task}` before sending. Send one message per person, not a mass
forward.

### English

> Hi {name}, I am testing an early desktop coding app, Kloster AI Studio. Could you try it for
> 30–40 minutes on {task}? It is a test build, so use a copy of a project. You need your own Claude,
> OpenAI, or Gemini API key and you pay that provider; set a small monthly limit. The Windows/macOS
> installer is unsigned, so your system will warn you; download it only from this link: {link}.
> Please try the steps on the page for testers and tell me where you get stuck, even if nothing is
> broken. No keys or passwords in messages, please.

Tester page: [English](testers.en.md).

### Русский

> Привет, {name}! Я проверяю раннюю версию приложения для кода Kloster AI Studio. Сможешь
> потратить 30–40 минут на задачу: {task}? Это тестовая сборка, поэтому возьми копию проекта. Нужен
> собственный ключ Claude, OpenAI или Gemini; оплата идёт провайдеру, поэтому поставь небольшой
> месячный лимит. Установщик Windows/macOS пока не подписан, система предупредит; скачивай только
> по этой ссылке: {link}. Попробуй шаги со страницы для тестировщиков и напиши, где застрял, даже
> если ничего не сломалось. Ключи и пароли в сообщениях не присылай.

Страница тестировщика: [Русский](testers.ru.md).

### Oʻzbekcha

> Salom, {name}! Men Kloster AI Studio kod muharririning ilk versiyasini sinab koʻryapman. 30–40
> daqiqa vaqt ajratib, {task} ni bajarib koʻrasizmi? Bu sinov nusxasi, shuning uchun loyihadan nusxa
> oling. Oʻzingizning Claude, OpenAI yoki Gemini kalitingiz kerak; toʻlov provayderga ketadi, shuning
> uchun kichik oylik chegara qoʻying. Windows/macOS oʻrnatgichi hali imzolanmagan, tizim ogohlantiradi;
> faqat shu havoladan yuklab oling: {link}. Sinovchi sahifasidagi qadamlarni bajarib, qayerda
> toʻxtaganingizni yozing, hatto hech narsa buzilmagan boʻlsa ham. Iltimos, kalit va parollarni
> xabarda yubormang.

Sinovchi sahifasi: [Oʻzbekcha](testers.uz.md).

### Español

> Hola, {name}: estoy probando una versión temprana de la aplicación de código Kloster AI Studio.
> ¿Podrías probarla durante 30–40 minutos en {task}? Es una versión de prueba, así que usa una copia
> de tu proyecto. Necesitas tu propia clave de Claude, OpenAI o Gemini y pagas tú al proveedor;
> configura un límite mensual pequeño. El instalador de Windows/macOS aún no está firmado, así que tu
> sistema mostrará un aviso; descárgalo solo desde este enlace: {link}. Sigue los pasos de la página
> para testers y cuéntame dónde te quedas atascado, aunque nada se rompa. No envíes claves ni
> contraseñas en los mensajes.

Página para testers: [Español](testers.es.md).

### Türkçe

> Merhaba {name}, Kloster AI Studio kod uygulamasının erken bir sürümünü deniyorum. 30–40 dakika
> ayırıp {task} görevini dener misin? Bu bir test sürümü, bu yüzden projenin bir kopyasını kullan.
> Kendi Claude, OpenAI veya Gemini API anahtarın gerekir; ödemeyi sağlayıcıya sen yaparsın, küçük bir
> aylık limit koy. Windows/macOS yükleyicisi henüz imzalanmadı, sistemin uyaracak; yalnızca bu
> bağlantıdan indir: {link}. Test kullanıcısı sayfasındaki adımları dene ve hiçbir şey bozulmasa bile
> nerede takıldığını yaz. Lütfen mesajlarda anahtar veya parola gönderme.

Test sayfası: [Türkçe](testers.tr.md).

### 简体中文

> 你好，{name}！我正在测试 Kloster AI Studio 桌面编程应用的早期版本。你能花 30–40 分钟试试
> {task} 吗？这是测试版本，请使用项目的副本。你需要自己的 Claude、OpenAI 或 Gemini API 密钥，
> 费用由你支付给服务商，请设置较低的每月限额。Windows/macOS 安装程序尚未签名，系统会发出警告；
> 请只从此链接下载：{link}。请按测试者页面上的步骤操作，并告诉我你在哪里卡住，即使没有出现
> 故障。请不要在消息中发送密钥或密码。

测试者页面：[简体中文](testers.zh.md)。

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
