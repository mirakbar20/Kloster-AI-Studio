# ADR-0031: Five more languages

Status: Accepted — December 2026. Extends ADR-0019 and ADR-0029.

## Context

The owner asked for more languages in the app, on the website, and on GitHub, and chose five: German, French,
Brazilian Portuguese, Japanese, and Korean.

## Decision

- The app, the system questions, the Windows installer, the website with its legal pages, the emails of the server, and
  the release notes have all eleven languages. A missing text is a type error or fails a test.
- The addresses on the website are `/de/`, `/fr/`, `/pt/`, `/ja/`, and `/ko/`. Portuguese means Brazil, and its name says so.
- Neither the app nor the website loads a Japanese or Korean font. The letters come from the system, as for Chinese.
- The menu with the languages on the website has two columns. In one column it covered the links of the page.
- Ads stay on the English and Russian guides, as the privacy policy promises.
- Every language has a README. The headings are pictures, so a new language also needs `scripts/brand/readme.mjs`.
- The pages for beta testers stay in six languages until there is a tester who needs another one.

## Consequences

- A change of a guide or a legal page now needs eleven texts.
- The new texts are machine-assisted. No native speaker has read them, the legal pages included
  ([review](../i18n/native-review.md)).
- The website says that the app speaks eleven languages, so publish it together with the version that does.
