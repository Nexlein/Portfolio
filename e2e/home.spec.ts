import { test, expect } from './fixtures';
import { PROJECTS } from '../src/data/projects';
import { en } from '../src/i18n/en';
import { numbers } from '../src/components/Charts/render';
import { thisMonth } from '../src/core/time';

const CHARTS = numbers('en', PROJECTS, thisMonth()).match(/class="chart-card /g)!.length; // the cards the build renders
const METHOD_ITEMS = Object.values(en.home.method).filter((v) => typeof v === 'object').length;

test.describe('without JavaScript', () => {
    test.use({ javaScriptEnabled: false });

    test('every project and chart, and the contact links, are in the HTML', async ({ page }) => {
        await page.goto('/');
        await expect(page.locator('.project-list li')).toHaveCount(PROJECTS.length);
        await expect(page.locator('.feature')).toHaveCount(PROJECTS.filter((p) => p.featured).length);
        await expect(page.locator('.path-svg')).toBeVisible();
        await expect(page.locator('.chart-card')).toHaveCount(CHARTS);
        await expect(page.locator('#contact .talk-mail')).toContainText('@'); // the address, to copy by hand
        await expect(page.locator('#method .method-item')).toHaveCount(METHOD_ITEMS);
        await expect(page.locator('.hero-copy')).toHaveCSS('opacity', '1'); // reveals never hide content without JS
        // Controls that could do nothing: domain chips, chart ranges, the copy button
        for (const control of ['.work-tools', '.path-range', '#contact .copy-email'])
            await expect(page.locator(control)).toBeHidden();
    });
});

test.describe('how I work', () => {
    test.beforeEach(({ isMobile }) => test.skip(isMobile, 'needs a mouse'));

    test('hovering an item lights it up and steps the others back', async ({ page }) => {
        await page.goto('/');
        const items = page.locator('.method-item');
        await items.nth(1).scrollIntoViewIfNeeded();
        await expect(items.nth(0)).toHaveCSS('opacity', '1');
        await items.nth(1).hover();
        await expect(items.nth(0)).toHaveCSS('opacity', '0.6');
        await expect(items.nth(2)).toHaveCSS('opacity', '0.6');
        await expect(items.nth(1)).toHaveCSS('opacity', '1');
        await expect(items.nth(1).locator('h3')).toHaveCSS('background-position', /^0(px|%) 0(px|%)$/);
        await expect(items.nth(1).locator('.method-n')).toHaveCSS('letter-spacing', /^\d+(\.\d+)?px$/);
        await page.mouse.move(2, 2);
        await expect(items.nth(0)).toHaveCSS('opacity', '1');
    });
});

test('copy email says what happened', async ({ page, context, browserName }) => {
    if (browserName === 'chromium') await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.goto('/');
    await page.locator('.copy-email').click();
    await expect(page.locator('.toast')).toHaveText(en.home.contact.copied);
});

test('a blocked clipboard shows the address instead', async ({ page }) => {
    await page.addInitScript(() => {
        navigator.clipboard.writeText = () => Promise.reject(new Error('blocked'));
    });
    await page.goto('/');
    await page.locator('.copy-email').click();
    await expect(page.locator('.toast')).toHaveText(/@/);
});

test('reduced motion: no scroll reveal hides content and nothing moves on its own', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    await page.locator('.numbers-row').scrollIntoViewIfNeeded();
    await expect(page.locator('.chart-card').first()).toHaveCSS('opacity', '1');
    await expect(page.locator('.avail-dot')).toHaveCSS('animation-name', 'none');
});

test('Tab never lands on a block that is still hidden', async ({ page, isMobile }) => {
    test.skip(isMobile, 'needs a keyboard');
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    const focused = page.locator('.feature:focus');
    for (let i = 0; i < 30 && !(await focused.count()); i++) await page.keyboard.press('Tab');
    await expect(focused).toHaveCSS('opacity', '1');
});

test('printing the home page shows blocks nobody scrolled to', async ({ page }) => {
    await page.goto('/');
    await page.emulateMedia({ media: 'print' });
    await expect(page.locator('.reveal').last()).toHaveCSS('opacity', '1');
});

test('reduced motion: cards and rows change state at once', async ({ page, isMobile }) => {
    test.skip(isMobile, 'the map is for large screens');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    await page.locator('.map-host').scrollIntoViewIfNeeded();
    await expect(page.locator('.nm.booted')).toHaveCount(1);
    await page.locator('.path-chart').scrollIntoViewIfNeeded();
    await expect(page.locator('.path-chart')).toHaveClass(/drawn/);
    await page.locator('.numbers-row').scrollIntoViewIfNeeded();
    const moving = await page
        .locator('.nm-card, .numbers.deck .chart-card, .feature, .path-chart .line, .path-chart .area')
        .evaluateAll((cards) => cards.filter((card) => getComputedStyle(card).transitionProperty !== 'none').length);
    expect(moving).toBe(0);
    const row = page.locator('.project-list li').first();
    await row.evaluate((li) => li.classList.add('row-in'));
    await expect(row).toHaveCSS('animation-name', 'none');
});

test.describe('scroll polish', () => {
    // With motion or without, an in-page link lands the same way: the hash in place of the current history entry, the
    // focus on the section
    for (const reducedMotion of ['no-preference', 'reduce'] as const)
        test(`the hero button takes the page to its section and keeps the hash (motion: ${reducedMotion})`, async ({
            page
        }) => {
            await page.emulateMedia({ reducedMotion });
            await page.goto('/');
            const entries = await page.evaluate(() => history.length);
            await page.locator('.hero .btn[href="#work"]').click();
            const top = () => page.locator('#work').evaluate((el) => Math.round(el.getBoundingClientRect().top));
            await expect.poll(top, { timeout: 5000 }).toBeLessThanOrEqual(60);
            expect(page.url()).toContain('#work');
            await expect(page.locator('#work')).toBeFocused();
            expect(await page.evaluate(() => history.length)).toBe(entries);
        });

    test('a wheel turn during a glide hands the page back to the visitor', async ({ page }) => {
        await page.goto('/');
        // Timed inside the page (a test runner's round trips would make the moment of the wheel depend on the machine)
        const top = await page.evaluate(async () => {
            document.querySelector<HTMLElement>('.hero .btn[href="#work"]')!.click();
            await new Promise((resolve) => setTimeout(resolve, 120));
            window.dispatchEvent(new WheelEvent('wheel', { deltaY: 30 })); // the glide stops here
            await new Promise((resolve) => setTimeout(resolve, 1000));
            return Math.round(document.getElementById('work')!.getBoundingClientRect().top);
        });
        expect(top).toBeGreaterThan(200); // not at its end (about 50): the glide let go
    });

    test('the scroll cue shows at the top and fades once the page scrolls', async ({ page }) => {
        await page.goto('/');
        const cue = page.locator('.scroll-cue');
        await expect(cue).toHaveCSS('opacity', '1');
        await page.evaluate(() => scrollTo(0, 400));
        await expect.poll(() => cue.evaluate((el) => getComputedStyle(el).opacity)).toBe('0');
    });

    test('with reduced motion the cue does not bob', async ({ page }) => {
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await page.goto('/');
        await expect(page.locator('.scroll-cue')).toHaveCSS('animation-name', 'none');
    });

    test('old #numbers links land on the numbers', async ({ page }) => {
        await page.goto('/#numbers');
        await expect(page.locator('.numbers-row')).toBeInViewport();
    });

    // The browser scrolls before the script trims the project list: the target must still end up on screen
    for (const [id, section] of [
        ['path', 'path'],
        ['contact', 'contact'],
        ['hire', 'contact'] // links from before the section became Contact
    ])
        test(`a link to /#${id} lands on its section after the page has settled`, async ({ page }) => {
            await page.goto(`/#${id}`);
            await expect(page.locator(`#${section} h2`)).toBeInViewport();
        });
});
