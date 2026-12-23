import type { Page } from '@playwright/test';
import { test, expect } from './fixtures';
import { MAP_MAX } from '../src/components/NeuralMap/graph';
import { PROJECTS } from '../src/data/projects';
import { firstSentence } from '../src/core/text';
import { en } from '../src/i18n/en';

/** `text` as a regular expression that matches it literally. */
const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

type Rgba = readonly [number, number, number, number];

/** `top` laid over `under` with `alpha`. */
const over = (top: Rgba, under: Rgba, alpha: number): Rgba => [
    top[0] * alpha + under[0] * (1 - alpha),
    top[1] * alpha + under[1] * (1 - alpha),
    top[2] * alpha + under[2] * (1 - alpha),
    1
];

/** WCAG relative luminance of an sRGB colour (channels 0..255). */
const luminance = (c: Rgba) =>
    [0.2126, 0.7152, 0.0722].reduce((sum, k, i) => {
        const v = c[i]! / 255;
        return sum + k * (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    }, 0);

/**
 * The lowest contrast of the map's text against what lies behind it (the page, a card's glass), each colour faded by
 * the opacity of the element and its ancestors: cards (other than the open one), "Now" and the layers' labels.
 */
async function lowestTextContrast(page: Page): Promise<number> {
    const { bg, texts } = await page.evaluate(() => {
        const g = new OffscreenCanvas(1, 1).getContext('2d', { willReadFrequently: true })!;
        // Any CSS colour (color-mix, oklab...) as sRGB bytes and an alpha
        const rgba = (css: string) => {
            g.clearRect(0, 0, 1, 1);
            g.fillStyle = css;
            g.fillRect(0, 0, 1, 1);
            const [r = 0, gr = 0, b = 0, a = 0] = g.getImageData(0, 0, 1, 1).data;
            return [r, gr, b, a / 255] as const;
        };
        const found = document.querySelectorAll<HTMLElement | SVGElement>(
            '.nm-card:not(.open) .nm-txt > *, .nm-now :is(.nm-now-eyebrow, strong, .nm-now-focus, .mono), .nm-layer-label'
        );
        return {
            bg: rgba(getComputedStyle(document.documentElement).getPropertyValue('--bg')),
            texts: [...found].map((el) => {
                const card = el.closest('.nm-card');
                const style = getComputedStyle(el);
                // Opacity multiplies down the tree: the text's own, and its card's (the glass behind it)
                let opacity = 1,
                    glassOpacity = 1;
                for (let a: Element | null = el; a; a = a.parentElement) opacity *= Number(getComputedStyle(a).opacity);
                for (let a = card; a; a = a.parentElement) glassOpacity *= Number(getComputedStyle(a).opacity);
                return {
                    ink: rgba(el instanceof SVGElement ? style.fill : style.color),
                    opacity,
                    glass: card ? rgba(getComputedStyle(card).backgroundColor) : null,
                    glassOpacity
                };
            })
        };
    });
    return Math.min(
        ...texts.map(({ ink, opacity, glass, glassOpacity }) => {
            const behind = glass ? over(glass, bg, glass[3] * glassOpacity) : bg;
            const [a, b] = [luminance(over(ink, behind, ink[3] * opacity)), luminance(behind)];
            return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
        })
    );
}

/** The map has finished drawing itself in. */
const mapDrawn = (page: Page) => expect(page.locator('.nm.booted:not(.booting)')).toHaveCount(1, { timeout: 10_000 });

/**
 * Scroll toward the map a little every frame, then back and forth on it, until it boots (600 frames at most): its
 * frames are held all along. Moving on past it would lose a slow machine, where the first drawing (which the boot waits
 * for) can end once the map is gone off the top. Returns how many cards and neurons of the booted map have no place.
 */
async function scrollOntoMap(page: Page): Promise<number> {
    return page.evaluate(async () => {
        const host = document.querySelector('.map-host')!;
        for (let i = 0; i < 600 && !document.querySelector('.nm.booted'); i++) {
            const top = host.getBoundingClientRect().top;
            scrollBy(0, top > 10 ? Math.min(60, top) : i % 2 ? 4 : -4);
            await new Promise(requestAnimationFrame);
        }
        return [
            ...document.querySelectorAll<HTMLElement>('.nm.booted .nm-card'),
            ...document.querySelectorAll<SVGElement>('.nm.booted .nm-neuron')
        ].filter((el) => !el.style.translate && !el.getAttribute('cx')).length;
    });
}

// What Chromium did on a slow machine: the map's observer stayed silent as the map came into view, so its cards
// stayed hidden on screen. Here it never calls back at all: the map must find out by itself
const silenceMapObserver = (page: Page) =>
    page.addInitScript(() => {
        const Native = IntersectionObserver;
        const silenced = { maps: 0 };
        Object.assign(window, { silenced });
        class Silent extends Native {
            constructor(fire: IntersectionObserverCallback, options?: IntersectionObserverInit) {
                const map = Array.isArray(options?.threshold) && options.threshold.includes(0.35);
                if (map) silenced.maps++;
                super(map ? () => {} : fire, options);
            }
        }
        Object.assign(window, { IntersectionObserver: Silent });
    });
const silenced = (page: Page) =>
    page.evaluate(() => (window as unknown as { silenced: { maps: number } }).silenced.maps);

test.describe('project map', () => {
    test.beforeEach(({ isMobile }) => test.skip(isMobile, 'phones get the list'));

    test('a domain chip filters the map, and the same chip clears it', async ({ page }) => {
        // The first click scrolls the map into view: smooth, it would still be moving under the second click
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await page.goto('/');
        await page.locator('#work').scrollIntoViewIfNeeded();
        await expect(page.locator('.nm.booted')).toHaveCount(1);
        const label = await page.locator('#ask-label').textContent();
        await expect(page.locator('.query')).toHaveAccessibleName(label!); // the label went with its group
        // The switch's label is hidden, so a screen reader reading the page never meets it alone; it still names it
        await expect(page.locator('.work-view')).toHaveAccessibleName(en.home.work.viewLabel);
        const chip = page.locator('.query button').first();
        const domain = await chip.getAttribute('data-domain');
        await chip.click();
        await expect(chip).toHaveAttribute('aria-pressed', 'true');
        await expect(page.locator('.nm')).toHaveClass(/filtered/);
        const dimmed = page.locator('.nm-card.dim');
        expect(await dimmed.count()).toBeGreaterThan(0);
        await expect(page.locator(`.nm-card.dim[data-domain="${domain}"]`)).toHaveCount(0);
        await chip.click();
        await expect(chip).toHaveAttribute('aria-pressed', 'false');
        await expect(page.locator('.nm-card.dim')).toHaveCount(0);
    });

    test('a card the pointer only grazed does not stay frozen', async ({ page }) => {
        await page.goto('/');
        await page.locator('#work').scrollIntoViewIfNeeded();
        await mapDrawn(page);
        // Graze card A and move on to card B inside the hover-intent delay
        await page.evaluate(() => {
            const cards = document.querySelectorAll('.nm-card');
            const a = cards[0]!,
                b = cards[1]!; // the map is drawn: it has its cards
            const mouse = { pointerType: 'mouse' };
            a.dispatchEvent(new PointerEvent('pointerenter', mouse));
            a.dispatchEvent(new PointerEvent('pointerleave', mouse));
            b.dispatchEvent(new PointerEvent('pointerenter', mouse));
        });
        const where = () => page.evaluate(() => (document.querySelector('.nm-card') as HTMLElement).style.translate);
        const before = await where();
        await expect.poll(where, { timeout: 4000 }).not.toBe(before); // it keeps drifting with the others
    });

    test('leaving an open card straight onto a neighbour keeps every link of the neighbour lit', async ({ page }) => {
        await page.goto('/');
        await page.locator('#work').scrollIntoViewIfNeeded();
        await mapDrawn(page);
        const lit = await page.evaluate(async () => {
            const mouse = { pointerType: 'mouse' };
            const map = document.querySelector('.nm')!;
            const state = () => ({
                hot: map.querySelectorAll('.nm-syn.hot').length,
                near: map.querySelectorAll('.nm-card.near').length
            });
            const hover = async (card: Element) => {
                card.dispatchEvent(new PointerEvent('pointerenter', mouse));
                while (!card.classList.contains('open')) await new Promise(requestAnimationFrame);
            };
            const leave = async (card: Element) => {
                card.dispatchEvent(new PointerEvent('pointerleave', mouse));
                while (card.classList.contains('open')) await new Promise(requestAnimationFrame);
            };
            const a = map.querySelector('.nm-card')!;
            await hover(a);
            const b = map.querySelector('.nm-card.near')!; // a neighbour of A
            await leave(a);
            await hover(b);
            const alone = state(); // B opened on its own
            await leave(b);
            await hover(a);
            // The open card covers its neighbour: the pointer leaves A and lands on B at once
            a.dispatchEvent(new PointerEvent('pointerleave', mouse));
            b.dispatchEvent(new PointerEvent('pointerenter', mouse));
            while (!b.classList.contains('open')) await new Promise(requestAnimationFrame);
            await new Promise((resolve) => setTimeout(resolve, 300)); // past A's own close
            return { alone, after: state() };
        });
        expect(lit.alone.hot).toBeGreaterThan(0);
        expect(lit.after).toEqual(lit.alone);
    });

    test('resizing while a card is open leaves no stuck badge or open card', async ({ page }) => {
        await page.goto('/');
        await page.locator('#work').scrollIntoViewIfNeeded();
        await mapDrawn(page);
        await page.evaluate(() => {
            const card = document.querySelector('.nm-card')!;
            card.dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse' }));
        });
        await expect(page.locator('.nm-card.near[data-score]').first()).toBeAttached();
        await expect(page.locator('.nm-card.open')).toHaveCount(1);
        await page.setViewportSize({ width: 1290, height: 800 });
        await expect(page.locator('.nm-card[data-score]')).toHaveCount(0); // the redraw forgets every state
        await expect(page.locator('.nm-card.open')).toHaveCount(0);
    });

    test('resizing with the cursor near the cards keeps the map moving', async ({ page }) => {
        await page.setViewportSize({ width: 1440, height: 1000 });
        await page.goto('/');
        await page.locator('#work').scrollIntoViewIfNeeded();
        await mapDrawn(page);
        await page.evaluate(() => document.querySelector('.nm')!.scrollIntoView({ block: 'center' }));
        // Empty space close to a card: the cursor draws attention lines without opening anything
        const spot = await page.evaluate(() => {
            const map = document.querySelector('.nm')!.getBoundingClientRect();
            const cards = [...document.querySelectorAll('.nm-card')].map((c) => c.getBoundingClientRect());
            for (let y = map.top + 40; y < Math.min(map.bottom, innerHeight) - 40; y += 20)
                for (let x = map.left + 40; x < map.right - 40; x += 20) {
                    const under = document.elementFromPoint(x, y);
                    const near = cards.some((c) => Math.hypot(c.x + c.width / 2 - x, c.y + c.height / 2 - y) < 200);
                    if (near && under?.closest('.nm') && !under.closest('.nm-card, .nm-now')) return { x, y };
                }
            return null;
        });
        await page.mouse.move(spot!.x, spot!.y);
        await page.mouse.move(spot!.x + 2, spot!.y + 2);
        await expect
            .poll(() =>
                page
                    .locator('.nm-attn-line')
                    .evaluateAll((l) => l.some((e) => Number((e as SVGElement).style.opacity) > 0))
            )
            .toBe(true);
        await page.setViewportSize({ width: 1300, height: 1000 });
        const where = () =>
            page
                .locator('.nm-card')
                .first()
                .evaluate((el) => el.style.translate);
        await page.waitForTimeout(400); // past the redraw's debounce: the frame loop must survive it
        const before = await where();
        await expect.poll(where, { timeout: 4000 }).not.toBe(before);
    });

    for (const theme of ['midnight', 'daylight'])
        test(`${theme}: cards stepping back keep their text readable (WCAG AA, 4.5:1)`, async ({ page }) => {
            await page.addInitScript((t) => localStorage.setItem('theme', t), theme);
            await page.emulateMedia({ reducedMotion: 'reduce' });
            await page.goto('/');
            await page.locator('#work').scrollIntoViewIfNeeded();
            await expect(page.locator('.nm.booted')).toHaveCount(1);
            // A card in focus: the others and "Now" step back
            await page.locator('.nm-card').first().focus();
            await expect(page.locator('.nm')).toHaveClass(/focus/);
            await expect.poll(() => lowestTextContrast(page)).toBeGreaterThanOrEqual(4.5);
            await page.locator('.nm-card').first().blur();
            // A domain asked for: the other projects dim
            await page.locator('.query button').first().click();
            await expect(page.locator('.nm-card.dim').first()).toBeAttached();
            await expect.poll(() => lowestTextContrast(page)).toBeGreaterThanOrEqual(4.5);
        });

    test('the map holds still while the page scrolls, and moves on once it stops', async ({ page }) => {
        await page.goto('/');
        await page.locator('#work').scrollIntoViewIfNeeded();
        await mapDrawn(page);
        await page.evaluate(() => document.querySelector('.nm')!.scrollIntoView({ block: 'center' }));
        const where = () =>
            page
                .locator('.nm-card')
                .first()
                .evaluate((el) => el.style.translate);
        // A pixel up or down every 25 ms for a second: the drifting cards must not move meanwhile
        const places = await page.evaluate(async () => {
            const card = document.querySelector<HTMLElement>('.nm-card')!;
            const seen = new Set<string>();
            for (let i = 0; i < 40; i++) {
                scrollBy(0, i % 2 ? 1 : -1);
                await new Promise((done) => setTimeout(done, 25));
                if (i >= 3) seen.add(card.style.translate); // from the third step: the scroll has started by then
            }
            return seen.size;
        });
        expect(places).toBe(1);
        const still = await where();
        await expect.poll(where, { timeout: 4000 }).not.toBe(still);
    });

    test('the map is prepared in idle time before it is in view, over several frames', async ({ page }) => {
        // The frame count when the board lands, and when the drawing is done (its hidden neurons are in)
        await page.addInitScript(() => {
            const marks: { frames: number; board?: number; drawn?: number } = { frames: 0 };
            Object.assign(window, { marks });
            const tick = () => {
                marks.frames++;
                requestAnimationFrame(tick);
            };
            requestAnimationFrame(tick);
            new MutationObserver(() => {
                marks.board ??= document.querySelector('.map-host .nm') ? marks.frames : undefined;
                marks.drawn ??= document.querySelector('.map-host .nm-neuron') ? marks.frames : undefined;
            }).observe(document, { childList: true, subtree: true });
        });
        await page.goto('/'); // and no scrolling
        const marks = () =>
            page.evaluate(() => (window as unknown as { marks: { board?: number; drawn?: number } }).marks);
        await expect.poll(async () => (await marks()).drawn, { timeout: 10_000 }).toBeDefined();
        const { board, drawn } = await marks();
        expect(drawn! - board!).toBeGreaterThanOrEqual(2); // no single task drew it all
        expect(await page.evaluate(() => scrollY)).toBe(0);
        await expect(page.locator('.nm.booted')).toHaveCount(0); // it boots in once it is in view
    });

    test('the map boots in with everything in place while the page is still scrolling', async ({ page }) => {
        await page.goto('/');
        expect(await scrollOntoMap(page)).toBe(0);
        await expect(page.locator('.nm.booted')).toHaveCount(1);
    });

    test('the map boots with a silent observer, drawn before it comes into view', async ({ page }) => {
        await silenceMapObserver(page);
        await page.goto('/');
        // The first drawing is done before the map comes near (it starts in idle time)
        await expect(page.locator('.nm .nm-neuron').first()).toBeAttached({ timeout: 10_000 });
        await page.waitForTimeout(500);
        expect(await scrollOntoMap(page)).toBe(0);
        await expect(page.locator('.nm.booted')).toHaveCount(1);
        expect(await silenced(page)).toBe(1);
    });

    test('the map boots with a silent observer, in view before it is drawn', async ({ page }) => {
        await silenceMapObserver(page);
        await page.goto('/');
        await page.evaluate(() => document.querySelector('.map-host')!.scrollIntoView({ block: 'center' }));
        await expect(page.locator('.nm.booted')).toHaveCount(1, { timeout: 10_000 }); // no scroll after the drawing
        expect(await silenced(page)).toBe(1);
    });

    test('a short window still draws the map', async ({ page }) => {
        await page.setViewportSize({ width: 1280, height: 240 });
        await page.goto('/');
        await page.locator('.map-host').scrollIntoViewIfNeeded();
        await page.evaluate(() => document.querySelector('.map-host')!.scrollIntoView({ block: 'center' }));
        await expect(page.locator('.nm.booted')).toHaveCount(1);
    });

    test('the map fits in the window under the nav, as tall as the room kept for it', async ({ page }) => {
        for (const [width, height] of [
            [1024, 768],
            [1280, 800],
            [1440, 900]
        ] as const) {
            await page.setViewportSize({ width, height });
            await page.goto('/');
            const kept = await page.locator('.map-host').evaluate((el) => el.getBoundingClientRect().height);
            await page.locator('#work').scrollIntoViewIfNeeded();
            await expect(page.locator('.nm.booted')).toHaveCount(1);
            const { map, room } = await page.evaluate(() => ({
                map: document.querySelector('.nm')!.getBoundingClientRect().height,
                room: innerHeight - document.querySelector('#nav')!.getBoundingClientRect().height
            }));
            expect(map, `${width}x${height}`).toBeLessThanOrEqual(room);
            expect(map, `${width}x${height}: nothing jumps when the map is drawn`).toBe(kept);
        }
    });

    test('a mouse click on a closed card follows the link at once', async ({ page }) => {
        await page.goto('/');
        await page.locator('#work').scrollIntoViewIfNeeded();
        await mapDrawn(page);
        const card = page.locator('.nm-card').first();
        const href = await card.getAttribute('href');
        const box = (await card.boundingBox())!;
        await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2); // sooner than the hover could unfold it
        await expect(page).toHaveURL((url) => url.href.endsWith(href!));
    });

    test('the page stays where it is when the pointer reaches a card', async ({ page }) => {
        await page.goto('/');
        await page.locator('#work').scrollIntoViewIfNeeded();
        await mapDrawn(page);
        const before = await page.evaluate(() => scrollY);
        const box = (await page.locator('.nm-card').first().boundingBox())!;
        await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
        await expect(page.locator('.nm-card.open')).toHaveCount(1); // unfolded: the hover has laid the map out again
        expect(await page.evaluate(() => scrollY)).toBe(before);
    });

    test('an open card always fits inside the map', async ({ page }) => {
        await page.emulateMedia({ reducedMotion: 'reduce' }); // a card opens at once, with no unfolding to wait for
        for (const [width, height] of [
            [1024, 768],
            [1440, 900],
            [1920, 1080]
        ] as const) {
            await page.setViewportSize({ width, height });
            await page.goto('/');
            await page.locator('#work').scrollIntoViewIfNeeded();
            await expect(page.locator('.nm.booted')).toHaveCount(1);
            // Keyboard focus opens a card at once (no hover intent to wait for), blur closes it
            const spilled = await page.evaluate(() => {
                const map = document.querySelector('.nm')!.getBoundingClientRect();
                const out: string[] = [];
                for (const card of document.querySelectorAll<HTMLElement>('.nm-card')) {
                    card.focus({ preventScroll: true });
                    const r = card.getBoundingClientRect();
                    if (!card.classList.contains('open')) out.push(`${card.dataset.id}: did not open`);
                    else if (r.top < map.top || r.bottom > map.bottom || r.left < map.left || r.right > map.right)
                        out.push(
                            `${card.dataset.id}: ${Math.round(r.top - map.top)} to ${Math.round(r.bottom - map.top)}`
                        );
                    card.blur();
                }
                return out;
            });
            expect(spilled, `${width}x${height}, map ${height - 52}px tall at most`).toEqual([]);
        }
    });

    test('a card opened under a cursor that does not move stays open, on laptop windows', async ({ page }) => {
        test.slow(); // a second of rest on each card across the middle, at two sizes
        for (const [width, height] of [
            [1024, 768],
            [1280, 800]
        ] as const) {
            await page.setViewportSize({ width, height });
            await page.goto('/');
            await scrollOntoMap(page);
            await mapDrawn(page);
            await page.evaluate(() => document.querySelector('.nm')!.scrollIntoView({ block: 'center' }));
            // The cards across the middle: no way to unfold fits whole there, so the open card slides back inside the
            // map, and for a moment leaves the cursor that opened it
            const middle = await page.evaluate(() => {
                const map = document.querySelector('.nm')!.getBoundingClientRect();
                return [...document.querySelectorAll<HTMLElement>('.nm-card')].flatMap((card) => {
                    const r = card.getBoundingClientRect();
                    const at = (r.top + r.height / 2 - map.top) / map.height;
                    return at > 0.35 && at < 0.65 ? [card.dataset.id!] : [];
                });
            });
            expect(middle.length, `${width}x${height}`).toBeGreaterThan(0);
            for (const id of middle) {
                await page.mouse.move(2, 2);
                await expect(page.locator('.nm-card.open')).toHaveCount(0);
                // The card closed last folds back over its neighbours for a moment, and the cards drift: aim at this
                // card's centre once nothing else covers it there
                const target = page.locator(`.nm-card[data-id="${id}"]`);
                const spot = () =>
                    target.evaluate((el) => {
                        const r = el.getBoundingClientRect();
                        const x = r.left + r.width / 2,
                            y = r.top + r.height / 2;
                        return document.elementFromPoint(x, y)?.closest('.nm-card') === el ? { x, y } : null;
                    });
                await expect.poll(spot, `${id} uncovered`).not.toBeNull();
                const { x, y } = (await spot())!;
                // Every time the card opens, counted frame by frame (the sizing pass that measures it is not one)
                await page.evaluate((cardId) => {
                    const card = document.querySelector<HTMLElement>(`.nm-card[data-id="${cardId}"]`)!;
                    const w = window as unknown as { opens: number };
                    w.opens = 0;
                    let was = false;
                    const watch = () => {
                        const open = card.classList.contains('open') && !card.classList.contains('nm-sizing');
                        if (open && !was) w.opens++;
                        was = open;
                        if (card.isConnected) requestAnimationFrame(watch);
                    };
                    watch();
                }, id);
                // One jump: steps in between can cross another card, which opens over this one when a step is slow
                await page.mouse.move(x, y);
                await page.waitForTimeout(1000); // opening (120 ms) and unfolding (340 ms), then the rest of a loop
                const opens = await page.evaluate(() => (window as unknown as { opens: number }).opens);
                expect(opens, `${id} at ${width}x${height}`).toBe(1);
                await expect(target).toHaveClass(/\bopen\b/);
            }
        }
    });

    test('a card that slid from under a still cursor stays open until the cursor moves off its place', async ({
        page
    }) => {
        await page.goto('/');
        await scrollOntoMap(page);
        await mapDrawn(page);
        // What Safari does: the card slides away, the cursor leaves it without moving, and nothing says when the card
        // has unfolded over it again
        const states = await page.evaluate(async () => {
            const card = document.querySelector<HTMLElement>('.nm-card')!;
            const map = document.querySelector<HTMLElement>('.nm')!;
            const closed = card.getBoundingClientRect();
            const at = { clientX: closed.left + closed.width / 2, clientY: closed.top + closed.height / 2 };
            const mouse = { pointerType: 'mouse', ...at };
            card.dispatchEvent(new PointerEvent('pointerenter', mouse));
            await new Promise((done) => setTimeout(done, 200));
            const opened = card.classList.contains('open');
            card.dispatchEvent(new PointerEvent('pointerleave', mouse)); // still over the closed card's place
            await new Promise((done) => setTimeout(done, 400));
            const lingered = card.classList.contains('open');
            const far = {
                pointerType: 'mouse',
                bubbles: true,
                clientX: 2,
                clientY: map.getBoundingClientRect().top + 2
            };
            map.dispatchEvent(new PointerEvent('pointermove', far));
            await new Promise((done) => setTimeout(done, 400));
            return { opened, lingered, closed: !card.classList.contains('open') };
        });
        expect(states).toEqual({ opened: true, lingered: true, closed: true });
    });

    test('a card unfolding upward still covers the whole closed card', async ({ page }) => {
        await page.emulateMedia({ reducedMotion: 'reduce' }); // each card opens at once, with no unfolding to wait for
        await page.goto('/');
        await page.locator('#work').scrollIntoViewIfNeeded();
        await mapDrawn(page);
        // A pointer resting on a strip the open card leaves uncovered would close it, land on it again and loop
        const gaps = await page.evaluate(async () => {
            const mouse = { pointerType: 'mouse' };
            const box = document.querySelector('.nm')!.getBoundingClientRect();
            const low = [...document.querySelectorAll<HTMLElement>('.nm-card')].filter((card) => {
                const { top, height } = card.getBoundingClientRect();
                return top + height / 2 > box.top + box.height / 2; // only cards low on the map unfold upward
            });
            const found: string[] = [];
            let up = 0;
            for (const card of low) {
                const closed = card.getBoundingClientRect();
                card.dispatchEvent(new PointerEvent('pointerenter', mouse));
                while (!card.classList.contains('open')) await new Promise(requestAnimationFrame);
                await Promise.allSettled(card.getAnimations().map((a) => a.finished));
                const open = card.getBoundingClientRect();
                if (card.dataset.dir === 'up') {
                    up++;
                    if (open.bottom < closed.bottom - 3) found.push(card.dataset.id!);
                }
                card.dispatchEvent(new PointerEvent('pointerleave', mouse));
                while (card.classList.contains('open')) await new Promise(requestAnimationFrame);
            }
            return { found, up };
        });
        expect(gaps.up).toBeGreaterThan(0);
        expect(gaps.found).toEqual([]);
    });

    for (const [width, height] of [
        [1280, 800],
        [1366, 768],
        [1920, 1080]
    ] as const)
        test(`no card comes near a layer's label in a ${width}x${height} window`, async ({ page }) => {
            await page.emulateMedia({ reducedMotion: 'reduce' }); // the cards stay where the layout puts them
            await page.setViewportSize({ width, height });
            for (const path of ['/', '/fr/']) {
                await page.goto(path);
                await page.locator('#work').scrollIntoViewIfNeeded();
                await mapDrawn(page);
                const near = await page.locator('.nm-layer-label').evaluateAll((labels) => {
                    const cards = [...document.querySelectorAll('.nm-card, .nm-now')].map((c) =>
                        c.getBoundingClientRect()
                    );
                    return labels
                        .filter((label) => {
                            const l = label.getBoundingClientRect();
                            // 4px clear beside, above or below: a drifting card moves by a few more
                            return cards.some(
                                (c) =>
                                    Math.max(l.left - c.right, c.left - l.right, l.top - c.bottom, c.top - l.bottom) < 4
                            );
                        })
                        .map((l) => l.textContent);
                });
                expect(near, path).toEqual([]);
            }
        });

    test('a redraw while a card is open puts the labels where a first drawing does', async ({ page }) => {
        const places = () =>
            page
                .locator('.nm-layer-label')
                .evaluateAll((labels) => labels.map((l) => `${l.getAttribute('x')},${l.getAttribute('y')}`));
        await page.setViewportSize({ width: 1280, height: 800 });
        await page.goto('/');
        await page.locator('#work').scrollIntoViewIfNeeded();
        await mapDrawn(page);
        const first = await places();
        await page.setViewportSize({ width: 1440, height: 900 });
        await expect.poll(places).not.toEqual(first);
        const card = page.locator('.nm-card').first();
        await card.focus();
        await expect(card).toHaveClass(/open/);
        await page.waitForTimeout(500); // unfolded: it takes 340ms
        await page.setViewportSize({ width: 1280, height: 800 });
        await expect.poll(places).toEqual(first);
    });

    test('draws every project and unfolds one on hover, with its similar projects', async ({ page }) => {
        await page.goto('/');
        await page.locator('#work').scrollIntoViewIfNeeded();
        const cards = page.locator('.nm-card');
        await expect(cards).toHaveCount(Math.min(PROJECTS.length, MAP_MAX));
        await expect(page.locator('.project-list')).toBeHidden(); // the list is the other view

        await expect(page.locator('.nm.booted')).toHaveCount(1); // the map has drawn itself in
        const first = cards.first();
        // Cards float, so they are never 'stable', and one can drift from under the pointer during the hover-intent
        // delay: hover again until it opens, as a person would
        await expect(async () => {
            await first.hover({ force: true });
            await expect(first).toHaveClass(/open/, { timeout: 1000 });
        }).toPass({ timeout: 10_000 });
        await expect(page.locator('.nm-card.near').first()).toHaveAttribute('data-score', /\d/);
        // The score badge is the card's ::after: it must stay a small pill, not inherit the active-card glow ring
        const badge = await page
            .locator('.nm-card.near')
            .first()
            .evaluate((el) => {
                const style = getComputedStyle(el, '::after');
                return { shadow: style.boxShadow, border: style.borderTopWidth, content: style.content };
            });
        expect(badge.shadow).toBe('none');
        expect(badge.border).toBe('0px');
        expect(badge.content).toMatch(/\d/);
    });

    test('a card link is named by its project title alone; its sentence and skills describe it', async ({ page }) => {
        await page.goto('/');
        await page.locator('#work').scrollIntoViewIfNeeded();
        await expect(page.locator('.nm.booted')).toHaveCount(1);
        const cards = page.locator('.nm-card');
        const ids = await cards.evaluateAll((all) => all.map((c) => (c as HTMLElement).dataset.id));
        for (const [i, id] of ids.entries()) {
            const p = PROJECTS.find((q) => q.id === id)!;
            const skills = p.tags.slice(0, 4).join(' · ');
            await expect(cards.nth(i)).toHaveAccessibleName(p.title);
            // The dots sit after a no-break space (typeset)
            const pattern = `^${escaped(firstSentence(p.description.en))} .+ · ${escaped(skills)}$`;
            await expect(cards.nth(i)).toHaveAccessibleDescription(new RegExp(pattern.replaceAll(' · ', '\\s· ')));
        }
    });

    test('a closed card shows its skill tags whole, never cut mid-word', async ({ page }) => {
        await page.goto('/');
        await page.locator('#work').scrollIntoViewIfNeeded();
        await expect(page.locator('.nm.booted')).toHaveCount(1);
        const lines = await page.locator('.nm-card .nm-txt .mono').evaluateAll((all) =>
            all.map((line) => {
                const box = line.getBoundingClientRect();
                // The pieces of text on the visible line (the line itself when it holds plain text)
                const parts = (line.children.length ? [...line.children] : [line]).filter(
                    (part) => part.getBoundingClientRect().top < box.bottom - 1
                );
                const cut = parts.filter(
                    (part) =>
                        part.scrollWidth > part.clientWidth + 1 || part.getBoundingClientRect().right > box.right + 1
                );
                return { shown: parts.length, cut: cut.map((part) => part.textContent) };
            })
        );
        expect(lines.flatMap((l) => l.cut)).toEqual([]);
        expect(lines.every((l) => l.shown > 0)).toBe(true);
    });

    test('after a resize in the list view, the map is laid out again for its new width', async ({ page }) => {
        await page.setViewportSize({ width: 1440, height: 900 });
        await page.goto('/');
        await page.locator('#work').scrollIntoViewIfNeeded();
        await expect(page.locator('.nm.booted')).toHaveCount(1);
        await page.locator('.work-view button[data-view="list"]').click();
        await page.setViewportSize({ width: 1000, height: 900 });
        await page.locator('.work-view button[data-view="map"]').click();
        await page.locator('.nm').scrollIntoViewIfNeeded(); // the cards move only while the map is on screen
        const outside = () =>
            page.evaluate(() => {
                const box = document.querySelector('.nm')!.getBoundingClientRect();
                return [...document.querySelectorAll('.nm-card')].filter((c) => {
                    const r = c.getBoundingClientRect();
                    return r.right > box.right + 8 || r.left < box.left - 8;
                }).length;
            });
        await expect.poll(outside).toBe(0);
    });

    test('a click unfolds, a second click opens the project page', async ({ page }) => {
        await page.goto('/');
        await page.locator('#work').scrollIntoViewIfNeeded(); // the map is drawn as the section comes into view
        const card = page.locator('.nm-card[data-id="starttrek"]');
        await card.focus(); // scrolls it into view (Playwright's own scroll waits for a card that never stops drifting)
        await expect(card).toHaveClass(/open/);
        await card.press('Enter');
        await expect(page).toHaveURL(/\/projects\/starttrek\.html$/);
    });

    test('a domain the map has no card for opens the list', async ({ page }) => {
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await page.goto('/');
        await page.locator('#work').scrollIntoViewIfNeeded();
        await expect(page.locator('.nm.booted')).toHaveCount(1);
        await page.locator('.nm-card[data-domain="devops"]').evaluateAll((cards) => cards.forEach((c) => c.remove()));
        await page.locator('.query button[data-domain="devops"]').click();
        await expect(page.locator('.work')).toHaveAttribute('data-view', 'list');
        await expect(page.locator('.project-list')).toBeVisible();
        await page.locator('.work-view [data-view="map"]').click(); // still nothing to show there
        await expect(page.locator('.work')).toHaveAttribute('data-view', 'list');
    });

    test('asking for a domain lights its projects up', async ({ page }) => {
        await page.goto('/');
        await page.locator('#work').scrollIntoViewIfNeeded();
        await page.locator('.query button[data-domain="ai"]').click();
        const aiCard = page.locator(`.nm-card[data-id="${PROJECTS.find((p) => p.category === 'ai')!.id}"]`);
        await expect
            .poll(async () =>
                Number(await aiCard.evaluate((el) => (el as HTMLElement).style.getPropertyValue('--act')))
            )
            .toBeGreaterThan(0.2);
    });

    test("a card's glow follows its activation, which stays on the card (nothing inside it restyles)", async ({
        page
    }) => {
        await page.emulateMedia({ reducedMotion: 'reduce' }); // the loop writes nothing by itself
        await page.goto('/');
        await page.locator('#work').scrollIntoViewIfNeeded();
        await expect(page.locator('.nm.booted')).toHaveCount(1);
        const seen = await page.evaluate(() => {
            const card = document.querySelector<HTMLElement>('.nm-card')!;
            card.style.setProperty('--act', '0.8');
            return {
                ring: getComputedStyle(card, '::before').opacity,
                inside: getComputedStyle(card.querySelector('.nm-head')!).getPropertyValue('--act').trim()
            };
        });
        expect(seen).toEqual({ ring: '0.8', inside: '0' });
    });

    test('reduced motion turned on mid-thought leaves no signal frozen on a synapse', async ({ page }) => {
        await page.goto('/');
        await page.locator('#work').scrollIntoViewIfNeeded();
        await mapDrawn(page);
        // Opening a card starts a thought from it
        await page.evaluate(() =>
            document
                .querySelector('.nm-card')!
                .dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse' }))
        );
        await expect(page.locator('.nm-syn.live').first()).toBeAttached();
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await expect(page.locator('.nm-sig-head')).toHaveCount(0);
        await expect(page.locator('.nm-syn.live')).toHaveCount(0);
    });
});

const rows = (page: Page) => page.locator('.project-list li:not([hidden])');

test.describe('project list', () => {
    test('shows a few rows, "Show more" adds a page at a time and "Show less" folds back', async ({ page }) => {
        await page.setViewportSize({ width: 800, height: 900 }); // the list view, on every project
        await page.goto('/');
        await page.locator('.project-list').scrollIntoViewIfNeeded();
        await expect(rows(page)).toHaveCount(6);
        const more = page.locator('.more-btn');
        await expect(more).toHaveText(/Show 6 more/);
        for (let shown = 12; shown < PROJECTS.length + 6; shown += 6) {
            await more.click();
            await expect(rows(page)).toHaveCount(Math.min(shown, PROJECTS.length));
        }
        await expect(more).toHaveText('Show less');
        await more.click();
        await expect(rows(page)).toHaveCount(6);
    });

    test('desktop: a switch swaps the map and the list, and remembers the choice', async ({ page, isMobile }) => {
        test.skip(isMobile, 'phones have no map');
        await page.goto('/');
        await page.locator('#work').scrollIntoViewIfNeeded();
        await expect(page.locator('.nm')).toBeVisible();
        await expect(page.locator('.project-list')).toBeHidden();
        await page.locator('.work-view [data-view="list"]').click();
        await expect(page.locator('.nm')).toBeHidden();
        await expect(rows(page)).toHaveCount(6);
        // Linux WebKit can keep moving by 1px after restoring the scroll, which Playwright reads as "not stable"
        await page.evaluate(() => (history.scrollRestoration = 'manual'));
        await page.reload();
        await page.locator('#work').scrollIntoViewIfNeeded();
        await expect(page.locator('.work-view [data-view="list"]')).toHaveAttribute('aria-pressed', 'true');
        await expect(rows(page)).toHaveCount(6);
        await page.locator('.work-view [data-view="map"]').click();
        await expect(page.locator('.nm')).toBeVisible();
        await expect(page.locator('.project-list')).toBeHidden();
    });

    test('a short filtered list has no "Show" button', async ({ page, isMobile }) => {
        test.skip(isMobile, 'the chips are desktop only');
        await page.goto('/');
        await page.locator('#work').scrollIntoViewIfNeeded();
        await page.locator('.work-view [data-view="list"]').click();
        const domain = PROJECTS.find((p) => PROJECTS.filter((q) => q.category === p.category).length <= 6)!.category;
        await page.locator(`.query button[data-domain="${domain}"]`).click();
        await expect(page.locator('.list-more')).toBeHidden();
    });

    test('desktop: a domain chip filters the list, and the page count follows', async ({ page, isMobile }) => {
        test.skip(isMobile, 'the chips are desktop only');
        await page.goto('/');
        await page.locator('#work').scrollIntoViewIfNeeded();
        await page.locator('.work-view [data-view="list"]').click();
        const domain = PROJECTS.find((p) => p.category === 'devops')!.category;
        const expected = PROJECTS.filter((p) => p.category === domain).length;
        await page.locator(`.query button[data-domain="${domain}"]`).click();
        await expect(rows(page)).toHaveCount(Math.min(6, expected));
        for (const li of await rows(page).all()) await expect(li.locator('a')).toHaveAttribute('data-domain', domain);
        await page.locator(`.query button[data-domain="${domain}"]`).click();
        await expect(rows(page)).toHaveCount(6);
    });

    test('a window that is narrow at load shows the list, then draws the map once it is widened', async ({
        page,
        isMobile
    }) => {
        test.skip(isMobile, 'a phone has no map to widen into');
        await page.setViewportSize({ width: 800, height: 900 });
        await page.goto('/');
        await page.locator('.work').scrollIntoViewIfNeeded();
        await expect(page.locator('.project-list')).toBeVisible();
        await expect(page.locator('.nm')).toHaveCount(0);
        await page.setViewportSize({ width: 1280, height: 900 });
        await page.locator('.work').scrollIntoViewIfNeeded();
        await expect(page.locator('.nm')).toBeVisible();
        await expect(page.locator('.project-list')).toBeHidden();
    });
});

test.describe('on phones', () => {
    test.beforeEach(({ isMobile }) => test.skip(!isMobile, 'phones only'));

    test('the list replaces the map and links to every project page', async ({ page }) => {
        await page.goto('/');
        await expect(page.locator('.nm-card')).toHaveCount(0);
        const link = page.locator('.project-list a').first();
        await link.scrollIntoViewIfNeeded();
        await link.click();
        await expect(page).toHaveURL(/\/projects\/.+\.html$/);
    });

    test('the domain chips filter the list; there is no map to switch to', async ({ page }) => {
        await page.goto('/');
        await expect(page.locator('.work-view')).toBeHidden();
        const listed = page.locator('.project-list li:visible a');
        const chip = page.locator('.query button[data-domain="devops"]');
        await chip.scrollIntoViewIfNeeded();
        await chip.click();
        await expect(chip).toHaveAttribute('aria-pressed', 'true');
        const devops = PROJECTS.filter((p) => p.category === 'devops').length;
        await expect(listed).toHaveCount(Math.min(devops, 6));
        for (const domain of await listed.evaluateAll((links) => links.map((a) => (a as HTMLElement).dataset.domain)))
            expect(domain).toBe('devops');
        await chip.click(); // the same chip again: every domain
        await expect(chip).toHaveAttribute('aria-pressed', 'false');
        await expect(listed).toHaveCount(6);
    });
});
