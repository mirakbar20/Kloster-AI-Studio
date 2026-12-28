import { readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const guideFiles = join(dirname(fileURLToPath(import.meta.url)), "../src/content/en/guides");

export const languages = [
  { id: "en", folder: "" },
  { id: "ru", folder: "/ru" },
  { id: "uz", folder: "/uz" },
  { id: "es", folder: "/es" },
  { id: "tr", folder: "/tr" },
  { id: "zh", folder: "/zh" },
  { id: "de", folder: "/de" },
  { id: "fr", folder: "/fr" },
  { id: "pt", folder: "/pt" },
  { id: "ja", folder: "/ja" },
  { id: "ko", folder: "/ko" },
];

export const pagePaths = [
  "/",
  "/guides/",
  "/download/",
  "/whats-new/",
  "/about/",
  "/contact/",
  "/privacy/",
  "/terms/",
  ...readdirSync(guideFiles).map((file) => `/guides/${file.replace(/\.md$/, "")}/`),
];

export const notFoundPages = [
  { path: "/missing/", heading: "This page does not exist" },
  { path: "/guides/missing", heading: "This page does not exist" },
  { path: "/ru/missing/", heading: "Такой страницы нет" },
  { path: "/uz/guides/missing/", heading: "Bunday sahifa yoʻq" },
  { path: "/es/missing/", heading: "Esta página no existe" },
  { path: "/tr/missing/", heading: "Böyle bir sayfa yok" },
  { path: "/zh/guides/missing/", heading: "页面不存在" },
  { path: "/de/missing/", heading: "Diese Seite gibt es nicht" },
  { path: "/fr/missing/", heading: "Cette page n’existe pas" },
  { path: "/pt/missing/", heading: "Esta página não existe" },
  { path: "/ja/missing/", heading: "このページはありません" },
  { path: "/ko/missing/", heading: "없는 페이지입니다" },
];

/** The same site after the first release, built from `published.config.json`. */
export const publishedSite = "http://localhost:4322";
