# Architecture

How a page gets from the data to the visitor, and the rules that keep it fast, bilingual and safe.

## Build and data flow

Every page is rendered at build time, once per language ([ADR 0006](adr/0006-build-time-rendering-per-language.md)). Visitors and crawlers get finished HTML; page scripts only add motion and interaction.

```mermaid
flowchart LR
    accTitle: How a page is built
    accDescr: Data and dictionaries fill the HTML templates at build time, once per language. The browser receives finished pages; page scripts only add motion.
    data["src/data/<br/>profile.ts, projects.ts"] --> blocks["blocks.ts per page"]
    blocks --> render["src/pages/content/render.ts<br/>fills data-render slots"]
    dict["src/i18n/<br/>en.ts, fr.ts"] --> plugin
    tpl["Templates<br/>index.html, cv.html, legal.html,<br/>project.html, 404.html"] --> plugin
    render --> plugin["vite-plugins/pages.ts<br/>sitePages, once per language"]
    plugin --> en["dist/ English pages"]
    plugin --> fr["dist/fr/ French pages"]
    plugin --> map["dist/sitemap.xml"]
    en --> browser["Browser: finished HTML"]
    fr --> browser
    script["Page script<br/>src/pages/name/name.ts"] -. motion, interaction .-> browser
```

| Step                                                            | Where                                                                          |
| --------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| Facts, `{ en, fr }`                                             | `src/data/` ([content.md](content.md))                                         |
| Interface words                                                 | `src/i18n/{en,fr}.ts`                                                          |
| Slots in templates                                              | `data-render="<block>"`, `data-i18n="<key>"`                                   |
| Block registry                                                  | `BLOCKS` in `src/pages/content/render.ts`                                      |
| Page list (sitemap), the 404, head tags                         | `PAGES`, `NOT_FOUND` and `renderPage` in `vite-plugins/pages.ts`               |
| Tags every page shares (icons, browser bar colour, head script) | `vite-plugins/shared-head.ts`                                                  |
| Dev server                                                      | same plugin, renders every page in both languages and `sitemap.xml` on the fly |

## Pages

| Page                     | Template       | Script                           | English               | French                   |
| ------------------------ | -------------- | -------------------------------- | --------------------- | ------------------------ |
| Home                     | `index.html`   | `src/pages/home/home.ts`         | `/`                   | `/fr/`                   |
| CV                       | `cv.html`      | `src/pages/cv/cv.ts`             | `/cv.html`            | `/fr/cv.html`            |
| Legal notice and privacy | `legal.html`   | `src/pages/legal/legal.ts`       | `/legal.html`         | `/fr/legal.html`         |
| Project                  | `project.html` | `src/pages/project/project.ts`   | `/projects/<id>.html` | `/fr/projects/<id>.html` |
| 404                      | `404.html`     | `src/pages/notfound/notfound.ts` | any unknown URL       | `/fr/404.html`           |

- One project page per entry in `src/data/projects.ts`. `project.html` itself is not published.
- The legal page holds the switch that stops the audience measurement ([operations.md](operations.md#analytics-opt-out)); the footer links to it on every page (`src/components/Footer/render.ts`).
- The 404 is not in the sitemap and is `noindex`. Vercel serves the one English `404.html`; under `/fr/` the head script moves on to `/fr/404.html`.

Redirects (`vercel.json`):

| From                                                                                  | To                            | Kind      |
| ------------------------------------------------------------------------------------- | ----------------------------- | --------- |
| any path on `nexlein.vercel.app` but the Search Console file (first rule, so it wins) | the same path on `SITE`       | permanent |
| `/cv.pdf`, `/fr/cv.pdf`                                                               | the `cv` GitHub release files | temporary |
| `/fr`                                                                                 | `/fr/`, the canonical URL     | permanent |
| `/availability.html`, `/fr/availability.html`                                         | `/#contact`, `/fr/#contact`   | permanent |
| retired project pages (the ids in the `/projects/:id(...)` rule, and `/fr/`)          | `/#work`, `/fr/#work`         | permanent |

## Languages

- The URL decides the language: English at the root, French under `/fr/`.
- The EN/FR toggle opens the same page in the other language, at the same place, and stores the choice. The place is the section across the middle of the screen, else the address's `#hash` (`placeHash` in `src/components/Nav/Nav.ts`); both languages share their ids.
- Each language gets its own `<html lang>`, title, description, Open Graph tags, canonical URL and `hreflang` alternates.

The head script (`HEAD_SCRIPT` in `vite-plugins/shared-head.ts`) runs before first paint:

```mermaid
flowchart TD
    accTitle: Language redirect
    accDescr: The head script sends a visitor who chose French, or whose browser is French when they chose no language, from an English page to the French page, unless the page is static or they came from this site.
    open["Page opens"] --> en404{"English 404<br/>under /fr/?"}
    en404 -- yes --> fr404["Go to /fr/404.html"]
    en404 -- no --> skip{"French page,<br/>or a 404 (data-static)?"}
    skip -- yes --> stay["Stay"]
    skip -- no --> chosen{"Language chosen<br/>with the toggle?"}
    chosen -- English --> stay
    chosen -- French --> inside
    chosen -- no --> browser{"Browser language<br/>is French?"}
    browser -- no --> stay
    browser -- yes --> inside{"Came from<br/>this site?"}
    inside -- yes --> stay
    inside -- no --> go["Go to /fr/ + same path"]
```

The same script applies the stored theme (else Daylight for a light system preference, else Midnight), adds `html.js`, and adds `html.still` when the visitor paused animations ([Motion](#motion)), so CSS loops never start. Without JavaScript no `data-theme` is set: `src/styles/tokens.css` repeats the Daylight values under `prefers-color-scheme: light` for that case (`themes.test.ts` checks they match).

The browser bar colour (`theme-color`): two metas keyed on the system scheme, built from `THEME_COLORS` in `src/components/Nav/themes.ts`. Once the visitor has chosen a theme (stored at load, or picked in the nav), the nav script sets both metas to that theme's colour (`paintBar`). It is not in the head script, whose edits change the CSP hash.

Runtime strings: scripts that write text at runtime (toasts, button labels) call `i18n.t('<key>')` (`src/core/i18n.ts`). The build embeds only the parts scripts read (the `hero` and `work` parts of `home`, and `home.contact.copied`: `clientStrings` in `src/core/translate.ts`), and only on pages whose `fixedPage(...)` entry in `PAGES` passes `true` as its fifth argument, `strings` (the home page today). `src/i18n/dictionaries.test.ts` checks that every key a script asks for is in those embedded strings, in both languages: write it as a literal, or add it to the test's list of built keys. It does not check which pages embed them (`strings`); a missing string shows as its key.

Runtime data: the charts and the project map do not download the project data. The build embeds what their scripts need: the path chart's series as a `path-data` JSON block (`src/components/Charts/series.ts`), and the map's cards and "Now" in a `<template>` with the layout's inputs as an `nm-data` JSON block (`src/components/NeuralMap/render.ts`). `src/components/NeuralMap/bundle.test.ts` fails if the map's code grows past its budget or carries project text again.

## Head tags and SEO

`renderPage` (`vite-plugins/pages.ts`) writes every SEO tag; templates keep only what is not SEO.

| Tag                   | Source                                                                                                     |
| --------------------- | ---------------------------------------------------------------------------------------------------------- |
| Title, description    | `meta.<page>.*` in `src/i18n/{en,fr}.ts`; projects: their data                                             |
| Canonical, `hreflang` | the page path, per language                                                                                |
| Open Graph, X image   | `public/og-image.png` / `og-image-fr.png` (home, CV, legal, 404); `public/projects/<id>/og.jpg` (projects) |
| JSON-LD               | `src/core/structured-data.ts`                                                                              |
| Sitemap               | `PAGES` (the 404 is left out); `public/robots.txt` points to it                                            |

Site URL and owner: `src/core/site.ts`.

## Folders

```
src/
├── components/   one folder per UI feature (Charts, Footer, Hero, Nav, NeuralMap); internals stay inside
├── core/         site facts, translation, dates, structured data, analytics
├── data/         the content: profile.ts, projects.ts, skills.ts
├── i18n/         interface text: en.ts, fr.ts
├── pages/        per page: blocks, entry script, styles; content/render.ts maps blocks
├── styles/       tokens.css (tokens, themes), base.css (shared pieces)
└── ui/           shared helpers: icons, videos, motion, reveals
public/           served as is: icons, social images, QR codes, project media
vite-plugins/     build-time rendering (pages.ts) and shared head tags (shared-head.ts)
```

Every file, with what it exports and who uses it: `.claude/codemap.md` (generated). Configs and workflows: [repo-map.md](repo-map.md).

Imports:

- Across folders: the `@/` alias (`@/core/i18n`). Within a folder: `./`.
- Everything `vite-plugins/*.ts` imports, transitively, runs in Node at build time: blocks, `render.ts`, `src/data/`, `src/core/`, `src/i18n/`, parts of `src/components/` and `src/ui/`. Those modules use relative `.ts` imports only. `src/pages/node-safe.test.ts` follows the imports from `vite-plugins/pages.ts` and `vite-plugins/shared-head.ts` and fails on anything else.
- HTML templates stay at the repo root, so their URLs do not change.

## Security headers and CSP

Strict Content-Security-Policy: own origin only, no `unsafe-inline` ([ADR 0005](adr/0005-strict-csp.md)). Headers live in `vercel.json`; `vite preview` serves the same ones (`vite.config.ts`), so CSP problems show up locally and in browser tests.

Rules for HTML and scripts:

- No inline `style="…"`, inline `<script>` or inline event handlers in templates (`src/pages/headers.test.ts`). Set styles from JS through the CSSOM.
- The one inline script is the head script, allowed by its sha256 hash.
- Content stays readable without JavaScript: reveals hide only under `html.js`. Controls that need a script hide without it (`html:not(.js)`: the theme menu, the pause button, the section menu's button, the path chart's range buttons, the copy-email button, a gallery's arrows, dots and counter): a gallery shows every picture and the nav its section links. Respect `prefers-reduced-motion` and the visitor's pause ([Motion](#motion)).

| Header or rule              | Vercel (production)    | `npm run preview` (port 4173)       | WebKit browser-test server (port 4174, CI)            |
| --------------------------- | ---------------------- | ----------------------------------- | ----------------------------------------------------- |
| CSP and security headers    | `vercel.json`          | same                                | same                                                  |
| `upgrade-insecure-requests` | yes                    | removed (breaks `http://localhost`) | removed                                               |
| Cross-Origin-Opener-Policy  | yes                    | yes                                 | removed (`PREVIEW_WITHOUT_COOP`, WebKit stalls on it) |
| Cache-Control               | `vercel.json` rules    | `no-cache` on everything            | `no-cache` on everything                              |
| Redirects (`vercel.json`)   | yes                    | not served (404)                    | not served                                            |
| Unknown URL                 | `404.html`, status 404 | empty 404                           | empty 404 (`e2e/not-found.spec.ts` stubs it)          |

`npm run dev` sends none of these headers: CSP problems show only in `npm run preview` and the browser tests.

## Runtime details

- Fonts: Schibsted Grotesk (variable) and IBM Plex Mono, self-hosted with Fontsource, so pages make no third-party requests ([ADR 0004](adr/0004-no-third-party-requests.md)).
- Videos: `preload="none"`, played only on screen (IntersectionObserver in `src/ui/video.ts`), paused off screen. A video the visitor paused stays paused. Under `prefers-reduced-motion` they never autoplay; while animations are paused they stop, and play again once the pause is lifted.
- Analytics: Vercel Web Analytics, cookie-free, loaded only in builds made on Vercel (`IS_VERCEL_BUILD` in `vite.config.ts`, script in `src/core/analytics.ts`), and never in a browser that objected ([operations.md](operations.md#analytics-opt-out)).
- Themes: sets of custom properties on `html[data-theme]` in `src/styles/tokens.css`; the list is in `src/components/Nav/themes.ts`.
- Touch targets: on a coarse pointer every control is at least 44px square, without overlapping its neighbour. A small one keeps its look and gets an invisible hit area (an `::after` set by `--hit`, next to the element's own styles); controls side by side grow instead (the hero's dots, the domain chips, the range buttons). One exception: a project gallery's dots reach 44px up and down but stay 24px wide, side by side (WCAG 2.5.8 asks for 24px). `e2e/phone.spec.ts` checks the home, CV and 404 controls at 375px; `e2e/project.spec.ts` the project page's links, footer and gallery.

### Nav

The bar is HTML from the build (`src/components/Nav/render.ts`); `Nav.ts` adds the behaviour, `Nav.css` the layout.

| Piece          | How                                                                                                                                                                                                                                                                                                                                            |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Section links  | In the bar above 768px. At 768px and below a button (`aria-expanded`, `aria-controls`) folds them into a drop-down: a disclosure, so Tab walks the links; Escape or a press outside closes it and returns the focus to the button, and a followed link closes it too                                                                           |
| Without JS     | The section button, the pause and the theme menu hide (`html:not(.js)`); the section links stay in the bar, in a row that scrolls sideways when the screen is too narrow; a row cut short fades at the end that has more to show (a scroll-driven mask, where the browser has them) and lines up on its last link when the keyboard reaches it |
| Theme menu     | `role="menu"` named by its button; the checked theme is its one Tab stop (roving `tabindex`), the arrows, Home and End move, Escape returns to the button                                                                                                                                                                                      |
| Current page   | `aria-current="page"` on a nav or footer link to the page itself (`src/components/Footer/render.ts` too)                                                                                                                                                                                                                                       |
| Selected state | A 1px ring in `--muted` (5:1 or more on its fills, WCAG 1.4.11) on the current language, the checked theme, the section in view in the drop-down and the pressed option of a segmented control (`src/styles/base.css`)                                                                                                                         |
| Touch targets  | On a coarse pointer every control gets a `::after` 44px tall that reaches half the gap (`--nav-gap`) to each side, so neighbours meet without overlapping: 44px wide or more from 360px; narrower, the row is full and the targets meet edge to edge                                                                                           |
| Narrow phones  | Below 375px the bar's margins shrink, below 360px and at 300px the gaps and the language pill, so the bar keeps one line down to 280px                                                                                                                                                                                                         |
| Hover (mouse)  | Text steps to ink (the name, already ink, to muted), pills and round buttons take the raised fill, the CV fades a little like the other filled buttons                                                                                                                                                                                         |
| Forced colours | The theme swatch keeps its colours inside a `CanvasText` line; drop-downs get an opaque `Canvas` background                                                                                                                                                                                                                                    |

### Motion

A pause button in the nav, on every page, holds still everything that moves by itself (WCAG 2.2.2). The hero's own pause button switches the same pause. The choice is remembered (`PAUSE_KEY` in `src/ui/motion.ts`); the head script reads it and adds `html.still` before the first paint.

| Piece                     | Where                                                                                                                                               |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| State, getter and setter  | `motionPaused()`, `pauseMotion()` in `src/ui/motion.ts`                                                                                             |
| "Nothing may move" check  | `holdStill()`: paused or `prefers-reduced-motion`. Loops, timers and videos use it                                                                  |
| React at once             | `onStillChange()`: the pause switched, or reduced motion turned on or off mid-visit                                                                 |
| Buttons                   | the nav's (`src/components/Nav/`) and the hero's (`src/components/Hero/Hero.ts`): `aria-pressed`, a name that stays                                 |
| CSS loops                 | opt-in: they run only under `@media (prefers-reduced-motion: no-preference)` and `:root:not(.still)` (the scroll cue in `Hero.css`)                 |
| JS-started CSS animations | the story and deck lines run under the class `playing`, which their timer sets only when `holdStill()` is false (`src/components/Charts/Charts.ts`) |

What the pause stops: the hero simulation and its title rotation, the project map's drift and thoughts (its frame loop stops once the last glow fades, and a cursor over it wakes it), the story and numbers timers, the scroll cue, project videos. What it leaves to reduced motion only: one-shot entrances (reveals, chart draw-ins, count-ups, the map's boot) and effects that follow the visitor's own input (smooth scrolling, the hero's scroll lift, hover and menu transitions); those still check `prefersReducedMotion()`.

Without JavaScript the nav button is hidden (`html:not(.js)`). Under `prefers-reduced-motion: reduce` both buttons are hidden: nothing moves by itself, so there is nothing to pause.

In-page links on the home page glide to their section (`src/ui/glide.ts`), or jump there at once under reduced motion. Either way the hash replaces the current history entry and the section takes the focus.

## Recipes

### Add a page

| Step                                                                                                                      | File                                                                 |
| ------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| 1. Template with empty `data-render` / `data-i18n` slots, no inline code (start from a copy of `cv.html`)                 | `<name>.html` at the root                                            |
| 2. Entry script and styles                                                                                                | `src/pages/<name>/<name>.ts`, `<name>.css`                           |
| 3. Blocks, registered in `BLOCKS` (import them with a relative `.ts` path, like `home` and `cv`)                          | `src/pages/<name>/blocks.ts`, `src/pages/content/render.ts`          |
| 4. Page entry: `fixedPage(path, template, key, jsonLd?, strings?)`; its template becomes a build input (`vite.config.ts`) | `PAGES` in `vite-plugins/pages.ts`                                   |
| 5. Title and description (lengths checked by `src/pages/pages.test.ts`)                                                   | `meta.<key>.*` in `src/i18n/{en,fr}.ts`                              |
| 6. Browser tests and Lighthouse                                                                                           | page list in `e2e/pages.spec.ts`, URLs in `config/lighthouserc.json` |

`src/pages/pages.test.ts` and `src/pages/content/render.test.ts` then check the tags, the sitemap and the blocks. A page whose script needs other runtime strings also needs them added to `clientStrings`. A link to it in the top nav goes in `src/components/Nav/render.ts`.

### Add a third-party origin

1. Add the origin to the matching directive in the CSP in `vercel.json`.
2. Loosen the matching lock in `src/pages/headers.test.ts`: "locks every fetch to our own origin", or for scripts and styles the test that pins `script-src` and `style-src`.
3. Allow it in `e2e/pages.spec.ts` ("no request leaves our own origin").
4. Add an ADR that supersedes [ADR 0004](adr/0004-no-third-party-requests.md) and amends [ADR 0005](adr/0005-strict-csp.md).

### Change the head script

1. Edit `HEAD_SCRIPT` in `vite-plugins/shared-head.ts`.
2. Run `npm test`: `src/pages/headers.test.ts` fails and prints the new hash on the `- Expected` line.
3. Put the hash in `script-src` in `vercel.json`. `src/pages/head-script.test.ts` covers the behaviour.

### Add a theme

1. Its `[data-theme='<id>']` block in `src/styles/tokens.css`, with the same custom properties as the others.
2. Its id and its browser bar colour (its `--bg`) in `src/components/Nav/themes.ts`.
3. Its name under `site.themes` in both dictionaries.

The menu swatch is drawn from the token block.

`src/components/Nav/themes.test.ts` checks the block, its properties, the id, the bar colour and both names.
