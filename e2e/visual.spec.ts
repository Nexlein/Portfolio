// Visual tests: a full-page screenshot of each main page, per theme, wide and on a phone, compared with the baselines
// in visual.spec.ts-snapshots/. Pixels differ between machines, so they run only in Playwright's Docker image, through
// npm run test:visual (scripts/visual.ts); npm run test:e2e leaves them out. What moves or follows the date is masked.
import { existsSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { Page, Route } from '@playwright/test';
import { test, expect } from './fixtures';
import { localizedPath } from '../src/core/lang';
import { THEMES } from '../src/components/Nav/themes';

/** Every request to this origin is answered from dist/ (serve, below): no server in the container. localhost keeps
 * the page a secure context, as on the real site. */
const ORIGIN = 'http://localhost';
const DIST = resolve('dist');

/** French for the home only: the other pages share their layout with English, word lengths aside. */
const PAGES = [
    { name: 'home', path: '/', langs: ['en', 'fr'] as const },
    { name: 'project', path: '/projects/dashboard.html', langs: ['en'] as const }, // a picture gallery, no video
    { name: 'cv', path: '/cv.html', langs: ['en'] as const },
    { name: 'legal', path: '/legal.html', langs: ['en'] as const }
];

const SIZES = {
    wide: { viewport: { width: 1280, height: 800 } },
    phone: { viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true }
};

/** Answers like vite preview, without vercel.json's headers: a folder serves its index.html, a missing file the 404
 * page. */
async function serve(route: Route): Promise<void> {
    const { pathname } = new URL(route.request().url());
    const file = join(DIST, decodeURIComponent(pathname), pathname.endsWith('/') ? 'index.html' : '');
    if (existsSync(file) && statSync(file).isFile()) return route.fulfill({ path: file });
    return route.fulfill({ status: 404, path: join(DIST, '404.html') });
}

/** Before any page script: the theme as the nav stores it, every animation paused as the nav's button does
 * (src/ui/motion.ts), and Math.random seeded, so the hero opens on the same simulation, with the same dot lit. */
function settle(theme: string): void {
    localStorage.setItem('theme', theme);
    localStorage.setItem('motion-paused', '1');
    let seed = 1;
    Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}

/** Down to the bottom and back, half a screen at a time: lazy images load, and every block that reveals on scroll is
 * in (reduced motion only shortens the fade). */
async function scrollThrough(page: Page): Promise<void> {
    await page.evaluate(async () => {
        for (let y = 0; y < document.documentElement.scrollHeight; y += innerHeight / 2) {
            scrollTo({ top: y, behavior: 'instant' });
            await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
        }
        scrollTo({ top: 0, behavior: 'instant' });
        await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
    });
    // A block out of sight sideways (the next card of a phone's scroller) waits for a swipe, as it does for a visitor
    await page.waitForFunction(() =>
        [...document.querySelectorAll('.reveal:not(.in)')].every((block) => {
            const box = block.getBoundingClientRect();
            return !box.width || box.left >= innerWidth || box.right <= 0;
        })
    );
    await page.waitForFunction(() => [...document.images].every((img) => img.complete || !img.getClientRects().length));
    await page.evaluate(() => document.fonts.ready);
}

/** What changes by itself or with the build month, masked: the project map, the path chart (drawn up to the build
 * month), the numbers deck (counts over the last year) and any video. */
const moving = (page: Page) =>
    ['.map-host', '.path-chart', '.numbers-body', 'video'].map((selector) => page.locator(selector));

/** The hero simulation fills the first screen behind the words: hidden rather than masked, so the words still count.
 * A style tag in the page: toHaveScreenshot's own style option left the canvas drawn. */
const HIDE_HERO_FIELD = '.hero-field { visibility: hidden; }';

// The strict CSP would refuse the screenshot's own stylesheet (animations, caret) and the tag below: serve() sends
// none, and bypassCSP holds if it ever does, as in home-hero.spec.ts
test.use({ baseURL: ORIGIN, bypassCSP: true, reducedMotion: 'reduce', locale: 'en-US' });

test.beforeEach(async ({ page }) => {
    await page.route(`${ORIGIN}/**`, serve);
});

for (const [size, device] of Object.entries(SIZES)) {
    test.describe(size, () => {
        test.use(device);

        for (const { name, path, langs } of PAGES)
            for (const lang of langs)
                for (const theme of THEMES)
                    test(`${name} ${lang} ${theme}`, async ({ page }) => {
                        await page.addInitScript(settle, theme);
                        await page.goto(localizedPath(path, lang));
                        await scrollThrough(page);
                        await page.addStyleTag({ content: HIDE_HERO_FIELD });
                        await expect(page).toHaveScreenshot(`${name}-${lang}-${theme}-${size}.png`, {
                            fullPage: true,
                            mask: moving(page),
                            animations: 'disabled',
                            caret: 'hide',
                            scale: 'css',
                            // Shots come out byte for byte the same run after run. The margin is for another CPU's
                            // anti-aliasing: a few pixels, a shade apart. A changed word or a moved block is hundreds
                            threshold: 0.1,
                            maxDiffPixels: 50
                        });
                    });
    });
}
