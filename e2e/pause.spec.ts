import type { Page } from '@playwright/test';
import { test, expect } from './fixtures';
import { PROJECTS } from '../src/data/projects';
import { en } from '../src/i18n/en';
import { fr } from '../src/i18n/fr';

// The site-wide pause (src/ui/motion.ts): the nav's button on every page, the hero's on the home page. Every test also
// fails on a CSP violation (fixtures.ts), so the head script that sets html.still keeps its hash in vercel.json.

const video = PROJECTS.find((p) => p.media.type === 'video')!;

const navPause = (page: Page) => page.locator('.nav-pause');

/**
 * Press the nav's button where it is, as a visitor would. Playwright's click scrolls the target into view first, and
 * for a button in the sticky bar under scroll-padding-top that moves the page up (the map or the story out of view).
 */
async function toggle(page: Page): Promise<void> {
    const box = (await navPause(page).boundingBox())!;
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
}

const still = (page: Page) => page.evaluate(() => document.documentElement.classList.contains('still'));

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

/** CSS animations running anywhere on the page. */
const runningCssAnimations = (page: Page) =>
    page.evaluate(
        () => document.getAnimations().filter((a) => a instanceof CSSAnimation && a.playState === 'running').length
    );

test.describe('pause animations', () => {
    test('a nav button on every page, named the same in each language, pressed while paused', async ({ page }) => {
        for (const path of ['/', '/cv.html', `/projects/${video.id}.html`, '/legal.html', '/404.html']) {
            await page.goto(path);
            await expect(navPause(page), path).toBeVisible();
            await expect(navPause(page), path).toHaveAccessibleName(en.site.nav.pause);
            await expect(navPause(page), path).toHaveAttribute('aria-pressed', 'false');
        }
        await page.goto('/fr/');
        await expect(navPause(page)).toHaveAccessibleName(fr.site.nav.pause);
        await expect(navPause(page)).toHaveAttribute('title', fr.site.nav.pause);
    });

    test('the pause holds across a reload and on the next page, and lifts the same way', async ({ page }) => {
        await page.goto('/');
        expect(await still(page)).toBe(false);
        await toggle(page);
        await expect(navPause(page)).toHaveAttribute('aria-pressed', 'true');
        expect(await still(page)).toBe(true);
        await page.reload();
        await expect(navPause(page)).toHaveAttribute('aria-pressed', 'true');
        expect(await still(page)).toBe(true);
        await page.goto(`/projects/${video.id}.html`);
        await expect(navPause(page)).toHaveAttribute('aria-pressed', 'true');
        expect(await still(page)).toBe(true);
        await toggle(page);
        await expect(navPause(page)).toHaveAttribute('aria-pressed', 'false');
        await page.goto('/');
        await expect(navPause(page)).toHaveAttribute('aria-pressed', 'false');
        expect(await still(page)).toBe(false);
    });

    test('a page the back button restores follows a pause switched since', async ({ page }) => {
        await page.goto('/');
        await page.evaluate(() => {
            localStorage.setItem('motion-paused', '1');
            window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
        });
        await expect(navPause(page)).toHaveAttribute('aria-pressed', 'true');
        await expect(page.locator('.hero-pause')).toHaveAttribute('aria-pressed', 'true');
    });

    test("the hero's button and the nav's switch the same pause, and the simulation stops asking for frames", async ({
        page
    }) => {
        const frames = await countFrames(page);
        await page.goto('/');
        const hero = page.locator('.hero-pause');
        await expect(hero).toHaveAccessibleName(en.home.hero.pause);
        await expect.poll(frames, { timeout: 15_000 }).toBeGreaterThan(10); // the hero draws
        await toggle(page);
        await expect(hero).toHaveAttribute('aria-pressed', 'true');
        // No frame asked for over a stretch: the loop has stopped (the frame queued before the pause runs out first)
        await expect
            .poll(
                async () => {
                    const before = await frames();
                    await page.waitForTimeout(600);
                    return (await frames()) - before;
                },
                { timeout: 15_000 }
            )
            .toBe(0);
        const idle = await frames();
        await hero.click();
        await expect(navPause(page)).toHaveAttribute('aria-pressed', 'false');
        expect(await still(page)).toBe(false);
        await expect.poll(frames, { timeout: 15_000 }).toBeGreaterThan(idle + 5);
    });

    test('the title keeps its wording while paused', async ({ page }) => {
        await page.goto('/');
        await toggle(page);
        const line = page.locator('.hero [data-i18n="home.hero.title2"]');
        const wording = await line.textContent();
        await page.waitForTimeout(5000); // past a turn (every 4.2 s)
        await expect(line).toHaveText(wording!);
        await expect(line).not.toHaveClass(/cycling/);
    });

    test('CSS loops never start on a page loaded paused, and run again once the pause is lifted', async ({
        page,
        isMobile
    }) => {
        test.skip(isMobile, 'phones hide the scroll cue');
        await page.setViewportSize({ width: 1280, height: 800 });
        await page.goto('/');
        const cue = page.locator('.scroll-cue');
        await expect(cue).toHaveCSS('animation-name', 'bob');
        await toggle(page);
        await expect(cue).toHaveCSS('animation-name', 'none');
        await page.reload();
        await expect(cue).toHaveCSS('animation-name', 'none');
        expect(await runningCssAnimations(page)).toBe(0);
        await toggle(page);
        await expect(cue).toHaveCSS('animation-name', 'bob');
    });

    test('the story and the numbers deck do not turn while paused, and their timers start again after', async ({
        page,
        isMobile
    }) => {
        test.skip(isMobile, 'needs a tall window');
        await page.setViewportSize({ width: 1280, height: 2400 }); // the story and the numbers on screen together
        await page.goto('/');
        await page.locator('#numbers').scrollIntoViewIfNeeded();
        await page.mouse.move(2, 2);
        const story = page.locator('.exp-card'),
            deck = page.locator('.numbers');
        await expect(story).toHaveClass(/playing/); // both timers run
        await expect(deck).toHaveClass(/playing/);
        await toggle(page); // mid-step: they stop at once
        await expect(story).not.toHaveClass(/playing/);
        await expect(deck).not.toHaveClass(/playing/);
        const checkpoint = await page.locator('.exp.on').getAttribute('data-cp');
        const front = await page.locator('.chart-card[data-pos="0"] .card-k').textContent();
        await page.waitForTimeout(7500); // past a step (6.5 s)
        await expect(page.locator('.exp.on')).toHaveAttribute('data-cp', checkpoint!);
        await expect(page.locator('.chart-card[data-pos="0"] .card-k')).toHaveText(front!);
        await expect(story).not.toHaveClass(/playing/);
        await expect(deck).not.toHaveClass(/playing/);
        expect(await runningCssAnimations(page)).toBe(0); // the lines that fill along a step
        await toggle(page);
        await expect(story).toHaveClass(/playing/);
        await expect(deck).toHaveClass(/playing/);
    });

    test('the project map holds still while paused, stops asking for frames, and drifts again after', async ({
        page,
        isMobile
    }) => {
        test.skip(isMobile, 'phones get the list');
        const frames = await countFrames(page);
        await page.goto('/');
        await page.locator('#work').scrollIntoViewIfNeeded();
        await expect(page.locator('.nm.booted:not(.booting)')).toHaveCount(1, { timeout: 10_000 });
        await page.evaluate(() => document.querySelector('.nm')!.scrollIntoView({ block: 'center' }));
        await page.mouse.move(2, 2); // no cursor over the map: it would light neurons up
        await toggle(page);
        const places = await page.evaluate(async () => {
            const card = document.querySelector<HTMLElement>('.nm-card')!;
            const neuron = document.querySelector<SVGElement>('.nm-neuron')!;
            await new Promise((done) => setTimeout(done, 100)); // a frame already under way may still land
            const seen = new Set<string>();
            for (let i = 0; i < 20; i++) {
                seen.add(`${card.style.translate} ${neuron.getAttribute('cx')} ${neuron.getAttribute('cy')}`);
                await new Promise((done) => setTimeout(done, 60));
            }
            return seen.size;
        });
        expect(places).toBe(1);
        // Once the last glow has faded, nothing asks for a frame: the map in view, held still, costs nothing
        await expect
            .poll(
                async () => {
                    const before = await frames();
                    await page.waitForTimeout(600);
                    return (await frames()) - before;
                },
                { timeout: 15_000 }
            )
            .toBe(0);
        const where = () =>
            page
                .locator('.nm-card')
                .first()
                .evaluate((el) => el.style.translate);
        const held = await where();
        await toggle(page);
        await expect.poll(where, { timeout: 4000 }).not.toBe(held);
    });

    test.describe(() => {
        test.use({ playVideos: true }); // WebKit plays no video otherwise (playwright.config.ts)

        test('a video stops while paused, and plays again once the pause is lifted', async ({ page }) => {
            await page.goto(`/projects/${video.id}.html`);
            const clip = page.locator('#project-media video');
            await expect(clip).toHaveJSProperty('paused', false);
            await toggle(page);
            await expect(clip).toHaveJSProperty('paused', true);
            await page.reload();
            await clip.scrollIntoViewIfNeeded();
            await page.waitForTimeout(500);
            await expect(clip).toHaveJSProperty('paused', true); // loaded paused: it never starts
            await toggle(page);
            await expect(clip).toHaveJSProperty('paused', false);
        });
    });

    test('no button without JavaScript, nor with reduced motion (nothing moves by itself then)', async ({
        browser
    }) => {
        const noScript = await browser.newContext({ javaScriptEnabled: false });
        const page = await noScript.newPage();
        await page.goto('/');
        await expect(page.locator('.nav-pause')).toBeHidden();
        await noScript.close();
        const reduced = await browser.newContext({ reducedMotion: 'reduce' });
        const calm = await reduced.newPage();
        await calm.goto('/');
        await expect(calm.locator('.nav-pause')).toBeHidden();
        await calm.emulateMedia({ reducedMotion: 'no-preference' });
        await expect(calm.locator('.nav-pause')).toBeVisible();
        await reduced.close();
    });
});
