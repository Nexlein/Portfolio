import type { Page } from '@playwright/test';
import { test, expect } from './fixtures';
import { en } from '../src/i18n/en';

/** Counts the animation frames the page asks for, from its first script on. */
async function countFrames(page: Page): Promise<() => Promise<number>> {
    await page.addInitScript(() => {
        const w = window as unknown as { frames: number };
        w.frames = 0;
        const raf = window.requestAnimationFrame.bind(window);
        window.requestAnimationFrame = (cb) => (w.frames++, raf(cb));
    });
    return () => page.evaluate(() => (window as unknown as { frames: number }).frames);
}

/** Waits for a stretch without a new frame (the one queued and the intro counters run out first); returns the count. */
async function untilIdle(page: Page, frames: () => Promise<number>): Promise<number> {
    let idle = 0;
    await expect
        .poll(
            async () => {
                const before = await frames();
                await page.waitForTimeout(600);
                idle = await frames();
                return idle - before;
            },
            { message: 'no frame is requested', timeout: 15_000 }
        )
        .toBe(0);
    return idle;
}

test.describe('hero', () => {
    test('switches to another simulation', async ({ page }) => {
        await page.goto('/');
        const canvas = page.locator('canvas.hero-field');
        const before = await canvas.getAttribute('data-sim');
        await page.locator('.hero-dot[aria-pressed="false"]').first().click();
        await expect(canvas).not.toHaveAttribute('data-sim', before!);
        await expect(canvas).toHaveCount(1);
        await expect(page.locator('.hero-dot')).toHaveCount(4);
        await expect(page.locator('.hero-dot[aria-pressed="true"]')).toHaveCount(1);
    });

    test('stops asking for frames while the tab is hidden, and resumes when it is shown again', async ({ page }) => {
        const frames = await countFrames(page);
        await page.goto('/');
        await showSim(page, 'flocking'); // the stage logic is the same for every simulation: use a light one
        const setHidden = (hidden: boolean) =>
            page.evaluate((h) => {
                Object.defineProperty(document, 'hidden', { configurable: true, get: () => h });
                document.dispatchEvent(new Event('visibilitychange'));
            }, hidden);
        await expect.poll(frames, { timeout: 15000 }).toBeGreaterThan(10); // the hero draws (slowly on a loaded runner)
        await setHidden(true);
        const idle = await untilIdle(page, frames);
        await setHidden(false);
        await expect.poll(frames, { timeout: 15000 }).toBeGreaterThan(idle + 5);
    });

    test('the pause button holds the simulation still, and a second press sets it going again', async ({ page }) => {
        const frames = await countFrames(page);
        await page.goto('/');
        await showSim(page, 'flocking');
        const pause = page.locator('.hero-pause');
        await expect(pause).toHaveAccessibleName(en.home.hero.pause);
        await expect.poll(frames, { timeout: 15000 }).toBeGreaterThan(10);
        await pause.click();
        await expect(pause).toHaveAttribute('aria-pressed', 'true');
        const idle = await untilIdle(page, frames);
        await pause.click();
        await expect(pause).toHaveAttribute('aria-pressed', 'false');
        await expect.poll(frames, { timeout: 15000 }).toBeGreaterThan(idle + 5);
    });

    test('a simulation picked during a pause shows its picture, and keeps it through a resize', async ({
        page,
        isMobile
    }) => {
        test.skip(isMobile, 'a phone keeps its size');
        await page.setViewportSize({ width: 1280, height: 800 });
        await page.goto('/');
        await showSim(page, 'flocking');
        await page.locator('.hero-pause').click();
        await showSim(page, 'descent');
        await expect.poll(() => painted(page)).toBe(true);
        await resized(page);
        await expect.poll(() => painted(page)).toBe(true);
    });

    test('starts moving when reduced motion is turned off, and holds still when it comes back', async ({
        page,
        isMobile
    }) => {
        test.skip(isMobile, 'a phone keeps its size');
        const frames = await countFrames(page);
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await page.setViewportSize({ width: 1280, height: 800 });
        await page.goto('/');
        // The motion switch belongs to the stage, the same for every simulation: test it on a light one. The hero picks
        // one at random, and after Value iteration's ~2,800 arrow strokes a frame, Linux WebKit in CI (no GPU) stalls
        // the page for seconds on the next resize
        await showSim(page, 'flocking');
        await expect.poll(() => painted(page)).toBe(true);
        await expect(page.locator('.hero-pause')).toBeHidden();
        const idle = await untilIdle(page, frames);
        await page.emulateMedia({ reducedMotion: 'no-preference' });
        await expect.poll(frames, { timeout: 15000 }).toBeGreaterThan(idle + 5);
        await expect(page.locator('.hero-pause')).toBeVisible();
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await resized(page);
        await expect.poll(() => painted(page)).toBe(true);
    });

    test('reduced motion turned on during the visit puts the words back and holds them on scroll', async ({ page }) => {
        await page.goto('/');
        await showSim(page, 'flocking');
        const lift = () => page.locator('.hero-copy').evaluate((el) => el.style.transform + el.style.opacity);
        await page.evaluate(() => scrollTo(0, 100));
        await expect.poll(lift).not.toBe('');
        await page.emulateMedia({ reducedMotion: 'reduce' });
        // The hero's scroll handler draws on the next frame: wait for the scroll, then two frames
        await page.evaluate(
            () =>
                new Promise((done) => {
                    addEventListener('scroll', () => requestAnimationFrame(() => requestAnimationFrame(done)), {
                        once: true
                    });
                    scrollTo(0, 250);
                })
        );
        expect(await lift()).toBe(''); // no lift and no fade: the title reads as on load
    });

    test('a resize that changes nothing leaves the canvas alone', async ({ page }) => {
        await page.goto('/');
        await showSim(page, 'flocking');
        await page.locator('.hero-pause').click();
        const marked = () =>
            page.evaluate(() => {
                const canvas = document.querySelector<HTMLCanvasElement>('.hero-field')!;
                return canvas.getContext('2d')!.getImageData(0, 0, 1, 1).data[3] === 255;
            });
        await page.evaluate(() => {
            const ctx = document.querySelector<HTMLCanvasElement>('.hero-field')!.getContext('2d')!;
            ctx.fillStyle = '#f00';
            ctx.fillRect(0, 0, 4, 4);
            window.dispatchEvent(new Event('resize')); // a phone's address bar sliding away
        });
        await page.waitForTimeout(300); // past the resize debounce: the clear this guards against would have happened
        expect(await marked()).toBe(true);
    });

    test('the hint is spoken when the visitor switches simulation, not when the page loads', async ({ page }) => {
        await page.goto('/');
        const hint = page.locator('.hero-hint');
        await expect(hint).not.toBeEmpty();
        await expect(hint).not.toHaveAttribute('aria-live');
        await page.locator('.hero-dot[aria-pressed="false"]').first().click();
        await expect(hint).toHaveAttribute('aria-live', 'polite');
    });

    test('the running dot differs from the others by more than colour, in forced colours too', async ({ page }) => {
        await page.goto('/');
        const look = (pressed: boolean) =>
            page
                .locator(`.hero-dot[aria-pressed="${pressed}"]`)
                .first()
                .evaluate((dot) => {
                    const mark = getComputedStyle(dot, '::before');
                    return {
                        fill: mark.backgroundColor,
                        ring: parseFloat(mark.borderTopWidth),
                        ink: mark.borderTopColor
                    };
                });
        // A ring for the others, a filled (and larger) dot for the running one
        expect((await look(false)).fill).toBe('rgba(0, 0, 0, 0)');
        expect((await look(false)).ring).toBeGreaterThan(0);
        expect((await look(true)).fill).not.toBe('rgba(0, 0, 0, 0)');
        // Forced colours repaint the page in system colours: the dots must not take the page's own
        await page.emulateMedia({ forcedColors: 'active' });
        const ground = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
        const [off, on] = [await look(false), await look(true)];
        expect(off.ring).toBeGreaterThan(0);
        expect(off.ink).not.toBe(ground);
        expect(on.fill).not.toBe(ground);
    });

    for (const theme of ['midnight', 'daylight'])
        test(`every word keeps 4.5:1 over the brightest stroke of any simulation (${theme})`, async ({ page }) => {
            await page.addInitScript((t) => localStorage.setItem('theme', t), theme);
            await page.goto('/');
            const worst = await page.evaluate(() => {
                // The colour behind a word, layer over layer, as the page composites it (sRGB, each at its alpha)
                const probe = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
                const paint = (layers: [string, number][]) => {
                    probe.clearRect(0, 0, 1, 1);
                    for (const [color, alpha] of layers) {
                        probe.globalAlpha = alpha;
                        probe.fillStyle = color;
                        probe.fillRect(0, 0, 1, 1);
                    }
                    return Array.from(probe.getImageData(0, 0, 1, 1).data.slice(0, 3));
                };
                const weights = [0.2126, 0.7152, 0.0722]; // WCAG relative luminance
                const luminance = (rgb: number[]) =>
                    rgb
                        .map((c) => c / 255)
                        .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
                        .reduce((sum, c, k) => sum + c * weights[k]!, 0);
                const ratio = (a: number[], b: number[]) => {
                    const [hi, lo] = [luminance(a), luminance(b)].toSorted((x, y) => y - x);
                    return (hi! + 0.05) / (lo! + 0.05);
                };
                const hero = document.querySelector<HTMLElement>('.hero')!,
                    css = getComputedStyle(hero),
                    bg = css.getPropertyValue('--bg');
                // The field at its brightest: the most opaque simulation, a full stroke in any of its colours
                const canvas = hero.querySelector('canvas')!;
                const opacity = Math.max(
                    ...['valueIteration', 'flocking', 'descent', 'neural'].map((id) => {
                        canvas.dataset.sim = id;
                        canvas.getAnimations().forEach((a) => a.finish());
                        return parseFloat(getComputedStyle(canvas).opacity);
                    })
                );
                const strokes = ['--signal', '--cold', '--line'].map((v) => css.getPropertyValue(v));
                const words: [string, string][] = [
                    ['.hero .eyebrow', '.hero-copy'],
                    ['.hero .display .line:first-child > span', '.hero-copy'],
                    ['.hero .display .recede', '.hero-copy'],
                    ['.hero .lede', '.hero-copy'],
                    ['.hero .actions .link', '.hero-copy'],
                    ['.hero-hint', '.hero-hint']
                ];
                let least = Infinity;
                for (const [word, behind] of words) {
                    const ink = paint([[getComputedStyle(document.querySelector(word)!).color, 1]]),
                        scrim = getComputedStyle(document.querySelector(behind)!, '::before').backgroundColor;
                    for (const stroke of strokes)
                        least = Math.min(
                            least,
                            ratio(
                                ink,
                                paint([
                                    [bg, 1],
                                    [stroke, opacity],
                                    [scrim, 1]
                                ])
                            )
                        );
                }
                return least;
            });
            expect(worst).toBeGreaterThanOrEqual(4.5);
        });

    test('old project links (/?project=id) open the project page', async ({ page }) => {
        await page.goto('/?project=arcade');
        await expect(page).toHaveURL(/\/projects\/arcade\.html$/);
    });
});

test.describe('hero title', () => {
    test('keeps changing while the pointer rests on the text or a button has focus', async ({ page }) => {
        await page.goto('/');
        const line = page.locator('.hero h1 .line').nth(1);
        const first = await line.textContent();
        await page.locator('.hero-copy .link').focus();
        await page.locator('.hero-copy').hover();
        await expect.poll(() => line.textContent(), { timeout: 12_000 }).not.toBe(first);
    });

    test('changes wording without moving the line or the text below, on a narrow phone too', async ({ page }) => {
        // Every wording has its own width, and "Zero-downtime deploys." its own number of lines on a narrow phone
        await page.setViewportSize({ width: 320, height: 568 });
        await page.goto('/');
        // Where the layout puts the line and the lede (transforms, like the intro's slide, left out)
        const boxes = () =>
            page.evaluate(() =>
                ['.hero h1 [data-i18n="home.hero.title2"]', '.hero .lede'].map((selector) => {
                    const el = document.querySelector<HTMLElement>(selector)!;
                    let [x, y] = [0, 0];
                    for (let e: HTMLElement | null = el; e; e = e.offsetParent as HTMLElement | null) {
                        x += e.offsetLeft;
                        y += e.offsetTop;
                    }
                    return [x, y, el.offsetWidth, el.offsetHeight];
                })
            );
        const before = await boxes();
        await expect(page.locator('.hero h1 [data-i18n="home.hero.title2"]')).toHaveText(en.home.hero.title2b, {
            timeout: 12_000
        });
        expect(await boxes()).toEqual(before);
    });

    test('screen readers keep the first wording while the line changes', async ({ page }) => {
        await page.goto('/');
        const shown = page.locator('.hero h1 [data-i18n="home.hero.title2"]');
        await expect(shown).not.toHaveText(en.home.hero.title2, { timeout: 12_000 });
        await expect(page.locator('.hero h1')).toHaveAccessibleName(`${en.home.hero.title1} ${en.home.hero.title2}`);
    });
});

/** Shows simulation `id` (a click on its dot), unless the hero already runs it. */
async function showSim(page: Page, id: keyof typeof en.home.hero.sims): Promise<void> {
    const dot = page.getByRole('button', { name: en.home.hero.sims[id].name, exact: true });
    if ((await dot.getAttribute('aria-pressed')) !== 'true') await dot.click();
    await expect(page.locator('canvas.hero-field')).toHaveAttribute('data-sim', id);
}

/** Resize the window and wait for the canvas to take the new size, which clears it (it happens after a debounce). */
async function resized(page: Page): Promise<void> {
    const width = () => page.locator('canvas.hero-field').evaluate((c: HTMLCanvasElement) => c.width);
    const before = await width();
    await page.setViewportSize({ width: 1100, height: 700 });
    await expect.poll(width).not.toBe(before);
}

const painted = (page: Page) =>
    page.evaluate(() => {
        const canvas = document.querySelector<HTMLCanvasElement>('.hero-field')!;
        const data = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data;
        for (let i = 3; i < data.length; i += 4) if (data[i]! > 0) return true;
        return false;
    });

test.describe('hero with reduced motion', () => {
    test.use({ reducedMotion: 'reduce' });

    test('the still picture is drawn again after a resize and a theme change', async ({ page }) => {
        await page.setViewportSize({ width: 1280, height: 800 });
        await page.goto('/');
        await showSim(page, 'flocking');
        await expect.poll(() => painted(page)).toBe(true);
        await resized(page);
        await expect.poll(() => painted(page)).toBe(true);
        await page.locator('.nav-theme-btn').click();
        await page.locator('[data-theme-id="daylight"]').click();
        await expect.poll(() => painted(page)).toBe(true);
    });
});
