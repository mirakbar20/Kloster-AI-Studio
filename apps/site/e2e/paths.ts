import { readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const guideFiles = join(dirname(fileURLToPath(import.meta.url)), "../src/guides");

export const pagePaths = [
  "/",
  "/guides/",
  "/download/",
  "/about/",
  "/contact/",
  "/privacy/",
  "/terms/",
  ...readdirSync(guideFiles).map((file) => `/guides/${file.replace(/\.md$/, "")}/`),
];

export const notFoundPaths = ["/missing/", "/guides/missing"];
