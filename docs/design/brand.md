# The Kloster crew

The logo is the head of a small helper in a hood with a lamp on its tip. The owner chose the crew and its cream
color on 2026-12-26 from drawn variants.

| Picture            | What it is                    | Where                                                 |
| ------------------ | ----------------------------- | ----------------------------------------------------- |
| `kloster-mark.svg` | The head for small sizes      | Sidebar, first start, browser tab, header of the site |
| `brand/head.svg`   | The head with a smile         | App icon from 64 px, installer                        |
| `brand/ask.svg`    | Tall and curious, a magnifier | Ask: menu of modes, table of modes on the site        |
| `brand/edit.svg`   | Round and strict, a pencil    | Edit: the same places                                 |
| `brand/agent.svg`  | Small and quick, a hammer     | Agent: the same places                                |
| `brand/crew.svg`   | All three                     | First start, installer, the picture for shared links  |

Colors: hood `#FFE394`, shade `#D99A3D`, dark face and outline `#2A1B12`, light face `#FFF8E8`, lamp `#FF6B4A`.
The outline keeps the pale hood visible on a white page.

## Rules

- No goggles, overalls, or bright yellow: they belong to other well-known characters.
- No `>_` as a face, no pixel figure on legs: other coding tools use them.
- A helper stands beside the name of its mode and says nothing new, so its `alt` is empty.

## New Year

From 20 December to 14 January, by the clock of the computer, the app and the site use the pictures in
`brand/winter/`: the same helpers in a red cap, a fir, a string of lights, and snow. The dates are in
`apps/desktop/src/lib/new-year.ts`; the site uses the same file. The snow falls once and ends within five
seconds; with reduced motion there is none. In the app, **Settings → General → New Year look** turns it all off. The
switch is shown only in the season. The app icon and the installer stay as they are.

## Renew the pictures

`python scripts/brand/draw.py` draws all SVG files for the app and the site. For the app icon, render
`brand/head.svg` at 1024 px on a transparent background and run `pnpm tauri icon <file> -o <folder>`, then copy the
files that `src-tauri/icons` already has. `icon.ico` takes 16, 24, 32, and 48 px from `kloster-mark.svg`.
`icon.icns` has the head on a dark tile (`#2B3140`). `installer/sidebar.bmp` is 164 × 314.

## Not checked yet

A search by words found no similar helper for a coding tool. A search by picture and in trademark registers is
still open and comes before the logo is published.
