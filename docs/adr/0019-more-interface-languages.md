# ADR-0019: More interface languages

Status: Accepted — December 2026. Extends ADR-0015 and ADR-0016. ADR-0029 brings the website to the same languages.

## Context

The desktop app spoke English, Russian, and Uzbek. People in other countries could connect a model,
but had to read a foreign interface. The owner asked to add more interface languages without replacing
the typed text system from ADR-0015.

## Decision

- Add Spanish (`es`), Turkish (`tr`), and Simplified Chinese (`zh`) to the desktop interface, next to
  English, Russian, and Uzbek. The first system language that Kloster speaks still wins, and English
  stays the fallback.
- The original three languages remain in `apps/desktop/src/i18n/areas/`. The new languages live in
  full `Messages` objects in `apps/desktop/src/i18n/locales/` so a missing key in a new language is a
  type error as before.
- The host's system dialogs and the Windows installer language selector cover the six app languages;
  NSIS supplies the built-in texts for Spanish, Turkish, and Simplified Chinese.
- The website keeps its three reviewed languages for now. New website languages require a review of
  the guides and legal pages before publishing.

## Consequences

- The app has six interface languages and about 850 texts in each.
- New translations are machine-assisted and need a review by native speakers, just like the earlier
  Russian and Uzbek texts.
- The desktop bundle grows because every language is included; the language picker wraps on narrow
  settings panels.
- The website language list and app language list differ until the owner asks for translated guides
  and legal pages.
