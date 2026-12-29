import type { Page } from '@playwright/test';
import { test, expect } from './fixtures';
import { en } from '../src/i18n/en';
import { fr } from '../src/i18n/fr';
import { typeset } from '../src/core/text';

/** The side of a touch target (WCAG 2.5.5, and the size Apple and Google ask for). */
const TARGET = 44;

/**
 * The points of the 44px square centred on each element that miss it (a pseudo-element hit area counts as the
 * element), and where its centre is. 1px in from the square's edges: the browser hit-tests boxes snapped to whole
 * pixels, so a box at x.5 loses half a pixel on one side.
 */
async function targetsOf(page: Page, selector: string) {
    return page.locator(selector).evaluateAll(
        (els, side) =>
            els.map((el) => {
                const r = el.getBoundingClientRect();
                const [cx, cy] = [r.left + r.width / 2, r.top + r.height / 2];
                const reach = side / 2 - 1;
                const steps = [-reach, -reach / 2, 0, reach / 2, reach];
                const missed = steps.flatMap((dx) =>
                    steps
                        .filter((dy) => {
                            const hit = document.elementFromPoint(cx + dx, cy + dy);
                            return !hit || !el.contains(hit);
                        })
                        .map((dy) => `${dx},${dy}`)
                );
                return { name: el.textContent.trim() || el.getAttribute('aria-label'), cx, cy, missed };
            }),
        TARGET
    );
}

/** No two of these squares overlap: their centres are a whole target apart, across or down. */
function apart(targets: { cx: number; cy: number }[]) {
    return targets.every((a, i) =>
        targets
            .slice(i + 1)
            .every((b) => Math.abs(a.cx - b.cx) >= TARGET - 0.5 || Math.abs(a.cy - b.cy) >= TARGET - 0.5)
    );
}

/**
 * The titles matching `selector` whose last line holds a word alone, as "title -> last line". A title of two words on
 * two lines has no better way to break, and is left out.
 */
const endingAlone = (page: Page, selector: string) =>
    page.locator(selector).evaluateAll((els) =>
        els.flatMap((el) => {
            const tops = new Map<number, string[]>();
            const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
            for (let node = walker.nextNode(); node; node = walker.nextNode())
                for (const m of node.nodeValue!.matchAll(/\S+/g)) {
                    const range = document.createRange();
                    range.setStart(node, m.index);
                    range.setEnd(node, m.index + m[0].length);
                    const top = Math.round(range.getBoundingClientRect().top);
                    tops.set(top, [...(tops.get(top) ?? []), m[0]]);
                }
            const lines = [...tops.entries()].toSorted(([a], [b]) => a - b).map(([, words]) => words);
            const last = lines.at(-1) ?? [];
            return lines.length > 1 && lines.flat().length > 2 && last.length === 1
                ? [`${el.textContent} -> ${last[0]}`]
                : [];
        })
    );

/** Every reveal shown, so the targets sit where they rest. */
const settle = (page: Page) =>
    page.evaluate(async () => {
        await document.fonts.ready;
        document.querySelectorAll('.reveal').forEach((el) => el.classList.add('in'));
    });

test.describe('on a 375px touch screen', () => {
    test.use({ viewport: { width: 375, height: 740 }, hasTouch: true, isMobile: true });
    // This block sets its own screen: the phone project would run the desktop one's tests again
    test.beforeEach(() => test.skip(test.info().project.name === 'mobile', 'same run as desktop'));

    // Each group: its targets side by side, scrolled into the middle of the screen together
    const groups = [
        ['/', '.avail'],
        ['/', '.path-range button'],
        ['/', '.exp-nav button'],
        ['/', '.numbers-nav button'],
        ['/', '.hero-pager button'],
        ['/', '.more-btn'],
        ['/', '.query button'],
        ['/', '#contact .actions :is(a, button)'],
        ['/cv.html', '.cv-actions :is(a, button)'],
        ['/404.html', '.notfound .actions a']
    ] as const;

    for (const [path, selector] of groups)
        test(`${path} ${selector}: 44px touch targets that do not overlap`, async ({ page }) => {
            await page.goto(path);
            await settle(page);
            await page
                .locator(selector)
                .first()
                .evaluate((el) => el.scrollIntoView({ block: 'center' }));
            await expect(page.locator(selector).first()).toBeInViewport();
            const targets = await targetsOf(page, selector);
            expect(targets.length).toBeGreaterThan(0);
            for (const { name, missed } of targets) expect(missed, `${name}: points outside its target`).toEqual([]);
            expect(apart(targets)).toBe(true);
        });

    // A block per width rather than page.setViewportSize: in Firefox, with isMobile on, that call can hang
    for (const width of [375, 320])
        test.describe(() => {
            test.use({ viewport: { width, height: 740 } });

            test(`the contact row keeps the page gutter at ${width}px, in both languages`, async ({ page }) => {
                for (const path of ['/', '/fr/']) {
                    await page.goto(`${path}#contact`);
                    await settle(page);
                    const { gutter, left, right } = await page.evaluate(() => {
                        const boxes = [...document.querySelectorAll('#contact .talk :is(p, .actions > *)')].map((el) =>
                            el.getBoundingClientRect()
                        );
                        return {
                            gutter: parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--gutter')),
                            left: Math.min(...boxes.map((b) => b.left)),
                            right: Math.max(...boxes.map((b) => b.right))
                        };
                    });
                    expect(left, path).toBeGreaterThanOrEqual(gutter - 0.5);
                    expect(right, path).toBeLessThanOrEqual(width - gutter + 0.5);
                }
            });
        });

    for (const [path, dict] of [
        ['/', en],
        ['/fr/', fr]
    ] as const)
        test(`${path}: no title in the hero or the 404 ends on a lone word`, async ({ page }) => {
            // Reduced motion: the title stays on the wording the test sets
            await page.emulateMedia({ reducedMotion: 'reduce' });
            await page.goto(path);
            await settle(page);
            const lang = path === '/' ? 'en' : 'fr';
            const line = page.locator('.hero .line:nth-child(2) > span').first();
            for (const key of ['title2', 'title2b', 'title2c'] as const) {
                await line.evaluate((el, text) => (el.textContent = text), typeset(lang, dict.home.hero[key]));
                expect(await endingAlone(page, '.hero h1 .line > span:not(.title-room)')).toEqual([]);
            }
            await page.goto(`${path}404.html`);
            await settle(page);
            expect(await endingAlone(page, '.notfound h1 > span')).toEqual([]);
        });
});

// A tablet held upright: the scroll cue only shows on tall screens wider than a phone, and the availability pill stands
// at another height there, where rounding does not hide a missing pixel
test.describe('on a tablet', () => {
    test.use({ viewport: { width: 768, height: 1024 }, hasTouch: true, isMobile: true });
    test.beforeEach(() => test.skip(test.info().project.name === 'mobile', 'same run as desktop'));

    for (const selector of ['.scroll-cue', '.avail'])
        test(`44px touch target: ${selector}`, async ({ page }) => {
            await page.goto('/');
            await expect(page.locator(selector)).toBeInViewport();
            const [target] = await targetsOf(page, selector);
            expect(target!.missed).toEqual([]);
        });
});
