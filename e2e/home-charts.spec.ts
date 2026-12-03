import { test, expect } from './fixtures';
import { monthName, yearOf } from '../src/core/time';
import { CHECKPOINTS } from '../src/data/profile';
import { en } from '../src/i18n/en';
import { fr } from '../src/i18n/fr';

test.describe('charts', () => {
    test('a point is explained on hover, and again after switching 1y to max and back', async ({ page, isMobile }) => {
        test.skip(isMobile, 'needs a mouse');
        await page.goto('/');
        const chart = page.locator('.path-chart');
        await chart.scrollIntoViewIfNeeded();
        await chart.locator('.path-range button[data-range="1y"]').click();
        await expect(chart).toHaveClass(/\bin\b/); // revealed: no longer moving
        const hit = chart.locator('.hit');
        const box = (await hit.boundingBox())!;
        await hit.hover({ position: { x: box.width * 0.6, y: box.height / 2 }, force: true });
        const tip = chart.locator('.path-tip');
        await expect(tip).toBeVisible();
        // Three plain-text parts: month and school year, the skill count, the last milestone
        await expect(tip.locator(':scope > *')).toHaveCount(3);
        await expect(tip.locator('.mono')).toHaveText(/\d{4}/);
        await expect(tip.locator('strong')).toHaveText(/\d/);
        // Back and forth: each range keeps its plot, and the one that comes back still answers the pointer
        await chart.locator('.path-range button[data-range="max"]').click();
        await chart.locator('.path-range button[data-range="1y"]').click();
        await expect(chart.locator('.path-tip')).toBeHidden();
        await expect(chart.locator('.path-svg')).toHaveCount(1);
        await chart.locator('.hit').hover({ position: { x: box.width * 0.3, y: box.height / 2 }, force: true });
        await expect(chart.locator('.path-tip')).toBeVisible();
    });

    test('each range button is named by what it shows, then by the words for it (WCAG 2.5.3)', async ({ page }) => {
        for (const [path, dict] of [
            ['/', en],
            ['/fr/', fr]
        ] as const) {
            await page.goto(path);
            for (const id of ['1m', '6m', '1y', 'max'] as const) {
                const button = page.locator(`.path-range [data-range="${id}"]`);
                const shown = dict.home.path.ranges[id];
                await expect(button).toHaveAccessibleName(`${shown} (${dict.home.path.rangeNames[id]})`);
                await expect(button).not.toHaveAttribute('aria-label');
                // The words are for screen readers only: the button still shows its short text alone
                expect(
                    await button.evaluate((b) =>
                        [...b.childNodes].map((n) => (n instanceof Element ? '' : n.textContent)).join('')
                    )
                ).toBe(shown);
                expect(await button.locator('.sr-only').boundingBox()).toMatchObject({ width: 1, height: 1 });
            }
        }
    });

    test("a screen reader gets the path chart's values as a table", async ({ page }) => {
        await page.goto('/');
        const table = page.getByRole('table', { name: 'Distinct skills at each step' });
        await expect(table).toBeAttached();
        expect(await table.getByRole('row').count()).toBeGreaterThan(3);
        // Visually hidden (the chart shows the same values), by a wrapper: pages.spec.ts checks it widens no phone
        await expect(page.locator('.sr-only:has(> table)')).toHaveCSS('position', 'absolute');
    });

    test('Escape puts the tooltip and the crosshair away', async ({ page, isMobile }) => {
        test.skip(isMobile, 'needs a mouse');
        await page.goto('/');
        const chart = page.locator('.path-chart');
        await chart.scrollIntoViewIfNeeded();
        await expect(chart).toHaveClass(/\bin\b/);
        const hit = chart.locator('.hit');
        const box = (await hit.boundingBox())!;
        await hit.hover({ position: { x: box.width * 0.6, y: box.height / 2 }, force: true });
        await expect(chart.locator('.path-tip')).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(chart.locator('.path-tip')).toBeHidden();
        await expect(chart.locator('.cross')).toHaveAttribute('visibility', 'hidden');
    });

    test('a tap explains a point, and a tap elsewhere puts it away', async ({ page, isMobile }) => {
        test.skip(!isMobile, 'phones only');
        await page.goto('/');
        const chart = page.locator('.path-chart');
        await chart.scrollIntoViewIfNeeded();
        await expect(chart).toHaveClass(/\bin\b/);
        const box = (await chart.locator('.hit').boundingBox())!;
        await page.touchscreen.tap(box.x + box.width * 0.6, box.y + box.height / 2);
        await expect(chart.locator('.path-tip')).toBeVisible();
        await page.touchscreen.tap(box.x + box.width / 2, box.y - 40);
        await expect(chart.locator('.path-tip')).toBeHidden();
    });

    test('after a range change, a tap on the new plot still explains a point', async ({ page, isMobile }) => {
        test.skip(!isMobile, 'phones only');
        await page.goto('/');
        const chart = page.locator('.path-chart');
        await chart.scrollIntoViewIfNeeded();
        await expect(chart).toHaveClass(/\bin\b/);
        // The plot that was there before the switch is gone: a tap outside it must not put the new one's tooltip away
        await chart.locator('.path-range button[data-range="1y"]').tap();
        await expect(chart.locator('.path-range button[data-range="1y"]')).toHaveAttribute('aria-pressed', 'true');
        const hit = chart.locator('.hit');
        await hit.scrollIntoViewIfNeeded(); // the buttons sit above the plot: the tap on them can leave it below the fold
        const box = (await hit.boundingBox())!;
        await page.touchscreen.tap(box.x + box.width * 0.6, box.y + box.height / 2);
        await expect(chart.locator('.path-tip')).toBeVisible();
    });

    test('the tooltip on a checkpoint gives its month and its own name', async ({ page, isMobile }) => {
        test.skip(isMobile, 'needs a mouse');
        const last = CHECKPOINTS.at(-1)!;
        await page.goto('/');
        const chart = page.locator('.path-chart');
        await chart.scrollIntoViewIfNeeded();
        await expect(chart).toHaveClass(/\bin\b/);
        await chart.locator(`.mark[data-cp="${last.id}"] .mark-hit`).hover({ force: true });
        await expect(chart.locator('.path-tip .mono')).toHaveText(
            new RegExp(`^${monthName(yearOf(last.date), 'en')} · year \\d$`)
        );
        await expect(chart.locator('.path-tip span').last()).toHaveText(last.label.en);
    });

    test('the headline follows the range, like a price chart', async ({ page }) => {
        await page.goto('/');
        const chart = page.locator('.path-chart');
        await chart.scrollIntoViewIfNeeded();
        const delta = chart.locator('.path-delta');
        for (const [range, words] of [
            ['max', /^▲ \+\d+ since /],
            ['1y', /^(▲ \+\d+ \(\d+%\)|0 \(0%\)) past 12 months$/], // 0 after a year without a new skill
            ['6m', /past 6 months$/],
            ['1m', /past month$/]
        ] as const) {
            await chart.locator(`.path-range [data-range="${range}"]`).click();
            await expect(chart.locator(`.path-range [data-range="${range}"]`)).toHaveAttribute('aria-pressed', 'true');
            await expect(delta).toHaveText(words);
        }
        await expect(chart.locator('.path-total .count')).toHaveText(/^\d+$/); // the total itself stays the total
    });

    test('the chart shows where the visitor was, and the tooltip names the school year', async ({ page, isMobile }) => {
        test.skip(isMobile, 'needs a mouse and room for the labels');
        await page.setViewportSize({ width: 1280, height: 900 });
        await page.goto('/');
        const chart = page.locator('.path-chart');
        await chart.scrollIntoViewIfNeeded();
        // Before Epitech, then one per school year: the build's date adds years, data.test.ts has the exact ones
        expect(await chart.locator('.phase').count()).toBeGreaterThanOrEqual(4);
        await expect(chart.locator('.phase-label', { hasText: 'year 2 · 2025-26' })).toBeVisible();
        await expect(chart).toHaveClass(/\bin\b/);
        const hit = chart.locator('.hit');
        const box = (await hit.boundingBox())!;
        await hit.hover({ position: { x: box.width * 0.6, y: box.height / 2 }, force: true });
        await expect(chart.locator('.path-tip .mono')).toHaveText(/\d{4} · (year \d|Before Epitech)/);
    });

    test('the tooltip stays inside a narrow screen', async ({ page, isMobile }) => {
        test.skip(isMobile, 'needs a mouse');
        await page.setViewportSize({ width: 390, height: 800 });
        await page.goto('/');
        const chart = page.locator('.path-chart');
        await chart.scrollIntoViewIfNeeded();
        await expect(chart).toHaveClass(/\bin\b/);
        const hit = chart.locator('.hit');
        const box = (await hit.boundingBox())!;
        await hit.hover({ position: { x: box.width - 1, y: box.height / 2 }, force: true });
        const tip = chart.locator('.path-tip');
        await expect(tip).toBeVisible();
        expect(await tip.evaluate((el) => el.getBoundingClientRect().right)).toBeLessThanOrEqual(390);
    });

    test('the school years and the months stay clear of the curve and the checkpoints', async ({ page, isMobile }) => {
        test.skip(isMobile, 'sets its own widths');
        for (const width of [1280, 768, 320]) {
            await page.setViewportSize({ width, height: 900 });
            await page.goto('/');
            await page.locator('.path-chart').scrollIntoViewIfNeeded();
            const svg = page.locator('.path-svg');
            const labels = await svg.evaluate((el) =>
                [...el.querySelectorAll<SVGTextElement>('.phase-label, .tick')]
                    .filter((t) => getComputedStyle(t).display !== 'none')
                    .map((t) => {
                        const css = getComputedStyle(t);
                        const box = t.getBBox();
                        // Its gap: same place, drawn for the same screens (a tablet may have a name of its own)
                        const gap = [...el.querySelectorAll<SVGRectElement>('.phase-gap')].find(
                            (g) => g.getAttribute('x') === t.getAttribute('x') && getComputedStyle(g).display !== 'none'
                        );
                        // A mask's shapes have no box on screen: their own, moved by their CSS translate (a percentage)
                        const span = gap?.getBBox(),
                            left = span
                                ? span.x + (span.width * parseFloat(getComputedStyle(gap!).translate)) / 100
                                : 0;
                        return {
                            text: t.textContent,
                            phase: t.classList.contains('phase-label'),
                            last: t.closest('g') === el.lastElementChild, // drawn over everything else
                            halo: css.stroke !== 'none' && css.paintOrder.startsWith('stroke'),
                            inGap: !!span && left <= box.x && box.x + box.width <= left + span.width
                        };
                    })
            );
            expect(labels.length).toBeGreaterThan(0);
            for (const l of labels) {
                expect(l.last, `${width} px ${l.text}`).toBe(true);
                // A school year cuts the curve and keeps a halo; a month needs one only where it reaches into the plot
                if (l.phase) expect([l.halo, l.inGap], `${width} px ${l.text}`).toEqual([true, true]);
                if (width === 320) expect(l.halo, `${width} px ${l.text}`).toBe(true);
            }
        }
    });

    test('checkpoint names never touch and school-year names stay in their band, from 320 to 1280 px', async ({
        page,
        isMobile
    }) => {
        test.skip(isMobile, 'sets its own widths');
        for (const width of [320, 601, 700, 768, 900, 901, 1280])
            for (const path of ['/', '/fr/']) {
                await page.setViewportSize({ width, height: 900 });
                await page.goto(path);
                await page.evaluate(() => document.fonts.ready.then(() => {})); // the names are measured in their font
                const chart = page.locator('.path-chart');
                await chart.scrollIntoViewIfNeeded();
                for (const range of ['1m', '6m', '1y', 'max']) {
                    const where = `${width} px ${path} ${range}`;
                    await chart.locator(`.path-range [data-range="${range}"]`).click();
                    const { names, card, years } = await chart.locator('.path-svg').evaluate((svg) => {
                        // What is drawn: each part's box, and the checkpoint it belongs to
                        const drawn = (selector: string) =>
                            [...svg.querySelectorAll(selector)]
                                .filter((el) => getComputedStyle(el).display !== 'none')
                                .map((el) => {
                                    const { left, right, top, bottom } = el.getBoundingClientRect();
                                    const cp = el.closest<SVGElement>('.mark')?.dataset.cp;
                                    return { text: el.textContent, cp, left, right, top, bottom };
                                });
                        const bands = drawn('.phase rect');
                        return {
                            names: drawn('.mark text'),
                            card: svg.closest('.path-chart')!.getBoundingClientRect().toJSON() as DOMRect,
                            // Each school year's name with the band under its middle
                            years: drawn('.phase-label').map((name) => {
                                const mid = (name.left + name.right) / 2;
                                return { name, band: bands.find((b) => b.left <= mid && mid <= b.right)! };
                            })
                        };
                    });
                    names.forEach((a, i) =>
                        names.slice(i + 1).forEach((b) => {
                            const level = a.top < b.bottom && b.top < a.bottom; // on the same line
                            const gap = Math.max(b.left - a.right, a.left - b.right);
                            if (level) expect(gap, `${where}: ${a.text} | ${b.text}`).toBeGreaterThanOrEqual(4);
                        })
                    );
                    for (const n of names) {
                        expect(n.left, `${where}: ${n.text}`).toBeGreaterThanOrEqual(card.left);
                        expect(n.right, `${where}: ${n.text}`).toBeLessThanOrEqual(card.right);
                    }
                    for (const { name, band } of years) {
                        expect(name.left, `${where}: ${name.text}`).toBeGreaterThanOrEqual(band.left);
                        expect(name.right, `${where}: ${name.text}`).toBeLessThanOrEqual(band.right);
                    }
                }
            }
    });

    test('on the narrowest phone and tablet the month labels keep apart, and clear of the values, in every range', async ({
        page,
        isMobile
    }) => {
        test.skip(isMobile, 'sets its own widths');
        for (const [width, path] of [
            [320, '/'],
            [320, '/fr/'],
            [601, '/'],
            [601, '/fr/']
        ] as const) {
            await page.setViewportSize({ width, height: 800 });
            await page.goto(path);
            await page.evaluate(() => document.fonts.ready.then(() => {})); // the labels are measured in Plex Mono
            const chart = page.locator('.path-chart');
            await chart.scrollIntoViewIfNeeded();
            for (const range of ['1m', '6m', '1y', 'max']) {
                const where = `${width} px ${path} ${range}`;
                await chart.locator(`.path-range [data-range="${range}"]`).click();
                const boxes = await chart.locator('.path-svg :is(.grid text, .tick)').evaluateAll((els) =>
                    els
                        .filter((el) => getComputedStyle(el).display !== 'none')
                        .map((el) => {
                            const { left, right } = el.getBoundingClientRect();
                            return { tick: el.classList.contains('tick'), text: el.textContent, left, right };
                        })
                );
                const ticks = boxes.filter((b) => b.tick).toSorted((a, b) => a.left - b.left);
                const values = boxes.filter((b) => !b.tick);
                expect(ticks.length, where).toBeGreaterThanOrEqual(2);
                ticks.slice(1).forEach((tk, i) => {
                    const before = ticks[i]!; // i stops one short of the end
                    expect(tk.left - before.right, `${where}: ${before.text} | ${tk.text}`).toBeGreaterThanOrEqual(4);
                });
                // No month reaches into the column of values on the right, whatever the values are that month
                expect(ticks.at(-1)!.right + 4, where).toBeLessThanOrEqual(Math.min(...values.map((v) => v.left)));
            }
        }
    });

    test('the numbers are a deck: one chart in front, the arrows and the index bring another one forward', async ({
        page,
        isMobile
    }) => {
        await page.goto('/');
        const stage = page.locator('.numbers-row');
        await stage.scrollIntoViewIfNeeded();
        expect(await page.locator('.chart-card').count()).toBeGreaterThanOrEqual(7);
        const front = page.locator('.chart-card[data-pos="0"]');
        await expect(front).toHaveCount(1);
        const first = await front.locator('.card-k').textContent();
        await page.locator('.numbers-next').click();
        await expect(front.locator('.card-k')).not.toHaveText(first!);
        await page.locator('.numbers-prev').click();
        await expect(front.locator('.card-k')).toHaveText(first!);
        if (!isMobile) {
            const third = page.locator('.numbers-index button').nth(3); // the index is desktop only
            await third.click();
            await expect(third).toHaveAttribute('aria-current', 'true');
        }
        await expect(page.locator('.chart-card[data-pos="0"]')).toHaveCount(1);
        expect(await stage.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    });

    test('a click on a card peeking behind the front one brings it forward', async ({ page }) => {
        await page.goto('/');
        await page.locator('.numbers-row').scrollIntoViewIfNeeded();
        const front = page.locator('.chart-card[data-pos="0"] .card-k');
        const first = await front.textContent();
        const peek = await page.evaluate(() => {
            const back = document.querySelector('.chart-card[data-pos="1"]')!.getBoundingClientRect();
            const top = document.querySelector('.chart-card[data-pos="0"]')!.getBoundingClientRect();
            return { x: (back.left + back.right) / 2, y: (back.top + top.top) / 2 };
        });
        await page.mouse.click(peek.x, peek.y);
        await expect(front).not.toHaveText(first!);
    });

    test('the deck turns by itself, and stops while the pointer is on it', async ({ page }) => {
        await page.goto('/');
        await page.locator('.numbers-row').scrollIntoViewIfNeeded();
        const front = page.locator('.chart-card[data-pos="0"] .card-k');
        const first = await front.textContent();
        await page.mouse.move(2, 2);
        await expect(front).not.toHaveText(first!, { timeout: 12000 });
    });

    test('the story under the path chart: one checkpoint at a time, lit on the chart, driven by arrows and hover', async ({
        page
    }) => {
        await page.goto('/');
        const marks = page.locator('.path-svg .mark');
        await page.locator('.exp-card').scrollIntoViewIfNeeded();
        expect(await page.locator('.exp').count()).toBe(await marks.count());
        await expect(page.locator('.exp.on')).toHaveCount(1);
        await expect(page.locator('.path-svg .mark.on')).toHaveCount(1);
        const first = await page.locator('.exp.on').getAttribute('data-cp');
        await page.locator('.exp-next').click();
        await expect(page.locator('.exp.on')).not.toHaveAttribute('data-cp', first!);
        await expect(page.locator('.path-svg .mark.on')).not.toHaveAttribute('data-cp', first!);
        await page.locator('.exp-prev').click();
        await expect(page.locator('.exp.on')).toHaveAttribute('data-cp', first!);
        // Climb2C sits mid-chart, clear of its neighbours on a phone-width plot
        await page.locator('.path-svg .mark[data-cp="climb2c"] .mark-hit').hover({ force: true });
        await expect(page.locator('.exp.on')).toHaveAttribute('data-cp', 'climb2c');
        await expect(page.locator('.path-svg .mark.on')).toHaveAttribute('data-cp', 'climb2c');
    });

    test('a screen reader hears the story and the deck turn when the visitor turns them, never by themselves', async ({
        page
    }) => {
        await page.goto('/');
        for (const [block, item, next, said] of [
            ['.exp-card', '.exp.on', '.exp-next', /^\d+ \/ \d+, .+, .+/],
            ['.numbers', '.chart-card[data-pos="0"] .card-k', '.numbers-next', /^\d+ \/ \d+, .+, .+/]
        ] as const) {
            const live = page.locator(`${block} > [aria-live="polite"]`);
            await page.locator(block).scrollIntoViewIfNeeded();
            await page.mouse.move(2, 2);
            const first = await page.locator(item).evaluate((el) => el.outerHTML);
            await expect(page.locator(item)).not.toHaveJSProperty('outerHTML', first, { timeout: 12000 }); // it turned
            await expect(live).toHaveText('');
            await page.locator(next).click();
            await expect(live).toHaveText(said);
        }
    });

    test('the story turns by itself, and a range change keeps a valid selection', async ({ page }) => {
        await page.goto('/');
        await page.locator('.exp-card').scrollIntoViewIfNeeded();
        await page.mouse.move(2, 2);
        const first = await page.locator('.exp.on').getAttribute('data-cp');
        await expect(page.locator('.exp.on')).not.toHaveAttribute('data-cp', first!, { timeout: 12000 });
        await page.locator('.path-range [data-range="1y"]').click();
        await expect(page.locator('.exp.on')).toHaveCount(1);
        await expect(page.locator('.path-svg .mark.on')).toHaveCount(1);
        await expect(page.locator('.exp-count')).toHaveText(/^1 \/ \d+$/);
    });

    test('moving the pointer about or changing focus does not restart the story timer', async ({ page, isMobile }) => {
        test.skip(isMobile, 'needs a mouse');
        await page.setViewportSize({ width: 1280, height: 2400 }); // the story and the numbers on screen together
        await page.goto('/');
        await page.locator('#numbers').scrollIntoViewIfNeeded();
        await page.mouse.move(2, 2);
        await expect(page.locator('.exp-card')).toHaveClass(/playing/); // the timer runs
        // Every restart drops `playing` for a moment. On a slow runner the step can end during the test, and the story
        // turns (its count changes): only a restart without a turn is a bug
        await page.evaluate(() => {
            const log: string[] = [];
            for (const type of ['pointerover', 'pointerout', 'focusin', 'focusout', 'visibilitychange'])
                document.addEventListener(
                    type,
                    (e) => log.push(`${type} ${(e.target as Element)?.className ?? ''}`),
                    true
                );
            const w = window as unknown as { log: string[]; restarts: number };
            w.log = log;
            w.restarts = 0;
            const card = document.querySelector('.exp-card')!;
            const count = card.querySelector('.exp-count')!;
            let seen = count.textContent;
            new MutationObserver((records) => {
                const turned = count.textContent !== seen;
                seen = count.textContent;
                if (!turned && records.some((r) => /\bplaying\b/.test(r.oldValue ?? ''))) w.restarts++;
            }).observe(card, { attributeFilter: ['class'], attributeOldValue: true });
        });
        // The pointer crosses the numbers part (index, arrows, section text)
        await page.locator('.numbers-sub').hover();
        await page.locator('.numbers-index button').nth(2).hover();
        await page.locator('.numbers-nav button').first().hover();
        await page.mouse.move(2, 2); // one jump: a few steps in between could cross the chart or the story, which does pause it
        await page.evaluate(() => window.dispatchEvent(new Event('blur')));
        await page.evaluate(() => window.dispatchEvent(new Event('focus')));
        const { log, restarts } = await page.evaluate(() => {
            const w = window as unknown as { log: string[]; restarts: number };
            return { log: w.log, restarts: w.restarts };
        });
        expect(restarts, `the timer did not restart: ${log.join(' | ')}`).toBe(0);
    });

    test('the timers pause only on the chart plot, the range buttons and the panel, not on the rest of the block', async ({
        page,
        isMobile
    }) => {
        test.skip(isMobile, 'needs a mouse');
        await page.setViewportSize({ width: 1280, height: 2400 });
        await page.goto('/');
        await expect(page.locator('.work')).toHaveAttribute('data-view', 'map'); // the layout above has settled
        // The chart, the story and the deck all fit on screen from here. The hovers are forced: waiting for the chart
        // to be "stable" made Playwright scroll the story out of view
        const chart = page.locator('.path-chart');
        await chart.evaluate((el) => scrollTo(0, el.getBoundingClientRect().top + scrollY - 120)); // clear of the sticky nav
        // A forced hover aims where the target is when it starts: let the chart finish sliding in (its reveal) first,
        // or the pointer can land beside a range button that is still moving, and the story plays on
        await expect(chart).toHaveClass(/\bin\b/);
        await chart.evaluate((el) => Promise.allSettled(el.getAnimations().map((a) => a.finished)).then(() => {}));
        await page.mouse.move(2, 2);
        const story = page.locator('.exp-card');
        await expect(story).toHaveClass(/playing/);
        await page.locator('.path-symbol').hover({ force: true }); // the ticker above the plot
        await expect(story).toHaveClass(/playing/);
        await page.locator('.path-svg .hit').hover({ position: { x: 300, y: 150 }, force: true });
        await expect(story).not.toHaveClass(/playing/);
        await page.locator('.path-range button').first().hover({ force: true });
        await expect(story).not.toHaveClass(/playing/);
        await page.locator('.numbers-sub').hover({ force: true }); // the line of text above the deck
        await expect(story).toHaveClass(/playing/);
        const deck = page.locator('.numbers');
        await expect(deck).toHaveClass(/playing/);
        await page.locator('.numbers-index button').nth(2).hover({ force: true });
        await expect(deck).not.toHaveClass(/playing/);
        await page.locator('.numbers-sub').hover({ force: true });
        await expect(deck).toHaveClass(/playing/);
    });

    test('clicking index entries keeps the deck paused while the pointer stays, and it resumes once it leaves', async ({
        page,
        isMobile
    }) => {
        test.skip(isMobile, 'needs a mouse');
        await page.setViewportSize({ width: 1280, height: 2400 });
        await page.goto('/');
        await page.locator('#numbers').scrollIntoViewIfNeeded();
        const deck = page.locator('.numbers');
        const entries = page.locator('.numbers-index button');
        await entries.nth(2).click();
        await expect(entries.nth(2)).toHaveAttribute('aria-current', 'true'); // the timer starts here, or never
        await expect(deck).not.toHaveClass(/playing/);
        await entries.nth(4).click();
        await expect(entries.nth(4)).toHaveAttribute('aria-current', 'true');
        await expect(deck).not.toHaveClass(/playing/);
        await page.locator('.numbers-sub').hover();
        await expect(deck).toHaveClass(/playing/);
    });
});
