// Draws the pictures of the README files in the look of the website, from the website itself.
// Run from the repository root: node scripts/brand/readme.mjs [address of another copy of the site]
import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";

const root = process.cwd();
const { chromium } = createRequire(resolve(root, "apps/site/package.json"))("@playwright/test");
const site = process.argv[2] ?? "https://www.kloster-ai.com";
const out = resolve(root, "docs/assets/readme");

const BUTTONS = {
  windows: "Windows",
  "mac-apple": "Mac Apple",
  "mac-intel": "Mac Intel",
  deb: "Ubuntu",
  appimage: "AppImage",
};
const LANGUAGES = {
  en: {
    path: "/",
    title: ["Your code.", "Your rules."],
    headings: {
      what: "What it is",
      modes: "Three modes",
      download: "Download",
      start: "How to start",
      more: "What else it can do",
      data: "Your data",
      limits: "Know before you use it",
      help: "Help",
      developers: "For developers",
      license: "License",
    },
  },
  ru: {
    path: "/ru/",
    title: ["Ваш код.", "Ваши правила."],
    headings: {
      what: "Что это",
      modes: "Три режима",
      download: "Скачать",
      start: "Как начать",
      more: "Что ещё умеет",
      data: "Ваши данные",
      limits: "Что важно знать",
      help: "Помощь",
      developers: "Разработчикам",
      license: "Лицензия",
    },
  },
  uz: {
    path: "/uz/",
    title: ["Kod sizniki.", "Qoida ham."],
    headings: {
      what: "Bu nima",
      modes: "Uch usul",
      download: "Yuklab olish",
      start: "Qanday boshlanadi",
      more: "Yana nimalar qiladi",
      data: "Maʼlumotlaringiz",
      limits: "Oldin biling",
      help: "Yordam",
      developers: "Dasturchilarga",
      license: "Litsenziya",
    },
  },
  de: {
    path: "/de/",
    title: ["Dein Code.", "Deine Regeln."],
    headings: {
      what: "Was es ist",
      modes: "Drei Modi",
      download: "Herunterladen",
      start: "So fängst du an",
      more: "Was es noch kann",
      data: "Deine Daten",
      limits: "Vorher wissen",
      help: "Hilfe",
      developers: "Für Entwickler",
      license: "Lizenz",
    },
  },
  es: {
    path: "/es/",
    title: ["Tu código.", "Tus reglas."],
    headings: {
      what: "Qué es",
      modes: "Tres modos",
      download: "Descargar",
      start: "Cómo empezar",
      more: "Qué más hace",
      data: "Tus datos",
      limits: "Antes de usarla",
      help: "Ayuda",
      developers: "Desarrolladores",
      license: "Licencia",
    },
  },
  fr: {
    path: "/fr/",
    title: ["Votre code.", "Vos règles."],
    headings: {
      what: "Ce que c’est",
      modes: "Trois modes",
      download: "Télécharger",
      start: "Pour commencer",
      more: "Le reste",
      data: "Vos données",
      limits: "À savoir avant",
      help: "Aide",
      developers: "Développeurs",
      license: "Licence",
    },
  },
  pt: {
    path: "/pt/",
    title: ["Seu código.", "Suas regras."],
    headings: {
      what: "O que é",
      modes: "Três modos",
      download: "Baixar",
      start: "Como começar",
      more: "O que mais faz",
      data: "Seus dados",
      limits: "Saiba antes",
      help: "Ajuda",
      developers: "Para devs",
      license: "Licença",
    },
  },
  tr: {
    path: "/tr/",
    title: ["Kod sizin.", "Kural sizin."],
    headings: {
      what: "Bu nedir",
      modes: "Üç mod",
      download: "İndir",
      start: "Nasıl başlanır",
      more: "Başka neler yapar",
      data: "Verileriniz",
      limits: "Kullanmadan önce",
      help: "Yardım",
      developers: "Geliştiriciler",
      license: "Lisans",
    },
  },
  zh: {
    path: "/zh/",
    title: ["你的代码。", "你说了算。"],
    headings: {
      what: "这是什么",
      modes: "三种模式",
      download: "下载",
      start: "如何开始",
      more: "还能做什么",
      data: "你的数据",
      limits: "使用前须知",
      help: "帮助",
      developers: "开发者",
      license: "许可",
    },
  },
  ja: {
    path: "/ja/",
    title: ["あなたのコード。", "あなたのルール。"],
    headings: {
      what: "これは何か",
      modes: "3つのモード",
      download: "ダウンロード",
      start: "始め方",
      more: "ほかにできること",
      data: "あなたのデータ",
      limits: "使う前に",
      help: "ヘルプ",
      developers: "開発者向け",
      license: "ライセンス",
    },
  },
  ko: {
    path: "/ko/",
    title: ["나의 코드.", "나의 규칙."],
    headings: {
      what: "무엇인가요",
      modes: "세 가지 모드",
      download: "다운로드",
      start: "시작하는 방법",
      more: "더 할 수 있는 일",
      data: "사용자의 데이터",
      limits: "쓰기 전에",
      help: "도움말",
      developers: "개발자용",
      license: "라이선스",
    },
  },
};

/** The narrow pictures for phones have "-phone" in their names. */
async function drawAll(page, language, phone) {
  const { title, headings } = LANGUAGES[language];
  const end = phone ? "-phone" : "";
  // A day outside the New Year season: the pictures stay for the whole year.
  await page.clock.setFixedTime(new Date("2026-11-02T12:00:00"));
  await page.goto(site + LANGUAGES[language].path, { waitUntil: "networkidle" });
  await page.waitForTimeout(1500);

  const font = await page.evaluate(
    ({ title, phone }) => {
      const family = getComputedStyle(document.querySelector("h1")).fontFamily;
      const cover = document.createElement("div");
      const canvas = document.querySelector("canvas");
      for (const element of document.body.querySelectorAll("*"))
        element.style.visibility = "hidden";
      canvas.style.visibility = "visible";
      // The site starts the landscape below its first text. The title of the cover ends higher.
      for (const element of document.querySelectorAll("[data-above-sky]")) {
        element.getBoundingClientRect = () => new DOMRect(0, 0, 100, innerHeight * 0.42);
      }
      dispatchEvent(new Event("resize"));
      cover.style.cssText = `position:fixed;inset:0;z-index:9999;border-bottom:4px solid #b4ff80;color:#f1f1ec;text-transform:uppercase;font-family:${family};font-weight:${/^(zh|ja|ko)$/.test(document.documentElement.lang) ? 700 : 400};word-spacing:${document.documentElement.lang === "ko" ? "-0.6em" : "normal"}`;
      cover.innerHTML = `<div style="display:flex;align-items:center;gap:${phone ? 10 : 14}px;padding:${phone ? "18px 20px" : "26px 44px"};font-size:${phone ? 14 : 18}px"><img src="/kloster-mark.svg" width="${phone ? 30 : 40}" height="${phone ? 30 : 40}"><span lang="en" style="word-spacing:normal">Kloster AI Studio</span></div>
      <div style="padding:${phone ? "8px 20px" : "26px 44px"};font-size:${phone ? 26 : 58}px;line-height:1.5">${title.join("<br>")}</div>`;
      document.body.append(cover);
      return family;
    },
    { title, phone },
  );
  await page.waitForTimeout(500);
  await page.screenshot({ path: join(out, language, `cover${end}.png`) });

  const draw = async (file, html) => {
    await page.evaluate((markup) => {
      document.body.innerHTML = `<div id="picture" style="position:absolute;left:0;top:0">${markup}</div>`;
    }, html);
    await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all([...document.images].map((image) => image.decode()));
    });
    await page.locator("#picture").screenshot({ path: join(out, file) });
  };
  const letters = `font-family:${font.replaceAll('"', "'")};text-transform:uppercase;${/^(zh|ja|ko)$/.test(language) ? `font-weight:700${language === "ko" ? ";word-spacing:-0.6em" : ""}` : ""}`;

  const width = phone ? 390 : 880;
  const side = phone ? 16 : 24;
  for (const [name, text] of Object.entries(headings)) {
    await draw(
      `${language}/${name}${end}.png`,
      `<div style="box-sizing:border-box;width:${width}px;height:${phone ? 52 : 72}px;padding:4px ${side}px 0;display:flex;align-items:center;background:#141414;border-bottom:4px solid #b4ff80;color:#f1f1ec;font-size:${Math.min(phone ? 20 : 26, Math.floor((width - 2 * side) / text.length))}px;${letters}">${text}</div>`,
    );
  }

  await page.setViewportSize({ width: phone ? 390 : 1200, height: 800 });
  await draw(
    `${language}/app${end}.png`,
    `<div style="width:${phone ? 382 : 1192}px;border:4px solid #141414;background:#141414">
      <div style="display:flex;align-items:center;justify-content:space-between;height:44px;padding:0 14px;background:#b4ff80;color:#141414;font-size:14px;${letters}"><span lang="en" style="word-spacing:normal">Kloster AI Studio</span>
        <svg viewBox="0 0 44 10" width="44" height="10" shape-rendering="crispEdges" fill="none" stroke="#141414" stroke-width="2"><path d="M0 9h10M18 1h8v8h-8zM34 0l10 10M44 0L34 10"/></svg></div>
      <img src="/images/${language}/app${end}.webp" style="display:block;width:100%;${phone ? "height:608px;object-fit:cover;object-position:top" : "height:auto"}"></div>`,
  );

  if (language === "en" && !phone) {
    for (const [name, text] of Object.entries(BUTTONS)) {
      await draw(
        `${name}.png`,
        `<div style="padding:18px 16px 14px;background:#141414;color:#b4ff80;font-size:15px;line-height:20px;white-space:nowrap;${letters}">{${text}}</div>`,
      );
    }
  }
}

const browser = await chromium.launch({ channel: "msedge" });

for (const language of Object.keys(LANGUAGES)) {
  mkdirSync(join(out, language), { recursive: true });
  for (const phone of [false, true]) {
    const page = await browser.newPage({
      viewport: phone ? { width: 390, height: 400 } : { width: 1200, height: 630 },
      deviceScaleFactor: phone ? 2 : 1.5,
      reducedMotion: "reduce",
      bypassCSP: true,
    });
    await drawAll(page, language, phone);
    await page.close();
  }
}

await browser.close();
