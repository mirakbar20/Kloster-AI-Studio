# Design of the website

The look is called "Freedom": the free, homemade web of the nineties on the black page of a terminal today. A pixel
landscape lies behind the start page, and the day passes in it while you read. Read this before you change the look.
The desktop app has the same colors, square corners, and fonts in a calmer form: see "The app" below.

## Color

Values are in `src/styles.css` and are used by name.

| Token                     | Role                                                                   |
| ------------------------- | ---------------------------------------------------------------------- |
| `background`, `.paper`    | The black page, and the same with its thin grid of 84 px               |
| `surface`, `elevated`     | Cards over the world, bars, and code                                   |
| `foreground`, `ink-muted` | Text and explanations                                                  |
| `lime`                    | Actions, names, strong rules, and the one section about your decision  |
| `accent` (orange)         | Only what waits for a decision, the button that decides, and the focus |
| `line-strong`             | Thin rules between rows                                                |

Text never stands directly on the landscape. It has a black or gray panel, or the sky ends below it.

## Type

- **Press Start 2P**, always in capitals: titles and actions. Each letter is as wide as it is high, so check the
  longest words of every language on a phone. It has no letter ʻ. `src/fonts/kloster-letters.woff2` holds our own ʻ and
  ʼ for it. It has no Chinese letters either: Chinese titles use the bold letters of the reader's system.
- **JetBrains Mono**: all other text of the interface, at least 14 px, and code.
- **Onest**: long texts (`.prose`: guides, legal pages) and the letter ʻ in JetBrains Mono.

## Layout

- Corners are square. There are no soft shadows, and content is at most 82rem wide.
- An action is a word in braces (`.brace`). The braces come from CSS, so screen readers do not say them.
- The start page alternates between the world (first screen, modes, terminal) and calm black parts with the facts.
- Other pages have the grid and no landscape: people come there to read.
- The account page is a tool: a menu on the left (a wrapping row on phones, the open part on lime), plain tables with
  thin rules, and solid or outlined buttons. The chart has one color, lime, without a legend. Its numbers stand in a line
  above it and in a table below it, so that nothing depends on the pointer.

## The world

`src/client/world.ts` and `world.frag.glsl` draw it with WebGL 2, one pixel for each cell, without a library and
without a picture of somebody else. `data-day` on a section says which time it is there: 0 dawn, 1 noon, 2 sunset,
3 night. `data-sky` marks the parts through which the world is seen; elsewhere it is not drawn. The text marked
`data-above-sky` decides how high the first sky reaches. Without WebGL 2, the grid stays.

The terminal is a toy with true answers. Its texts are in `src/text/home.ts`, and nothing typed there leaves the page.

## Motion

- The clouds, the northern lights, the tape with the names of the modes, and the sign in the terminal move all the
  time. So there is a button that stops them (WCAG 2.2.2), on the first screens and in the terminal.
- On a phone, the button that stops the motion is only a sign, so that it does not cover the text, and the cloister
  moves in from the right edge so that all of it is visible. The first screen has a shorter text there, and the land
  lies lower, so that the landscape is visible without scrolling.
- With reduced motion, everything stands still from the start. The time of day still follows the scroll position.
- Parts further down rise once when the reader reaches them (`data-reveal`, `client/reveal.ts`). The script hides
  them, so without scripts, with reduced motion, and in print everything is there from the start.
- Nothing moves on the other pages.

## New Year

From 20 December to 14 January the pages show hidden parts marked `data-new-year`. `src/client/new-year.ts` shows them
by the visitor's clock, so the site returns to normal without a new build. Lights hang under the header, snow lies on
the example, and the crew stands on the line of the footer. On the start page snow falls once, for less than five
seconds, and not with reduced motion. Nothing moves the content or takes a click.

## The app

`apps/desktop/src/styles/tokens.css` and its `tailwind.config.ts` follow this look, for work that lasts all day:

- The pixel font is only in the name in the sidebar. Everything else is JetBrains Mono; messages and answers are Onest.
- There is no landscape, no grid, and no braces. Buttons are solid.
- Lime is the main action, success, and a switch that is on. Orange is only what waits for a decision and the button
  that decides, such as **Approve change**.

## Do not

- Add gradients on buttons, blur, glow, badges, round corners, or icons that only decorate.
- Add quotes, logos, numbers, or prices that are not real.
- Use orange for links, titles, or decoration.
- Load a font, a script, or a picture from another server.

## Pictures

Screenshots are in `public/images/<language>` and come from the real interface with an example project. They stand in
`AppWindow`, a frame in the style of the site. Its bar is not a part of the app. Never recolor a screenshot: renew all of
them when the version that looks different is out, together with the version in their caption.
`share.png` (1200 × 630) shows the first screen of the English start page.

The logo and the three helpers are described in `docs/design/brand.md`. The sign in the terminal is `head.svg`, typed
in characters by `src/client/sign.ts`.
