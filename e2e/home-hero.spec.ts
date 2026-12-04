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
        // What happens to the hint, in order: its first text must come before it turns live
        await page.addInitScript(() => {
            const log: string[] = [];
            (window as unknown as { hintLog: string[] }).hintLog = log;
            new MutationObserver((records) => {
                for (const r of records)
                    if ((r.target as Element).classList?.contains('hero-hint'))
                        log.push(r.type === 'attributes' ? 'live' : 'text');
            }).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['aria-live'] });
        });
        await page.goto('/');
        const hint = page.locator('.hero-hint');
        await expect(hint).toHaveAttribute('aria-live', 'polite'); // live before any switch, so the first is heard
        const log = () => page.evaluate(() => (window as unknown as { hintLog: string[] }).hintLog);
        expect(await log()).toEqual(['text', 'live']);
        const first = await hint.textContent();
        await page.locator('.hero-dot[aria-pressed="false"]').first().click();
        await expect(hint).not.toHaveText(first!);
        expect(await log()).toEqual(['text', 'live', 'text']);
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

    // These measure pixels, not the CSP: in WebKit, page.screenshot() applies a stylesheet the strict CSP refuses, so
    // they run with it bypassed (every other test still fails on any CSP violation)
    test.describe('contrast over the field', () => {
        test.use({ bypassCSP: true });
        // 18 full-page shots and their pixels per test: WebKit in CI needs more than the default 30 s now and then
        test.describe.configure({ timeout: 120_000 });

        for (const theme of ['midnight', 'daylight']) {
            test(`on a phone, the scrim keeps every word at 4.5:1 over the brightest field (${theme})`, async ({
                page
            }) => {
                await page.addInitScript((t) => localStorage.setItem('theme', t), theme);
                await page.setViewportSize({ width: 375, height: 667 });
                await page.goto('/');
                expect(await weakestContrast(page, false)).toBeGreaterThanOrEqual(4.5);
            });

            test(`on a wide screen, the halo keeps every letter at 4.5:1 over the brightest field (${theme})`, async ({
                page,
                isMobile
            }) => {
                test.skip(isMobile, 'a phone keeps its size');
                await page.addInitScript((t) => localStorage.setItem('theme', t), theme);
                await page.setViewportSize({ width: 1440, height: 900 });
                await page.goto('/');
                expect(await weakestContrast(page, true)).toBeGreaterThanOrEqual(4.5);
            });
        }
    });

    test('old project links (/?project=id) open the project page', async ({ page }) => {
        await page.goto('/?project=arcade');
        await expect(page).toHaveURL(/\/projects\/arcade\.html$/);
    });

    test('the scroll cue keeps clear of the buttons, or is not shown', async ({ page, isMobile }) => {
        test.skip(isMobile, 'a phone keeps its size, and shows no cue');
        await page.emulateMedia({ reducedMotion: 'reduce' }); // the cue holds still where it rests
        // Laptop windows, the shortest that show the cue, and the widest words (French, on a wide screen)
        for (const [width, height] of [
            [1280, 720],
            [1366, 768],
            [1180, 860],
            [1440, 860],
            [1920, 860],
            [1280, 1024]
        ] as const) {
            await page.setViewportSize({ width, height });
            for (const path of ['/', '/fr/']) {
                await page.goto(path);
                await page.evaluate(() => document.fonts.ready);
                const gap = await page.evaluate(() => {
                    const cue = document.querySelector('.scroll-cue')!.getBoundingClientRect();
                    const actions = document.querySelector('.hero .actions')!.getBoundingClientRect();
                    return cue.height ? cue.top - actions.bottom : Infinity;
                });
                expect(gap, `${path} at ${width}×${height}`).toBeGreaterThanOrEqual(12);
            }
        }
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

/** The hero's words, each in its own colour; the pill-backed availability and the button have their own background. */
const WORDS = [
    '.hero .eyebrow',
    '.hero .display .line:first-child > span',
    '.hero .display .recede',
    '.hero .lede',
    '.hero .actions .link',
    '.hero-hint'
];

/**
 * The weakest contrast of the hero's words over the brightest field a simulation can paint: the field held still and
 * filled with each of its stroke colours, at the most opaque simulation's opacity, under each wording of the title's
 * changing line. A shot with the words transparent shows what lies behind them, whatever protects them included (a
 * scrim, a halo). `nearLetters`: only the pixels within max(2px, 0.04em) of the title's letters and max(2px, 0.08em) of
 * the others', found on a second shot without the field and the halo; otherwise every pixel of the words' line boxes.
 */
async function weakestContrast(page: Page, nearLetters: boolean): Promise<number> {
    // The words at rest: the intro has slid them in (a slide between two shots would misplace the letters)
    await expect(page.locator('.hero-copy')).toHaveClass(/\bin\b/);
    await page.evaluate(() => document.getAnimations().forEach((a) => a instanceof CSSTransition && a.finish()));
    await page.locator('.hero-pause').click();
    const strokes = await page.evaluate(() => {
        const hero = document.querySelector<HTMLElement>('.hero')!,
            canvas = hero.querySelector('canvas')!;
        const opacity = (id: string) => {
            canvas.dataset.sim = id;
            canvas.getAnimations().forEach((a) => a.finish());
            return parseFloat(getComputedStyle(canvas).opacity);
        };
        const [brightest] = ['valueIteration', 'flocking', 'descent', 'neural']
            .map((id) => [id, opacity(id)] as const)
            .reduce((a, b) => (b[1] > a[1] ? b : a));
        opacity(brightest);
        return ['--signal', '--cold', '--line'].map((v) => getComputedStyle(hero).getPropertyValue(v));
    });
    const restyle = (rules: Record<string, string>) =>
        page.evaluate(
            ([words, set]) =>
                document
                    .querySelectorAll<HTMLElement>(words)
                    .forEach((el) =>
                        Object.entries(set).forEach(([name, value]) =>
                            value ? el.style.setProperty(name, value, 'important') : el.style.removeProperty(name)
                        )
                    ),
            [WORDS.join(','), rules] as const
        );
    // Two frames first, so the restyled words are painted again before the shot
    const shot = async () => {
        await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
        return (await page.screenshot({ scale: 'css' })).toString('base64');
    };
    const field = page.locator('canvas.hero-field');
    // Every wording of the changing line in turn: the widest fills its line, and its ends are where a halo gets cut
    const wordings = await page
        .locator('.hero .title-room > span')
        .evaluateAll((spans) => spans.map((span) => span.getAttribute('data-room') ?? span.textContent ?? ''));
    let least = Infinity;
    for (const [wording, stroke] of wordings.flatMap((w) => strokes.map((s) => [w, s] as const))) {
        await page.locator('.hero .display .recede').evaluate((line, text) => (line.textContent = text), wording);
        await field.evaluate((canvas: HTMLCanvasElement, color) => {
            const ctx = canvas.getContext('2d')!;
            ctx.setTransform(1, 0, 0, 1, 0, 0);
            ctx.fillStyle = color;
            ctx.fillRect(0, 0, canvas.width, canvas.height);
        }, stroke);
        await restyle({ color: 'transparent' });
        const behind = await shot();
        await restyle({ color: '', 'text-shadow': 'none' });
        await field.evaluate((canvas) => (canvas.style.visibility = 'hidden'));
        const letters = await shot();
        await field.evaluate((canvas) => (canvas.style.visibility = ''));
        await restyle({ 'text-shadow': '' });
        const weakest = await page.evaluate(
            async ([shots, words, near]) => {
                const [back, ink] = await Promise.all(
                    shots.map(async (b64) => {
                        const image = await createImageBitmap(
                            new Blob([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], { type: 'image/png' })
                        );
                        const ctx = new OffscreenCanvas(image.width, image.height).getContext('2d')!;
                        ctx.drawImage(image, 0, 0);
                        return ctx.getImageData(0, 0, image.width, image.height);
                    })
                );
                const { width: W, height: H } = back!;
                const probe = new OffscreenCanvas(1, 1).getContext('2d')!;
                const rgb = (color: string) => {
                    probe.fillStyle = color;
                    probe.fillRect(0, 0, 1, 1);
                    return Array.from(probe.getImageData(0, 0, 1, 1).data.slice(0, 3));
                };
                const weights = [0.2126, 0.7152, 0.0722]; // WCAG relative luminance
                const luminance = (c: ArrayLike<number>, at = 0) =>
                    weights.reduce((sum, w, k) => {
                        const v = c[at + k]! / 255;
                        return sum + w * (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
                    }, 0);
                const bg = rgb(getComputedStyle(document.querySelector('.hero')!).getPropertyValue('--bg'));
                let lowest = Infinity;
                for (const word of words) {
                    const el = document.querySelector<HTMLElement>(word)!;
                    const style = getComputedStyle(el),
                        ink0 = rgb(style.color);
                    const text = luminance(ink0),
                        // a letter's pixel differs from the page colour by at least half as much as the text colour does
                        half = ink0.reduce((sum, c, k) => sum + Math.abs(c - bg[k]!), 0) / 2,
                        d = Math.max(
                            2,
                            Math.floor((word.includes('display') ? 0.04 : 0.08) * parseFloat(style.fontSize))
                        );
                    const range = document.createRange();
                    range.selectNodeContents(el);
                    for (const r of range.getClientRects()) {
                        // The line box, and around it the band the letters' neighbourhood can reach
                        const [left, top, right, bottom] = [r.left, r.top, r.right, r.bottom].map(Math.round) as [
                            number,
                            number,
                            number,
                            number
                        ];
                        const x0 = Math.max(0, left - d),
                            y0 = Math.max(0, top - d),
                            w = Math.min(W, right + d) - x0,
                            h = Math.min(H, bottom + d) - y0;
                        const seen = new Uint8Array(w * h);
                        for (let y = Math.max(0, top); y < Math.min(H, bottom); y++)
                            for (let x = Math.max(0, left); x < Math.min(W, right); x++) {
                                const i = (y * W + x) * 4;
                                if (!near) seen[(y - y0) * w + x - x0] = 1;
                                else if (
                                    Math.abs(ink!.data[i]! - bg[0]!) +
                                        Math.abs(ink!.data[i + 1]! - bg[1]!) +
                                        Math.abs(ink!.data[i + 2]! - bg[2]!) >
                                    half
                                )
                                    for (let dy = -d; dy <= d; dy++)
                                        for (let dx = -d; dx <= d; dx++) {
                                            const [sx, sy] = [x + dx - x0, y + dy - y0];
                                            if (dx * dx + dy * dy <= d * d && sx >= 0 && sy >= 0 && sx < w && sy < h)
                                                seen[sy * w + sx] = 1;
                                        }
                            }
                        seen.forEach((on, k) => {
                            if (!on) return;
                            const pixel = luminance(back!.data, ((y0 + Math.floor(k / w)) * W + x0 + (k % w)) * 4);
                            lowest = Math.min(lowest, (Math.max(text, pixel) + 0.05) / (Math.min(text, pixel) + 0.05));
                        });
                    }
                }
                return lowest;
            },
            [[behind, letters], WORDS, nearLetters] as const
        );
        least = Math.min(least, weakest);
    }
    return least;
}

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
