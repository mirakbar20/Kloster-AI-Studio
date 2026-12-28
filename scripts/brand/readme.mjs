// Draws the pictures of README.md and README.ru.md in the look of the website, from the website itself.
// Run from the repository root: node scripts/brand/readme.mjs
import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";

const root = process.cwd();
const { chromium } = createRequire(resolve(root, "apps/site/package.json"))("@playwright/test");
const site = "https://www.kloster-ai.com";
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
};

const browser = await chromium.launch({ channel: "msedge" });

for (const [language, { path, title, headings }] of Object.entries(LANGUAGES)) {
  mkdirSync(join(out, language), { recursive: true });
  const page = await browser.newPage({
    viewport: { width: 1200, height: 630 },
    deviceScaleFactor: 1.5,
    reducedMotion: "reduce",
    bypassCSP: true,
  });
  // A day outside the New Year season: the pictures stay for the whole year.
  await page.clock.setFixedTime(new Date("2026-11-02T12:00:00"));
  await page.goto(site + path, { waitUntil: "networkidle" });
  await page.waitForTimeout(1500);

  const font = await page.evaluate((lines) => {
    const family = getComputedStyle(document.querySelector("h1")).fontFamily;
    const cover = document.createElement("div");
    const canvas = document.querySelector("canvas");
    for (const element of document.body.querySelectorAll("*")) element.style.visibility = "hidden";
    canvas.style.visibility = "visible";
    // The site starts the landscape below its first text. The title of the cover ends higher.
    for (const element of document.querySelectorAll("[data-above-sky]")) {
      element.getBoundingClientRect = () => new DOMRect(0, 0, 100, innerHeight * 0.42);
    }
    dispatchEvent(new Event("resize"));
    cover.style.cssText = `position:fixed;inset:0;z-index:9999;border-bottom:4px solid #b4ff80;color:#f1f1ec;text-transform:uppercase;font-family:${family}`;
    cover.innerHTML = `<div style="display:flex;align-items:center;gap:14px;padding:26px 44px;font-size:18px"><img src="/kloster-mark.svg" width="40" height="40">Kloster AI Studio</div>
      <div style="padding:26px 44px;font-size:58px;line-height:1.5">${lines.join("<br>")}</div>`;
    document.body.append(cover);
    return family;
  }, title);
  await page.waitForTimeout(500);
  await page.screenshot({ path: join(out, language, "cover.png") });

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
  const letters = `font-family:${font.replaceAll('"', "'")};text-transform:uppercase`;

  for (const [name, text] of Object.entries(headings)) {
    await draw(
      `${language}/${name}.png`,
      `<div style="box-sizing:border-box;width:880px;height:72px;padding:4px 24px 0;display:flex;align-items:center;background:#141414;border-bottom:4px solid #b4ff80;color:#f1f1ec;font-size:26px;${letters}">${text}</div>`,
    );
  }

  await page.setViewportSize({ width: 1200, height: 800 });
  await draw(
    `${language}/app.png`,
    `<div style="width:1192px;border:4px solid #141414;background:#141414">
      <div style="display:flex;align-items:center;justify-content:space-between;height:44px;padding:0 14px;background:#b4ff80;color:#141414;font-size:14px;${letters}">Kloster AI Studio
        <svg viewBox="0 0 44 10" width="44" height="10" shape-rendering="crispEdges" fill="none" stroke="#141414" stroke-width="2"><path d="M0 9h10M18 1h8v8h-8zM34 0l10 10M44 0L34 10"/></svg></div>
      <img src="/images/${language}/app.webp" style="display:block;width:100%;height:auto"></div>`,
  );

  if (language === "en") {
    for (const [name, text] of Object.entries(BUTTONS)) {
      await draw(
        `${name}.png`,
        `<div style="padding:18px 16px 14px;background:#141414;color:#b4ff80;font-size:15px;line-height:20px;white-space:nowrap;${letters}">{${text}}</div>`,
      );
    }
  }
  await page.close();
}

await browser.close();
