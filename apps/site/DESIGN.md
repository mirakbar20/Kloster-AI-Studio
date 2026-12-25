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

Only the example moves: approved lines enter the file within 300 ms, by opacity and transform. Everything
else is a color change of 150 ms. Reduced motion switches both off.

## Do not

- Add gradients, blur, glow, badges, small capital labels above titles, or icons that only decorate.
- Add quotes, logos, numbers, or prices that are not real.
- Repeat a grid of equal cards.

## Pictures

Screenshots are in `public/images/<language>` and come from the real interface with an example project.
`share.png` (1200 × 630) shows the start page's title and example.
