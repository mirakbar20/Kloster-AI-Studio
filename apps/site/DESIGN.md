# Design of the website

The page shows one idea: a line between what the model proposes and what you decide. Read this before you
change the look. The desktop app has its own look in `apps/desktop/src/styles/tokens.css`.

## Color

Values are in `src/styles.css` and are used by name.

| Token                | Role                                                                  |
| -------------------- | --------------------------------------------------------------------- |
| `background`         | The page: a cool, light gray                                          |
| `foreground`         | Text, main buttons, and the strong rule above and below a table       |
| `ink-muted`          | Explanations and row labels                                           |
| `line-strong`        | Thin rules between rows                                               |
| `accent` (orange)    | Only the line between the two sides, and the button that decides      |
| `.app-window` (dark) | Everything that is the app: the example, screenshots, a shown command |

Orange never decorates. It is not for links, headings, or icons. `.app-window` gives an area the real
colors of the app, so an example looks like the program and not like the page.

## Type

- **Sofia Sans Condensed**, bold: titles (`hero`, `section`, `entry`). It keeps long Russian and Uzbek
  titles short. It has no letter ʻ, so Onest supplies it.
- **Onest**: all other text, at least 16 px, lines of at most about 70 characters.
- **JetBrains Mono**: code and commands only.

## Layout

- Content is at most 82rem wide. A section has a large title on the left and its explanation on the right.
- Two sides and a line between them for a comparison (example, steps of a task, where data goes). A real
  table for the three modes. Rules, not cards.
- On a phone, the two sides are one under the other and each step names who acts.

## Motion

- The first screen of the start page rises in 500 ms: title, text, example. The proposed lines of the example then
  come one by one, and approved lines enter the file within 300 ms.
- Parts further down rise once when the reader reaches them (`data-reveal`, `client/reveal.ts`). The script hides
  them, so without scripts, with reduced motion, and in print everything is there from the start.
- The helpers hop once under the pointer, buttons give way when pressed, and pages fade into each other.
- Only opacity and transform move. Nothing repeats by itself. Reduced motion switches all of it off.

## New Year

The one exception to the rules on color, decoration, and motion runs from 20 December to 14 January. The pages hold
hidden parts marked `data-new-year`, and `src/client/new-year.ts` shows them by the visitor's clock, so the site
returns to normal without a new build. Lights hang under the header, snow lies on the example, the helpers wear caps,
and the crew stands on the line of the footer. On the start page snow falls once, for less than five seconds, and not
with reduced motion. Nothing moves the content or takes a click.

## Do not

- Add gradients, blur, glow, badges, small capital labels above titles, or icons that only decorate.
- Add quotes, logos, numbers, or prices that are not real.
- Repeat a grid of equal cards.

## Pictures

Screenshots are in `public/images/<language>` and come from the real interface with an example project.
`share.png` (1200 × 630) shows the start page's title, the crew, and the example.

The logo and the three helpers are described in `docs/design/brand.md`. A helper stands only above the name
of its mode. Do not use the crew to fill empty space.
