# Content

Facts live once, in `src/data/`, with English and French side by side (`{ en, fr }`; a missing language is a type error). Charts, the project map, counts, the CV, the social images and the JSON-LD are computed from them ([ADR 0008](adr/0008-content-as-data.md)).

## What lives where

| Content                                                       | Where                                                                      | Shows on                                                   |
| ------------------------------------------------------------- | -------------------------------------------------------------------------- | ---------------------------------------------------------- |
| Jobs                                                          | `EXPERIENCES` in `src/data/profile.ts`                                     | CV, CV PDF, story under the path chart                     |
| Education                                                     | `EDUCATION`                                                                | CV, home                                                   |
| Path chart milestones                                         | `CHECKPOINTS`                                                              | path chart and its story                                   |
| What is happening now, availability                           | `NOW`                                                                      | home, project map, social images                           |
| City                                                          | `LOCATION`                                                                 | CV                                                         |
| CV skills                                                     | `SKILLS`                                                                   | CV, JSON-LD                                                |
| Projects the CV lists                                         | `CV_PROJECTS`                                                              | CV                                                         |
| Projects                                                      | `PROJECTS` in `src/data/projects.ts`                                       | map, list, charts, counts, project pages, sitemap, JSON-LD |
| How tags become skills                                        | `src/data/skills.ts`                                                       | map similarity, chart counts, "Shares..." on project pages |
| Interface words (nav, headings, buttons)                      | `src/i18n/{en,fr}.ts`                                                      | every page                                                 |
| Legal notice and privacy text                                 | `legal` in `src/i18n/{en,fr}.ts`; its links in `src/pages/legal/blocks.ts` | legal page ([below](#legal-notice-and-privacy))            |
| Site URL; owner name, email, links, city and school (`OWNER`) | `src/core/site.ts`                                                         | every page, social images, JSON-LD                         |

## Rules

- EN and FR change together. Write native French, not a word-for-word copy of the English.
- Real data only: charts and the map compute everything from the data; nothing typed in by hand.
- No AI clichés. ASCII hyphens in date ranges (`2024-2026`).
- The name is spelled `COMBE--BRACCIALE`.
- Team projects: never "I built X". Say the team size and your own part (`team.role`).
- Texts may use `<strong>` and `<br>`, never classes or styles. `src/data/profile.test.ts` rejects `class=` and `style=` in `profile.ts` only.
- One spelling per skill across projects (`src/data/projects.test.ts`).
- A `/` splits a tag into skills (`C/C++` is two), except the names in `WHOLE` (`CI/CD`). `ALIASES` maps other names (`RL`).
- A CV skill label with `/` or `(` needs an entry in `SKILL_ENTITIES` (`src/core/structured-data.ts`), so search engines get real names.
- Write plain spaces and plain hyphens. The build adds the non-breaking spaces to the text of every page (`typeset` in `src/core/text.ts`, run by `renderPage`): in French before `; : ! ? % »`, after `«` and inside numbers (`1 406`); in every language around `±`, before a `·` separator, and inside a short date (`sept. 2026`, `9 October`). The strings scripts write at runtime get them too (`clientStrings`); attributes do not.
- Hyphenated words that would strand a short part on a line (`e-mail`, `Écrivez-moi`, `5-week`), and the name with its double hyphen, never break: the same pass wraps them in `span.nowrap` (`keepsWhole`). The text itself is unchanged, so a copy and search engines read it as written. SVG text and runtime strings are left alone.
- Titles balance their lines and paragraphs avoid a lone last word (`text-wrap-style` in `src/styles/base.css`). Two words that do not fit on one line still take a line each.

## Recipes

### Add a project

1. Media in `public/projects/<id>/` (see [Media](#media)).
2. A `ProjectEntry` in `PROJECTS`:

    | Field         | Value                                                                                                                                                                          |
    | ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
    | `id`, `title` | URL id, display name                                                                                                                                                           |
    | `description` | `{ en, fr }`; minimum length in `src/data/projects.test.ts`, page meta clamped by `clampWords`                                                                                 |
    | `tags`        | skills, one spelling each                                                                                                                                                      |
    | `category`    | one of `DOMAINS`, with its name under `home.domains` in both dictionaries                                                                                                      |
    | `year`        | one of `PERIODS`; a `Tek1`-`Tek3` project's `date` must fall in that school year, counted from the `epitech` checkpoint                                                        |
    | `date`        | start month, `YYYY-MM`, real and past (path chart, "learned this year")                                                                                                        |
    | `featured`    | `true` for the home page's "Selected work" (exactly 3)                                                                                                                         |
    | `team`        | `{ size, role }`, from the repository's history                                                                                                                                |
    | `result`      | one concrete outcome the repository shows                                                                                                                                      |
    | `github`      | full GitHub URL, or `''` to hide the link                                                                                                                                      |
    | `site`        | the running site's full URL, if the project has one: the page's button, "View the code" then a plain link after it                                                             |
    | `media`       | `{ type: 'video', src }`, `{ type: 'image', src, alt }` or `{ type: 'gallery', images: [{ src, alt }] }`; `src` is a URL path (`/projects/<id>/<file>`), `alt` is `{ en, fr }` |

3. `npm run media`: poster, card copies (small WebP copies of the still, see [Media](#media)) and the 1200×630 social image `og.jpg`.

Its page, map node, list entry, counts, sitemap entry and JSON-LD follow. Then `npm test`:

- `src/data/projects.test.ts` checks ids, exactly 3 `featured`, the school-year date, a real past month, media files and formats, description lengths, both languages, the GitHub and site links, and the domain's name and map button.
- `src/components/NeuralMap/graph.test.ts` fails if the map cannot place the new card without overlap. A valid project can trigger it, depending on its category and period. That is a layout limit: adjust `ORBIT` (rings per period), `CARD` (spacing) or `MAP_MAX` (cards shown) in `src/components/NeuralMap/graph.ts`, then rerun the test.

### Legal notice and privacy

The owner approved the text of `/legal.html` word for word: change it only with his sign-off, in both languages. Its structure (headings, lists, the measurement switch) is in `legal.html`; the email comes from `OWNER`.

- A change of host, or of what the analytics record or where, makes it wrong: update the hosting address, the measurement paragraph and its list (processor, Data Privacy Framework, retention) in the same change.
- The Asciarium section (`#asciarium`) describes what [Asciarium](https://github.com/Nexlein/Asciarium) stores: a change there to its data, cookie, retention or processors updates both of the section's lists, with the owner's sign-off.
- What it relies on: [LCEN art. 1-1](https://www.legifrance.gouv.fr/loda/article_lc/LEGIARTI000049568614), [CNIL on audience measurement](https://www.cnil.fr/fr/cookies-solutions-pour-les-outils-de-mesure-daudience) and [its cookie FAQ](https://www.cnil.fr/fr/cookies-et-autres-traceurs/regles/cookies/FAQ) (objection under legitimate interest), [GDPR art. 13](https://www.cnil.fr/fr/reglement-europeen-protection-donnees/chapitre3#Article13), Vercel's [terms](https://vercel.com/legal/terms), [analytics privacy](https://vercel.com/docs/analytics/privacy-policy), [DPF certification](https://vercel.com/kb/guide/is-vercel-certified-under-dpf) and [request logs](https://vercel.com/docs/drains/reference/logs) (IP address and browser), and the [EDPB on Article 6(1)(b)](https://www.edpb.europa.eu/our-work-tools/our-documents/guidelines/guidelines-22019-processing-personal-data-under-article-61b_en) (a contract must exist: Asciarium, with no terms of use, rests on legitimate interest).

### Add a job or a milestone

1. A job: append it to `EXPERIENCES`. It shows on the CV and the CV PDF.
2. To show it on the path chart and its story, add a `CHECKPOINTS` entry. Milestones without a project (school, certifications) work the same way.
3. Keep the `epitech` checkpoint: the chart's school-year band counts from it.

The path chart's ranges are `RANGES` in `src/components/Charts/data.ts`. Steps are whole months.

### Update the profile or the CV

1. Edit `src/data/profile.ts`; city, school, email and links are `OWNER` in `src/core/site.ts`; interface words are in the dictionaries.
2. `npm run media:brand` if availability, city, school or role changed: it redraws `public/og-image.png`, `og-image-fr.png`, the icons (`favicon.png`, `icon-48.png`, `apple-touch-icon.png`, `icon-192.png`) and `favicon.ico` (the 32 and 48 PNGs in one file) from `NOW`, `OWNER`, `SITE` and the dictionaries. These files are committed outputs, not rebuilt on deploy.
3. `npm run build`, then `npm run cv:pdf`: it fails if the CV no longer fits on one A4 page.

### Retire or rename a project

1. Remove or rename it in `PROJECTS` and `public/projects/<id>/`.
2. Update `CV_PROJECTS` in `src/data/profile.ts`: its `id` and `also` fields name projects, and only `id` is tested (a stale `also` prints the raw id).
3. A retired URL: add its id to the redirect pattern in `vercel.json` (`/projects/:id(...)` → `/#work`, and the `/fr/` twin). A renamed one: redirect the old path to the new page.
4. `zappy` is the canary page. Renaming or retiring it means updating every file that names it:

    | File                                                    | Uses it for                           |
    | ------------------------------------------------------- | ------------------------------------- |
    | `config/lighthouserc.json`                              | audited URLs (EN, FR)                 |
    | `.github/workflows/uptime.yml`                          | production probe (EN, FR)             |
    | `e2e/pages.spec.ts`                                     | page list, fonts, origin, overflow    |
    | `e2e/home-nav.spec.ts`                                  | nav and theme checks                  |
    | `src/pages/pages.test.ts`                               | project page and sitemap expectations |
    | `src/ui/video.test.ts`                                  | poster example                        |
    | `vite-plugins/pages.ts`, `src/components/Nav/render.ts` | comment examples                      |

    `git grep -l zappy` lists them, the docs' own examples included. The browser tests and Lighthouse URLs are only checked in CI.

## Media

Project media lives in `public/projects/<id>/` and must be web-ready. `src/data/projects.test.ts` checks types and that derived files exist, not sizes.

| Kind        | Format and limit                                                           | Made by                                                             |
| ----------- | -------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| Image       | WebP, at most 1200 px on the long side                                     | by hand (`ffmpeg` below)                                            |
| Video       | H.264 MP4, no audio, at most 960 px wide, `faststart`                      | `npm run media:video -- public/projects/<id>/<name>.mp4` (in place) |
| Poster      | `<name>.poster.webp`, one per video                                        | `npm run media`                                                     |
| Card copies | `<name>.320.webp`, `<name>.640.webp` for a project whose still is an image | `npm run media`                                                     |
| Social      | `og.jpg`, 1200×630                                                         | `npm run media`                                                     |

```bash
# An image, resized to 1200 px at most
ffmpeg -i in.png -vf "scale='min(1200,iw)':'min(1200,ih)':force_original_aspect_ratio=decrease" -quality 80 out.webp
# Redo derived files (only missing ones are made by default)
npm run media -- --force=posters,og
```

- Bernstein and Survivor use hand-made card crops of their composite image. `--force=thumbs` (`thumbs` = card copies) would replace them with plain downscales.
- QR codes: the CV prints `public/qrcode.svg` (`https://nexlein.dev/`) and `public/qrcode-fr.svg` (`https://nexlein.dev/fr/`). To redo one:
    1. `uvx --from qrcode qr --factory=svg-path --error-correction=M <url>`
    2. Copy the `d` of its `<path>` into the black path of the existing file, in place of the old one. The file keeps its form: `shape-rendering="crispEdges"`, a white square, then one black path. A URL of another length can change the code's size: the `viewBox` and the white square follow the new one's `viewBox`.
    3. Check that it decodes to the URL (any QR reader).
