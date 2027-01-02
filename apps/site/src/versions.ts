import { LANGUAGES, type Language } from "./languages";

const notes = import.meta.glob<string>("../../../docs/releases/notes/*.md", {
  query: "?raw",
  import: "default",
  eager: true,
});

interface Version {
  version: string;
  /** The day it came out on GitHub. Without a day, the page does not show the version. */
  released: string | null;
}

/** The newest is first. The texts are the ones that GitHub and the app show. */
export const VERSIONS: Version[] = [
  { version: "0.2.5", released: null },
  { version: "0.2.4", released: "2026-12-30" },
  { version: "0.2.3", released: "2026-12-29" },
  { version: "0.2.2", released: "2026-12-28" },
  { version: "0.2.1", released: "2026-12-27" },
  { version: "0.2.0", released: "2026-12-26" },
  { version: "0.1.0", released: "2026-12-25" },
];

export const releasedVersions = VERSIONS.filter(
  (entry): entry is Version & { released: string } => entry.released !== null,
);

export function notesOf(version: string, language: Language): string {
  const heading = LANGUAGES.find(({ id }) => id === language)!.name;
  const file = notes[`../../../docs/releases/notes/${version}.md`] ?? "";
  const text = file.split(`**${heading}**`)[1]?.split(/^\*\*/m)[0].trim();

  if (!text) {
    throw new Error(`docs/releases/notes/${version}.md has no text under ${heading}.`);
  }

  return text;
}
