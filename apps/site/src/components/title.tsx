import type { ReactNode } from "react";
import type { Language } from "../languages";

const NAMES = /(Kloster AI Studio|GitHub|Git\b|Windows|Linux)/;

/** In capitals, a Turkish i becomes İ. English names inside a Turkish title must keep their I. */
export function titleText(text: string, language: Language): ReactNode {
  return language === "tr"
    ? text.split(NAMES).map((part, index) =>
        index % 2 === 1 ? (
          <span key={index} lang="en">
            {part}
          </span>
        ) : (
          part
        ),
      )
    : text;
}
