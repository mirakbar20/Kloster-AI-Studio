import { isNewYearSeason } from "../../../desktop/src/lib/new-year";

const FLAKES = 36;

/** A short snowfall over the first screen of the start page. It ends by itself within five seconds. */
function letItSnow(sky: HTMLElement): void {
  for (let index = 0; index < FLAKES; index += 1) {
    const flake = document.createElement("span");
    const size = `${4 + (index % 4)}px`;
    flake.className = "snowflake";
    flake.style.left = `${(index * 37 + 11) % 100}%`;
    flake.style.width = size;
    flake.style.height = size;
    flake.style.setProperty("--delay", `${(index * 173) % 1900}ms`);
    flake.style.setProperty("--fall", `${2200 + ((index * 311) % 800)}ms`);
    flake.addEventListener("animationend", () => flake.remove());
    sky.append(flake);
  }
}

export function setUpNewYear(now = new Date()): void {
  if (!isNewYearSeason(now)) {
    return;
  }

  for (const part of document.querySelectorAll<HTMLElement>("[data-new-year]")) {
    part.hidden = false;
  }

  for (const picture of document.querySelectorAll<HTMLImageElement>("img[data-winter]")) {
    picture.src = picture.dataset.winter!;
  }

  const sky = document.querySelector<HTMLElement>("[data-snow]");

  if (sky && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
    letItSnow(sky);
  }
}
