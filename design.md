# Design — Cognify

A locked design system for this app. Every page redesign reads this file before
emitting code. Do not regenerate per page — extend or amend this file when the
system needs to grow.

Produced by `hallmark redesign` (multi-page flow). Scope agreed with the user:
**design tokens and component appearance only. Page layout, sidebar structure,
and information architecture are out of scope and must not change.**

## Genre

**atmospheric** — the brief fires two of its signals: *AI tool* and *dark mode*.
Cognify is a study-after-dark tool; the register fits. The genre's loosened
gates (centred heroes, radial blooms) are mostly unused here because layout is
out of scope; what carries over is the dark canvas, the single accent, and
fade-only motion.

## Macrostructure family

Layout is out of scope for this pass, so no macrostructure is being imposed.
The families below are recorded for future work, not applied now.

- Marketing pages (`/`, `/pricing`): Marquee Hero — *deferred, layout out of scope*
- App pages (all other routes): Workbench — *already the de-facto shape, unchanged*
- Content pages: n/a

## Theme

**Lumen — Night Foundry, iris drop.** Cool-violet near-black canvas with an
iris accent. Reference register: Modal, Anthropic, Together AI.

Anchor hue is **265** (violet) for the canvas and neutrals, **275** (iris) for
the accent — 10 degrees apart, so the accent reads as the same colour family
rather than something applied on top. Every neutral carries the anchor's chroma
tint; the outgoing stock shadcn palette used `oklch(L 0 0)` throughout, which
`color.md` bans as flat grey and is the single biggest reason it read as a
default.

Lumen's canonical drop is molten brass at hue 50. That was tried and rejected:
at this canvas lightness it renders plainly orange, and it fought the 69
hardcoded greens already in the app. The iris drop is a documented deviation.

```
--color-paper        oklch(22% 0.010 265)   canvas
--color-paper-2      oklch(27% 0.012 265)   cards, popovers, sidebar
--color-paper-3      oklch(31% 0.014 265)   hover surfaces, secondary buttons
--color-rule         oklch(37% 0.012 265)   hairline borders, inputs
--color-rule-2       oklch(46% 0.014 265)   emphasised hairline
--color-neutral      oklch(68% 0.010 265)   disabled, placeholder
--color-muted        oklch(76% 0.010 264)   secondary text
--color-ink-2        oklch(88% 0.008 264)   body text
--color-ink          oklch(95% 0.006 262)   headings
--color-accent       oklch(74% 0.115 275)   iris
--color-accent-ink   oklch(19% 0.022 275)   text on iris
--color-success      oklch(76% 0.115 155)   correct answers
--color-warning      oklch(83% 0.115 85)   hints, warnings
--color-danger       oklch(71% 0.155 25)   wrong answers, destructive
--color-focus        oklch(74% 0.115 275)   = accent
--rule-blueprint     oklch(95% 0.006 262 / 0.012)
```

Each semantic colour ships three variants: base, `-ink` (text drawn on a filled
surface, always dark), and `-soft` (a 14% tint for backgrounds).

### The four-hue rule

Before this pass the app reached for raw palette classes in **158 places across
9 hues** — 69 green, 30 blue, 23 red, 12 purple, 12 amber/yellow, 12
orange/rose/emerald. That, not the accent, was why it read as incoherent.

All 158 now resolve to four semantic tokens. `info` (blue) and `admin` (purple)
were merged into the accent, because both meant "neutral emphasis" and admin
badges already carry crown and shield icons to distinguish themselves.

**Do not reintroduce a raw palette class.** `bg-green-500` is a regression;
use `bg-success`, and `bg-success/15` for a tint.

Elevation is **lighter, not darker**: paper → paper-2 → paper-3 adds 4–5 % L per
level, per the dark-mode recipe in `color.md`.

### Accent budget

The accent occupies ≤ 3 % of any viewport. Audit at time of writing: 41
`variant="outline"` buttons, 25 `variant="ghost"`, 11 default-filled. Only those
11 take an accent fill, which keeps the budget. **Do not add accent fills**
casually — reach for outline or ghost first.

## Typography

Three families, self-hosted via `@fontsource` so the Docker build stays
offline-capable and nothing render-blocks on a third-party CDN.

- **Display**: DM Sans Variable 600.
- **Body / controls**: Source Sans 3 Variable 400, with real italic for body emphasis.
- **Mono / labels**: JetBrains Mono Variable 400–500.
- Display tracking: `-0.02em`. Label tracking: `0.10em`.

Hierarchy pairs DM Sans 600 headings with Source Sans 3 400 body text and
controls. JetBrains Mono is reserved for technical labels and code. Source Sans
3 is Adobe's UI-oriented type family; its quieter body voice balances DM Sans's
geometric headings. All fonts are self-hosted through Fontsource.

```
--text-xs   0.75rem     --text-lg   1.5625rem
--text-sm   0.875rem      --text-xl   1.9531rem
--text-base 1rem        --text-2xl  2.4414rem
--text-md   1.25rem     --text-3xl  3.0518rem
--text-display  clamp(2.25rem, 3vw + 1rem, 3.5rem)
```

### Case policy — amended from stock Lumen

Lumen mandates all-lowercase prose. **Cognify amends this**, because the app
renders exam questions, APA references, and AI output where capitalisation is
semantically load-bearing — APA in particular has strict capitalisation rules
that lowercasing would break.

| Surface | Case |
|---|---|
| Nav, buttons, page/card headings, form labels | lowercase (via CSS `text-transform`) |
| Mono eyebrows, callouts, stat labels, badges | UPPERCASE, tracking `0.10em` |
| Exam questions, APA references, AI output, user input, flashcard content | **untouched — render as authored** |

The two-register contrast still reads. The exemption is carried by a
`.preserve-case` utility applied at the content boundary; anything rendering
model output or user text must carry it.

## Spacing

4-point named scale. Values live in `tokens.css`. UnoCSS's `presetWind4` default
spacing unit (0.25rem) already matches — no change needed, and no component
should hard-code raw px.

## Motion

Motion-cut project: no animation library is installed and none is being added.

- Easings: `--ease-out: cubic-bezier(0.16, 1, 0.3, 1)`, `--ease-soft:
  cubic-bezier(0.32, 0.72, 0, 1)`
- Durations: `--dur-short: 220ms`, `--dur-mid: 320ms`
- Reveal pattern: **fade only**. No slide, no bounce — the genre's rule.
- Cards stay stationary on hover; border and inner-glow changes are immediate.
- Decorative pulse and bounce motion is omitted.
- `prefers-reduced-motion: reduce` collapses everything to the final state.
- Animate `transform` and `opacity` only. Never layout properties.

## Microinteractions stance

- Silent success over celebratory toasts.
- Focus rings appear **instantly** — never animated in.
- Hover tooltips delay 800 ms; focus tooltips 0 ms.
- Cards are lit from within (inner radial at 4–6 % accent, 12 % on hover), never
  drop-shadowed. Drop shadow is reserved for overlay chrome (dialogs, popovers).

## CTA voice

- **Primary**: iris fill, `--color-accent-ink` text, radius `--radius-md`.
  One per view.
- **Secondary**: hairline outline in `--color-rule`, ink text, transparent fill.
- **Tertiary**: ghost, no border, `--color-paper-3` on hover.
- Radius is 0.375rem across the board — instrument-grade, not pill. The genre
  permits pill CTAs; Cognify declines them because the app is dense and pills
  read soft at this density.

## Per-page allowances

- App pages MUST NOT use enrichment — function carries the page.
- The blueprint grid (48 px, 1.2 % opacity) is permitted as a **page background**
  on all routes. It is a background treatment, not layout.
- Mono eyebrows are permitted above existing section headings, stacked
  vertically (tag above, heading directly beneath). The tag-left/heading-right
  two-column pattern is banned — `slop-test` gate 54.
- No apparatus, no meter strip, no three-stat row in this pass. All three are
  page-level constructions and layout is out of scope.

## What pages MUST share

- The accent colour and its placement (≤ 3 % per viewport).
- The three font families and their role split.
- The CTA voice (fill style, radius, padding rhythm).
- The case policy above, including the `.preserve-case` exemption.
- Elevation direction: higher surfaces are lighter.

## What pages MAY differ on

- Which mono eyebrow labels appear.
- Density of the blueprint grid within the permitted 1.2 % ceiling.

## Known deviations from stock Lumen

Recorded so a future audit does not read these as drift:

1. **Case policy amended** — see above. Academic content correctness wins.
0. **Iris accent instead of molten brass, and DM Sans instead of Instrument
   Serif.** Both of Lumen's canonical picks were tried and rejected in review:
   the brass read as plain orange against this canvas, and the serif fought the
   app's density. See § Theme and § Typography.
2. **No apparatus / meter strip / three-stat row** — layout out of scope this
   pass. Lumen's spec calls these mandatory; without them this is Lumen's
   palette and type system, not a full Lumen build.
3. **No pill CTAs** — declined for density.
4. **Print stylesheets untouched** — `ExamPaperViewer.tsx` and
   `ExamPaperGenerator.tsx` set Times New Roman for printed output. Print is a
   different medium and a serif is correct there.

## Exports

### tokens.css

Canonical source: `src/styles/tokens.css`.

### shadcn/ui CSS variables

The app's components reference shadcn token *names* through `uno.config.ts`.
The redesign redefines what those names resolve to, so no component class
changes. The mapping:

| shadcn token | Hallmark token | Note |
|---|---|---|
| `--background` | `paper` | |
| `--foreground` | `ink-2` | body text, not full ink |
| `--card` / `--popover` | `paper-2` | |
| `--primary` | `accent` | iris; 11 buttons only |
| `--primary-foreground` | `accent-ink` | |
| `--secondary` | `paper-3` | |
| `--muted` | `paper-2` | |
| `--muted-foreground` | `muted` | |
| `--accent` | `paper-3` | **shadcn's `--accent` is a hover surface, not a brand accent. Mapping the accent here would turn every hover state accent-coloured.** |
| `--accent-foreground` | `ink` | |
| `--destructive` | `danger` | stays red; convention beats palette. `-ink` is dark, like success and warning |
| `--border` / `--input` | `rule` | |
| `--ring` | `focus` | iris |
| `--sidebar` | `paper-2` | kept elevated, matching the outgoing spatial read |
| `--radius` | `0.375rem` | down from 0.625rem |

## UI refinement — October 2026

Canvas and elevated surfaces use 22 / 27 / 31 percent OKLCH lightness for
clearer separation during prolonged reading. Blueprint lines are reduced to
1.2 percent opacity. Small text has a 12px floor; secondary text uses 14px.
Marketing display type caps at 3.5rem, with weight 600. Pricing cards use
neutral current-plan badges and a single iris border for the recommended plan;
green is reserved for success feedback and the billing discount.

### Colour refinement

Use low-chroma charcoal surfaces (22 / 27 / 31 percent lightness) to establish
canvas, panel, and hover depth. Iris uses 0.115 chroma at 74 percent lightness:
clear enough for action labels, softer than the previous electric violet.
Secondary text rises to 76 percent lightness; headings use a softer 95 percent
white. Status colours are restrained sage, amber, and coral, reserved for
meaning. Background emission is 2.5 percent; blueprint lines are 1.2 percent.
Chart categories alias the semantic tokens to keep their colours consistent.

### Typography refinement

DM Sans replaces Geist for interface and display typography, self-hosted via
Fontsource. Body uses weight 400; headings use 600. JetBrains Mono remains for
code and labels. The rounded letterforms soften the dark interface while
keeping controls and longer text readable. Printed exam typography is unchanged.

### Researched type pairing

Source Sans 3 replaces DM Sans for body copy and controls. DM Sans remains the
display face at weight 600. Load real Source Sans 3 italics for prose emphasis;
headings stay roman. Selection source: https://github.com/adobe-fonts/source-sans
(Adobe describes this family as designed for UI environments). JetBrains Mono
continues to serve code and technical labels.
