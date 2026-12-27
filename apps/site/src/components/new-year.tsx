import type { Language } from "../languages";
import { common } from "../text/common";

/** The New Year look. It is in every page but hidden; `client/new-year.ts` shows it in the season. */
export function NewYearLights() {
  return (
    <div data-new-year hidden aria-hidden="true" className="pointer-events-none relative">
      <div className="absolute inset-x-0 top-0 h-[34px] bg-[url(/brand/winter/garland.svg)] bg-repeat-x" />
    </div>
  );
}

/** The crew stands on the line of the footer, in the space that is always free there. */
export function NewYearCrew({ language }: { language: Language }) {
  return (
    <div
      data-new-year
      hidden
      className="absolute bottom-full flex items-end gap-4 [&[hidden]]:hidden"
    >
      <img
        src="/brand/winter/crew.svg"
        alt=""
        width="199"
        height="88"
        loading="lazy"
        className="-mb-1"
      />
      <p className="pb-3 font-display text-[0.75rem] sm:text-[0.875rem] uppercase leading-relaxed">
        {common[language].happyNewYear}
      </p>
    </div>
  );
}

/** Snow on the upper edge of the window with the example. */
export function NewYearDrift() {
  return (
    <div
      data-new-year
      hidden
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-2 -top-3 h-4 rounded-full bg-[url(/brand/winter/drift.svg)] bg-[length:240px_16px] bg-repeat-x"
    />
  );
}
