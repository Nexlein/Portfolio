# Checks

What runs where, from a commit to a release. One list of checks for local and CI: `npm run check` ([ADR 0014](adr/0014-npm-run-check.md)).

```mermaid
flowchart LR
    accTitle: Where each check runs
    accDescr: A commit and a push run the Git hooks. A pull request runs the CI jobs, the Renovate config check and the Vercel preview. Pull requests into main must pass all of them.
    commit["git commit, git push"] --> hooks["Git hooks<br/>pre-commit, commit-msg<br/>pre-push (npm run check:fast)"]
    hooks --> pr["Pull request"]
    pr --> ci["ci.yml<br/>Format, typecheck, test, build<br/>(npm run check, then the build)<br/>then Lighthouse, Browser tests, CV PDF"]
    pr --> rc["renovate-config.yml<br/>Renovate config"]
    pr --> vercel["Vercel preview"]
    ci --> main["Required to merge into main"]
    rc --> main
    vercel --> main
```

## Local

| Step                   | Runs                                                                                                                                                                            |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `.husky/in-mise.sh`    | sourced by pre-commit and pre-push: runs the hook again inside mise, so any Git client finds the tools                                                                          |
| `.husky/pre-commit`    | `.husky/no-secrets.sh` → `lint-staged` → `npm run typecheck` → `npm run test` → `npm run codemap` (and stages `.claude/codemap.md`)                                             |
| `.husky/no-secrets.sh` | blocks `.env` files; gitleaks on staged changes (no gitleaks, no commit)                                                                                                        |
| `.lintstagedrc`        | staged TS/JS: Oxlint fix + Prettier; CSS: Stylelint fix + Prettier; workflows: actionlint; workflows and actions: zizmor; hooks and shell scripts: shellcheck; others: Prettier |
| `.husky/commit-msg`    | first line must be a Conventional Commit                                                                                                                                        |
| `.husky/pre-push`      | `npm run check:fast` (the check without `npm audit`), only when the push sends `HEAD`                                                                                           |

Commit message rule (`.husky/commit-msg`, local only, CI does not check it):

- `type(scope)!: subject`, with type one of `feat fix docs style refactor perf test build ci chore revert`.
- Scope is optional, characters `a-z 0-9 . _ -`.
- `Merge …`, `Revert "…"`, `fixup! …` and `squash! …` pass as they are.

Tools the hooks need come from `mise.toml`, and the hooks run inside mise. `mise run setup` installs the tools, then runs `npm ci`, whose `prepare` script installs the hooks. Never pass `--no-verify`.

`npm run check` runs the `check` script in `package.json`: `npm audit`, then `check:fast`. It stops at the first failure.

It needs the network (`npm audit`). Two checks see tracked files only, so stage a new file first: `format:check` (`scripts/format.ts`) and the docs test (a file a doc names must be tracked).

## CI

| Workflow                                | When                                   | Jobs (`name:`)                                                                                                                                                                           |
| --------------------------------------- | -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `.github/workflows/ci.yml`              | every PR, every push to `main`         | Format, typecheck, test, build → Lighthouse, Browser tests (one job per engine, then `Browser tests`), CV PDF, Visual (not required) → Publish CV (push to `main` only)                  |
| `.github/workflows/renovate-config.yml` | every PR                               | Renovate config (validates `renovate.json` only when the PR changes it)                                                                                                                  |
| `.github/workflows/uptime.yml`          | scheduled, by hand                     | Production answers ([operations.md](operations.md#scheduled-jobs))                                                                                                                       |
| `.github/workflows/rebuild.yml`         | scheduled, by hand                     | Rebuild production                                                                                                                                                                       |
| `.github/workflows/codeql.yml`          | every PR, every push to `main`, weekly | Analyze (javascript-typescript), Analyze (actions); tests and `e2e/` left out (`.github/codeql/codeql-config.yml`); not a required check ([ADR 0017](adr/0017-codeql-advanced-setup.md)) |
| Dependabot security updates (GitHub)    | on an advisory                         | PRs into `main` ([operations.md](operations.md#dependency-updates))                                                                                                                      |

Composite actions: `.github/actions/setup` (Node from `mise.toml`, npm cache, `npm ci`) and `.github/actions/browsers` (Playwright browsers and their system packages).

> [!WARNING]
> Required checks on `main` match job `name:` strings. Renaming a job in `ci.yml` or `renovate-config.yml` blocks every PR into `main` until the branch rule is updated. The engines run as `Browser tests (chromium)`, `(firefox)` and `(webkit)`; the required one is the `Browser tests` job that sums them up. This is also why no workflow uses `paths-ignore` and the Renovate config job runs on every PR: a required check must always report. `Visual` is not required: its failure shows on the PR, and the merge stays possible.

## Unit tests

Vitest, colocated as `src/**/*.test.ts`. DOM tests start with `// @vitest-environment happy-dom`. A new test file needs a row here: `src/docs.test.ts` fails otherwise.

| Test                                                                                          | Checks                                                                                                                                                                                                                                           |
| --------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `src/docs.test.ts`                                                                            | docs: relative links and anchors, tracked repo paths, bare file names, `npm run` scripts, indexes, and a row in this table for every test file                                                                                                   |
| `src/i18n/dictionaries.test.ts`                                                               | EN and FR have the same keys and `{slots}`; every key a page or script asks for exists                                                                                                                                                           |
| `src/data/profile.test.ts`                                                                    | profile text in every language, no styling or classes, unique ids, ordered dates                                                                                                                                                                 |
| `src/data/projects.test.ts`                                                                   | unique ids, exactly 3 featured, school-year dates, real past months, one spelling per skill, media exist (WebP/MP4, posters, card copies), descriptions and alt texts in both languages, GitHub and site links, a domain name and its map button |
| `src/data/skills.test.ts`                                                                     | tags to skills: `C/C++`, `RL`, `CI/CD`, case                                                                                                                                                                                                     |
| `src/pages/pages.test.ts`                                                                     | every page in every language: lang, filled text, one `h1`, head tags, 1200×630 image, canonical, `hreflang`, JSON-LD, sitemap, no inline code; the legal page's links and hidden switch                                                          |
| `src/pages/headers.test.ts`                                                                   | CSP: head script by hash only, no `unsafe-*`, own origin; no inline code in the HTML templates; redirects                                                                                                                                        |
| `src/pages/head-script.test.ts`                                                               | theme, animation pause, blocked storage, French browser, French picked; same script as injected                                                                                                                                                  |
| `src/pages/node-safe.test.ts`                                                                 | Node-run modules import only `node:*`, `vite`, `happy-dom` or relative `.ts` files                                                                                                                                                               |
| `src/tooling.test.ts`                                                                         | `npm run lint:tooling` shellchecks every tracked hook and shell script                                                                                                                                                                           |
| `src/pages/seo.test.ts`                                                                       | `robots.txt`                                                                                                                                                                                                                                     |
| `src/pages/content/render.test.ts`                                                            | every `data-render` block exists and is used; CV renders per language; nav and footer mark the current page; the nav's two menus                                                                                                                 |
| `src/pages/project/render.test.ts`                                                            | shared skills between projects                                                                                                                                                                                                                   |
| `src/core/translate.test.ts`                                                                  | an unknown key stops the build; `data-i18n` filling                                                                                                                                                                                              |
| `src/core/i18n.test.ts`                                                                       | runtime strings read from the page                                                                                                                                                                                                               |
| `src/core/analytics.test.ts`                                                                  | analytics only on Vercel builds, same origin, once, never after an opt-out or with storage blocked; no other file loads the script                                                                                                               |
| `src/core/structured-data.test.ts`                                                            | JSON-LD blocks                                                                                                                                                                                                                                   |
| `src/core/text.test.ts`, `src/core/time.test.ts`                                              | text helpers, line breaks (spaces, short dates, words kept whole); month maths in UTC                                                                                                                                                            |
| `src/components/Nav/themes.test.ts`, `src/components/Nav/bar.test.ts`                         | every theme has a token block, a bar colour (its `--bg`) and a name in both languages; the no-JS light fallback is Daylight; `paintBar` sets the browser bar                                                                                     |
| `src/components/Nav/Nav.dom.test.ts`                                                          | the language switch's place: the section across the middle of the screen, else the address's `#hash`, none on the hero                                                                                                                           |
| `src/components/NeuralMap/graph.test.ts`                                                      | map similarity; cards never overlap, up to 40 projects, every width; the same places a step at a time                                                                                                                                            |
| `src/components/NeuralMap/scene.test.ts`                                                      | map geometry helpers                                                                                                                                                                                                                             |
| `src/components/NeuralMap/render.test.ts`                                                     | map board in every language: one card per shown project, in order, named by its title; the layout gets only what it reads                                                                                                                        |
| `src/components/NeuralMap/bundle.test.ts`                                                     | map code, built and minified: under its gzip budget, no project or "Now" text (the page has it)                                                                                                                                                  |
| `src/components/Charts/data.test.ts`                                                          | chart counts from the data                                                                                                                                                                                                                       |
| `src/components/Hero/sims/neural.test.ts`, `src/components/Hero/sims/value-iteration.test.ts` | hero simulations; value iteration on a wide hero draws again only the arrows that change, a capped number a frame, and looks the same                                                                                                            |
| `src/components/Hero/sims/stage.dom.test.ts`                                                  | hero frame loop: about 60 steps a second, whatever the screen's refresh rate                                                                                                                                                                     |
| `src/ui/video.test.ts`, `src/ui/video.dom.test.ts`                                            | video helpers; play on screen only, reduced motion, manual pause, animation pause                                                                                                                                                                |
| `src/ui/motion.dom.test.ts`                                                                   | animation pause: `html.still`, storage, blocked storage, reduced motion, change listeners                                                                                                                                                        |
| `src/ui/boot.test.ts`, `src/ui/glide.test.ts`                                                 | page boot keeps going after an error; easing curve                                                                                                                                                                                               |

## Browser tests

Browser tests (also called e2e): Playwright (`e2e/`, `playwright.config.ts`) against the production build, served by `vite preview` with the production headers.

| Where | Engines                           | Server                                            |
| ----- | --------------------------------- | ------------------------------------------------- |
| Local | desktop and mobile Chromium       | port 4173, reused if already running              |
| CI    | the same, plus Firefox and WebKit | 4173; WebKit on 4174 without COOP, videos stubbed |

- `npm run test:e2e` builds, then runs them. Firefox and WebKit run in CI only ([ADR 0010](adr/0010-test-policy.md)).
- `retries: 0`: a test that needs a second try is a bug.
- The shared fixture (`e2e/fixtures.ts`) fails a test on any console error, uncaught exception or CSP violation. Tests that open their own browser context are not covered.

| Spec                      | Covers                                                                                                                                                              |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `e2e/pages.spec.ts`       | every page: headers, fonts, no errors, no request off the origin, CV PDF links, no sideways scroll, sitemap and robots                                              |
| `e2e/home.spec.ts`        | content without JS (and no control that needs it), copy email, reduced motion, keyboard, print, in-page links (same history and focus without motion)               |
| `e2e/home-hero.spec.ts`   | hero simulations, pause, hidden tab, resize, steady title, quiet hint, dots in forced colours, contrast over the field, scroll cue clear of buttons                 |
| `e2e/home-map.spec.ts`    | project map (desktop; a card under a still cursor stays open, no card covers a label), phone list and its domain filter                                             |
| `e2e/home-charts.spec.ts` | path chart ranges, tooltips, numbers cards, labels in forced colours                                                                                                |
| `e2e/home-nav.spec.ts`    | themes (no JS too), bar colour, theme menu keys and Tab stop, current page, language switch keeping the place, French visitors, section menu, targets               |
| `e2e/project.spec.ts`     | project page: first paint, video focus, gallery (swipe, phones, contrast, no JS), title fit, touch targets, links                                                   |
| `e2e/not-found.spec.ts`   | English and French 404                                                                                                                                              |
| `e2e/legal.spec.ts`       | the footer link on every kind of page; legal page: the measurement switch and its status, kept across a reload; without JS, the text and no switch                  |
| `e2e/pause.spec.ts`       | animation pause: nav button on every page, kept across pages, hero and map (no frames asked for), story and deck, CSS loops, videos, no JS                          |
| `e2e/phone.spec.ts`       | at 375px on touch: 44px targets that never overlap (on a tablet: the scroll cue and the availability pill), contact gutter, no hero or 404 title ending on one word |

## Visual tests

Full-page screenshots of the main pages, compared with the baselines committed in `e2e/visual.spec.ts-snapshots/` (`e2e/visual.spec.ts`).

| What       | Covered                                                                                                                              |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Pages      | home, the Dashboard project page (a picture gallery), CV, legal page                                                                 |
| Languages  | English; French for the home only (the other pages share their layout with English)                                                  |
| Each       | both themes, at 1280×800 and on a 375×812 phone                                                                                      |
| Masked     | the project map (it moves), the path chart and the numbers deck (they follow the build month), videos; the hero simulation is hidden |
| Held still | reduced motion, the animation pause, `Math.random` seeded; the page is scrolled through first, so lazy images and reveals show       |

- Pixels differ between machines (fonts, rendering), so the shots are taken only in Playwright's Docker image for the installed `@playwright/test` (`mcr.microsoft.com/playwright:v<version>-noble`, about 2.6 GB, downloaded on the first run). `scripts/visual.ts` runs it, and needs Docker. Only Playwright's own JavaScript comes from `node_modules`, so a Windows checkout should work too (not tried yet).
- `npm run test:visual` builds, then compares, one browser at a time (under a minute once the image is there). Arguments go to Playwright: `npm run test:visual -- --grep cv`.
- After an intended UI change: `npm run test:visual:update` rewrites the baselines that differ. Look at the new PNGs, then commit them with the change.
- In CI, the `Visual` job runs the same comparison on the `dist` artifact. A diff fails it and uploads `visual-diff`: per failed shot, the expected, actual and diff images (`test-results/`), and the HTML report (`playwright-report/`, open it with `npx playwright show-report playwright-report`).
- Tolerance: a colour threshold of 0.1 per pixel and at most 50 different pixels, for another CPU's anti-aliasing. Two runs give the same bytes; a changed word or a moved block is hundreds of pixels.
- The spec serves `dist/` itself, without a server or network, and the visual project exists only when `scripts/visual.ts` sets `VISUAL_TESTS` (`playwright.config.ts`): `npm run test:e2e` and the browser test jobs leave it out.

## Lighthouse and CV PDF

- Lighthouse (CI job after the build): the pages and minimum scores are in `config/lighthouserc.json`. Every assertion is an error, performance included ([ADR 0010](adr/0010-test-policy.md)). Reports are uploaded as a workflow artifact.
- CV PDF: `npm run cv:pdf` (after a build) prints `/cv.html` and `/fr/cv.html` to A4 into `cv-pdf/` and fails if either needs a second page ([ADR 0007](adr/0007-cv-pdf-release.md)).

## Linting and dead code

| Tool       | Config                                   | Checks                                                                                   |
| ---------- | ---------------------------------------- | ---------------------------------------------------------------------------------------- |
| Oxlint     | `.oxlintrc.json`                         | TypeScript, type-aware, warnings fail ([ADR 0003](adr/0003-oxlint-instead-of-eslint.md)) |
| Stylelint  | `.stylelintrc.json`                      | CSS                                                                                      |
| Prettier   | `.editorconfig`, `.prettierrc`           | every tracked file, except `.prettierignore`                                             |
| knip       | `config/knip.json`                       | unused files, exports and dependencies                                                   |
| actionlint | (none)                                   | workflows, and shellcheck on their `run:` scripts                                        |
| zizmor     | `.github/zizmor.yml`                     | workflow and action security: token scope, template injection, credentials left on disk  |
| shellcheck | `.husky/.shellcheckrc`                   | Git hooks and `scripts/*.sh`                                                             |
| tsc        | `tsconfig.json`, `tsconfig.scripts.json` | site; scripts and configs                                                                |
