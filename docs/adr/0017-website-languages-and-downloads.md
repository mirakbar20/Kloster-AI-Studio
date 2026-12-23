# ADR-0017: Website in three languages, and downloads

Status: Accepted — December 2026. Changes parts of [ADR-0013](0013-public-website-and-ads.md).

## Context

The app speaks English, Russian, and Uzbek, but the website spoke only English. The installers exist
(ADR-0016), so the site also has to bring people to the right file. Most people have no idea whether
they need a `.deb` or an AppImage, and many open the site on a phone, where the app cannot run.

## Decision

**Languages**

- English is at `/`, Russian at `/ru/`, and Uzbek at `/uz/`, with the same page addresses in each.
  The links to the other languages are always visible. The site does not guess the language, does not
  redirect, and stores nothing, so an address always shows the same page.
- Every page names its language and, after launch, its versions in the other languages for search
  engines. Each language has its own error page.
- Long texts are Markdown files in `src/content/<language>`, short ones are in `src/text`. A test
  compares the languages: the same headings, list items, commands, conditions, and links.
- Texts can depend on the configuration, for example `{{#ads}}…{{/ads}}`. A policy about ads that are
  not there would be wrong, so the text follows `site.config.json`.

**Downloads**

- The buttons lead to `releases/latest/download/<file>` on GitHub. The file names have no version, so
  the site needs no change for a new version. A test compares them with `scripts/release/packages.mjs`.
- `installers` in `site.config.json` lists the systems that have a published, tested file. A system
  that is not in the list says so instead of offering a broken link. `signed` lists the systems whose
  file is signed; for the others, the page explains the warning of Windows or macOS.
- A small script picks the button for the visitor's system from the browser's own description. It
  runs on the device and sends nothing. Safari and Firefox do not tell which chip a Mac has, so those
  visitors choose between two buttons. Without JavaScript, the button leads to the list of files.
- On a phone, the button shares or copies the link to the site.
- On Ubuntu and Debian we recommend the `.deb`. The AppImage needs a permission and sometimes FUSE.

**Ads**

- The site can now launch without AdSense: `adsensePublisherId` may stay `null`.
- Ads load only on guide articles in English and Russian, because AdSense does not support Uzbek.

## Consequences

- A change to modes, limits, storage, or network behavior must update the guides and the privacy
  policy in three languages.
- GitHub sees the IP address of everybody who downloads a file. The privacy policy says so.
- After the first release, the owner adds the systems to `installers`. Until then the site says that
  there is no version yet, and `pnpm --filter @kloster/site launch` fails.
- The Russian and Uzbek texts, above all the legal ones, still need a review by the owner.
