# In-app sponsor slot: proposed placement

Status: proposal, not implemented. The owner asked to choose a small ad placement before buying
ads or a server.

## Recommendation

Place one compact, first-party **sponsor strip directly above the Composer** in the Chat bottom dock,
outside the message scroller and outside the composer form. Do not use side rails beside the input.

```text
┌──────────────────────────────────────────────────────────┐
│ chat messages (scrolls independently)                    │
│ …                                                        │
│                 ┌───────────────────────────────┐        │
│                 │ Sponsored · short line    [×] │ 48px   │
│                 └───────────────────────────────┘        │
│                 ┌───────────────────────────────┐        │
│                 │ Composer                      │        │
│                 └───────────────────────────────┘        │
└──────────────────────────────────────────────────────────┘
```

- Fixed height: 48px; width `w-full max-w-[480px]`, centered. At 390px browser width it is 358×48;
  in the narrowest desktop review layout (352px inner width) it still fits.
- Reserve 48px + 8px gap = 56px from the first render while a sponsor is active. The slot sits outside
  the scroller, so messages never scroll under it and typing/streaming does not move it.
- One sponsor only: a small "Sponsored" label, one or two lines of 13px text, one link, no image or
  at most a local 24px icon. No carousel, auto-rotation, video, audio, or third-party iframe.
- A 32×32 close button with a localized accessible name; the person can dismiss it. Dismissal hides
  the slot once and does not shift scroll position for a reader who is not at the bottom.
- Label the container with an accessible "Sponsored" name; use `rel="noopener noreferrer sponsored"`
  and visible focus styling. Do not use `aria-live`.
- On narrow widths and whenever the right panel or review pane is open, the same above-input slot is
  used; nothing is overlaid.

## Why not both sides of the input

Measured from the current layout:

| Width / state | Free gutter per side | Side rail possible? |
| --- | --- | --- |
| 390px | 0 | No |
| 768px | 0 | No |
| 1024px | 0–64px | No |
| 1280px, default sidebar + no review content | 104px | No for a 120–160px rail |
| 1280px, sidebar expanded + review content | 0 | No |
| 1280px or 1440px with right panel open | 0 | No |
| 1440px, sidebar expanded, no review content | 184px | Only in this rare state |
| 1440px, sidebar collapsed, no review content | 272px | Only in this rare state |

A standard 160×600 skyscraper is taller than the whole composer dock (~162–186px), so it would
either cover messages or push the composer off-screen. Small side cards would appear only in rare
window states and disappear on resize, causing layout jumps and almost no usable ad space.

## Policy and technical constraints

- Existing policy says ads, analytics, and tracking never go into the desktop app (AGENTS.md,
  ADR-0013, privacy policy). AdSense/third-party ad code is not viable here: the production CSP is
  `script-src 'self'`, `frame-src 'none'`, and Google's rules do not allow its ad code inside desktop
  software. Keeping that CSP is more important than AdSense in the app.
- The safe path is a first-party, bundled sponsor slot: no scripts from third parties, no cookies,
  no analytics/impression/click telemetry, and no automatic network request while rendering. A click
  opens the sponsor URL only after explicit user action, through a narrow Rust command that validates
  an allowlisted HTTPS URL and opens the system browser.
- Before implementation, the owner must approve a policy change (new ADR replacing the "no ads in
  desktop" clause), the website privacy policy/terms/about page and
  `guides/what-leaves-your-computer.md` must be updated in all three reviewed website languages, and
  the six desktop locales must gain the "Sponsored" and dismiss strings.
- Until a real sponsor exists, no fake ad should be shown in production. The slot can be implemented
  behind an empty local sponsor configuration and stay hidden.
