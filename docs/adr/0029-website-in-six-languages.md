# ADR-0029: Website in six languages

Status: Accepted — December 2026. Extends ADR-0017 and replaces the last decision of ADR-0019.

## Context

The app speaks six languages, but the website spoke only English, Russian, and Uzbek. The owner asked for the
other languages of the app on the website, and may take Uzbek away later.

## Decision

- Spanish is at `/es/`, Turkish at `/tr/`, and Simplified Chinese at `/zh/`, with every page, guide, legal page,
  version note, and picture that the other languages have. A missing text is a type error, and the tests compare the
  outline of every document with the English one.
- Six names do not fit in the header of a phone, so the links to the languages are in a menu made of `<details>`. It
  works without scripts. The site still does not guess the language and does not store a choice.
- Ads stay on the English and Russian guides. AdSense supports the new languages, but the privacy policy promises
  these two, and `hasAds` in `src/languages.ts` keeps that promise.
- The site loads no Chinese font, because it would weigh several megabytes. The letters come from the system of the
  reader.
- Names such as "Linux" have `lang="en"` in Turkish titles. Without it, capitals would turn their i into İ.
- The buttons in the texts have the names of the app 0.2.2, also where these names need a better translation.
- The server writes its emails in the same six languages, so that a link in an email leads to the right page.

## To take a language away

Remove it from `LANGUAGES` and `Language` in `src/languages.ts`. The type checker and the tests then name every text
that is left. Redirect the old addresses to the English pages in `vercel.json`, because other sites may link to them.

## Consequences

- A change of the guides or legal pages now needs six texts instead of three.
- The new texts are machine-assisted. Nobody who speaks these languages has read them, the legal pages included.
