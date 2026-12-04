import type { Page } from '@playwright/test';
import { test, expect } from './fixtures';
import { fill } from '../src/core/lang';
import { THEME_COLORS } from '../src/components/Nav/themes';
import { en } from '../src/i18n/en';
import { fr } from '../src/i18n/fr';

/**
 * Press the language switch where it is, as a visitor would. Playwright's click scrolls the target into view first,
 * and for a link in the sticky bar under scroll-padding-top that moves the page up (to another section).
 */
async function switchTo(page: Page, lang: string): Promise<void> {
    const box = (await page.locator(`.nav-lang a[data-lang="${lang}"]`).boundingBox())!;
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
}

test.describe('theme', () => {
    test('the menu switches theme and remembers it', async ({ page }) => {
        await page.goto('/');
        await page.locator('.nav-theme-btn').click();
        await page.locator('[data-theme-id="daylight"]').click();
        await expect(page.locator('html')).toHaveAttribute('data-theme', 'daylight');
        await page.reload();
        await expect(page.locator('html')).toHaveAttribute('data-theme', 'daylight');
    });

    test('the browser bar follows the chosen theme, even a stored one, and the system scheme before a choice', async ({
        page
    }) => {
        const bar = () =>
            page
                .locator('meta[name="theme-color"]')
                .evaluateAll((metas) => metas.map((m) => m.getAttribute('content')));
        await page.goto('/');
        expect(await bar()).toEqual([THEME_COLORS.midnight, THEME_COLORS.daylight]); // no choice: keyed on the scheme
        await page.locator('.nav-theme-btn').click();
        await page.locator('[data-theme-id="daylight"]').click();
        expect(await bar()).toEqual(Array(2).fill(THEME_COLORS.daylight));
        await page.locator('.nav-theme-btn').click();
        await page.locator('[data-theme-id="midnight"]').click();
        expect(await bar()).toEqual(Array(2).fill(THEME_COLORS.midnight));
        await page.evaluate(() => localStorage.setItem('theme', 'daylight'));
        await page.reload();
        expect(await bar()).toEqual(Array(2).fill(THEME_COLORS.daylight));
    });

    test('a page the back button restores follows a theme picked since', async ({ page }) => {
        await page.goto('/');
        const theme = await page.evaluate(() =>
            document.documentElement.dataset.theme === 'daylight' ? 'midnight' : 'daylight'
        );
        await page.evaluate((t) => {
            localStorage.setItem('theme', t);
            window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
        }, theme);
        await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
    });

    test('follows a light system preference on a first visit', async ({ browser }) => {
        const context = await browser.newContext({ colorScheme: 'light' });
        const page = await context.newPage();
        await page.goto('/');
        await expect(page.locator('html')).toHaveAttribute('data-theme', 'daylight');
        await context.close();
    });
});

test.describe('language', () => {
    test("scripts carry no dictionary: the page's own strings are embedded in it, in its language", async ({
        page
    }) => {
        const scripts: Promise<string>[] = [];
        page.on('response', (r) => r.request().resourceType() === 'script' && scripts.push(r.text()));
        await page.goto('/fr/');
        await page.locator('#work').scrollIntoViewIfNeeded(); // the map's code too, on wide screens
        await page.waitForLoadState('networkidle');
        expect(scripts.length).toBeGreaterThan(0);
        const code = (await Promise.all(scripts)).join('\n');
        expect(code).not.toContain(en.home.hero.title2b);
        expect(code).not.toContain(fr.home.hero.title2b);
        await page.locator('.copy-email').click();
        await expect(page.locator('.toast')).toHaveText(new RegExp(`${fr.home.contact.copied}|@`));
        await page.locator('.path-range [data-range="1y"]').click();
        await expect(page.locator('.path-range [data-range="1y"]')).toHaveAccessibleName(
            `${fr.home.path.ranges['1y']} (${fr.home.path.rangeNames['1y']})`
        );
        await expect(page.locator('.path-delta')).toContainText(fill(fr.home.path.over, { n: 12 }));
    });

    test('the switch opens the same page in the other language and remembers it', async ({ page }) => {
        await page.goto('/');
        await expect(page.locator('html')).toHaveAttribute('lang', 'en');
        await page.locator('.nav-lang a[data-lang="fr"]').click();
        await expect(page).toHaveURL(/\/fr\/$/);
        await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
        await expect(page).toHaveTitle(fr.meta.home.title);
        await expect(page.locator('[data-i18n="home.hero.title1"]')).toHaveText(fr.home.hero.title1);
        expect(await page.evaluate(() => localStorage.getItem('lang'))).toBe('fr');
    });

    test('French browsers are sent to the French page on their first visit', async ({ browser }) => {
        const context = await browser.newContext({ locale: 'fr-FR' });
        const page = await context.newPage();
        await page.goto('/cv.html');
        await expect(page).toHaveURL(/\/fr\/cv\.html$/);
        await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
        await expect(page.locator('body')).toBeVisible();
        await context.close();
    });

    test('a chosen language beats the browser language', async ({ browser }) => {
        const context = await browser.newContext({ locale: 'fr-FR' });
        await context.addInitScript(() => localStorage.setItem('lang', 'en'));
        const page = await context.newPage();
        await page.goto('/');
        await expect(page).toHaveURL(/\/$/);
        await expect(page.locator('html')).toHaveAttribute('lang', 'en');
        await context.close();
    });

    test('a shared French link stays French for English browsers', async ({ page }) => {
        await page.goto('/fr/cv.html');
        await expect(page).toHaveURL(/\/fr\/cv\.html$/);
        await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
        await expect(page.locator('[data-i18n="cv.controls.print"]')).toHaveText(fr.cv.controls.print);
    });

    test('the CV link follows the language', async ({ page }) => {
        await page.goto('/fr/');
        await expect(page.locator('.nav-cv')).toHaveAttribute('href', '/fr/cv.html');
    });
});

test.describe('navbar', () => {
    test('stays at the top while scrolling, on every page', async ({ page }) => {
        for (const path of ['/', '/cv.html', '/projects/zappy.html']) {
            await page.goto(path);
            await page.evaluate(() => scrollTo(0, 1200));
            await expect
                .poll(() => page.locator('.nav').evaluate((el) => Math.round(el.getBoundingClientRect().top)))
                .toBe(0);
        }
    });

    test('the progress line follows the scroll', async ({ page }) => {
        await page.goto('/');
        const bar = page.locator('.nav-progress');
        const scale = () => bar.evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).a);
        expect(await scale()).toBe(0);
        await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
        await expect.poll(scale).toBeGreaterThan(0.9);
    });

    test('the first Tab reaches a skip link that jumps to the content', async ({ page }) => {
        await page.goto('/');
        await page.keyboard.press('Tab');
        const skip = page.locator('.skip');
        await expect(skip).toBeFocused();
        await expect(skip).toBeInViewport();
        await expect(page.locator('main#main')).toHaveCount(1);
    });
});

test.describe('nav', () => {
    test('marks the section in view, and nothing again once the visitor is back at the hero', async ({ page }) => {
        await page.setViewportSize({ width: 1280, height: 800 });
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await page.goto('/');
        const current = page.locator('.nav-link[aria-current]');
        await expect(current).toHaveCount(0);
        await page.locator('#contact').scrollIntoViewIfNeeded();
        await expect(current).toHaveAttribute('data-section', 'contact');
        await page.evaluate(() => window.scrollTo(0, 0));
        await expect(current).toHaveCount(0);
    });

    test('the theme menu moves with the arrows, Home and End, and Escape returns to its button', async ({ page }) => {
        await page.goto('/');
        const button = page.locator('.nav-theme-btn');
        const items = page.locator('[data-theme-id]');
        await button.focus();
        await page.keyboard.press('Enter');
        await expect(page.locator('[data-theme-id][aria-checked="true"]')).toBeFocused(); // opens on the current theme
        await page.keyboard.press('End');
        await expect(items.last()).toBeFocused();
        await page.keyboard.press('ArrowDown'); // wraps round to the first
        await expect(items.first()).toBeFocused();
        await page.keyboard.press('ArrowUp'); // and back to the last
        await expect(items.last()).toBeFocused();
        await page.keyboard.press('Home');
        await expect(items.first()).toBeFocused();
        await page.keyboard.press('Escape');
        await expect(button).toBeFocused();
        await expect(button).toHaveAttribute('aria-expanded', 'false');
    });

    test('the theme menu is named, and only its checked theme is a Tab stop (roving tabindex)', async ({ page }) => {
        await page.goto('/');
        const button = page.locator('.nav-theme-btn');
        await expect(page.locator('[data-theme-id][aria-checked="true"]')).toHaveAttribute('tabindex', '0');
        await expect(page.locator('[data-theme-id][aria-checked="false"]')).toHaveAttribute('tabindex', '-1');
        await button.focus();
        await page.keyboard.press('Enter');
        await expect(page.getByRole('menu')).toHaveAccessibleName(en.site.nav.theme); // named by its button
        await page.keyboard.press('ArrowDown'); // the arrows still reach the other theme
        await expect(page.locator('[data-theme-id][aria-checked="false"]')).toBeFocused();
        await page.keyboard.press('Enter');
        // The pick moves the Tab stop with it
        await expect(page.locator('[data-theme-id][aria-checked="true"]')).toHaveAttribute('tabindex', '0');
        await expect(page.locator('[data-theme-id][aria-checked="false"]')).toHaveAttribute('tabindex', '-1');
        await expect(button).toBeFocused();
        await page.keyboard.press('Enter');
        await page.keyboard.press('Tab'); // one Tab leaves the menu, which closes behind it
        await expect(page.locator('.nav-pause')).toBeFocused();
        await expect(button).toHaveAttribute('aria-expanded', 'false');
    });

    test('marks the page itself as current where the nav or the footer links to it', async ({ page }) => {
        await page.goto('/cv.html');
        await expect(page.locator('.nav-cv')).toHaveAttribute('aria-current', 'page');
        await expect(page.locator('.footer a[href="/cv.html"]')).toHaveAttribute('aria-current', 'page');
        await page.goto('/legal.html');
        await expect(page.locator('.footer a[href="/legal.html"]')).toHaveAttribute('aria-current', 'page');
        await expect(page.locator('.nav-cv')).not.toHaveAttribute('aria-current');
        await page.goto('/fr/legal.html');
        await expect(page.locator('.footer a[href="/fr/legal.html"]')).toHaveAttribute('aria-current', 'page');
        await page.goto('/');
        await expect(page.locator('[aria-current="page"]')).toHaveCount(0);
    });

    test('in forced colours the theme button still shows its swatch', async ({ page }) => {
        await page.emulateMedia({ forcedColors: 'active' });
        await page.goto('/');
        const swatch = page.locator('.nav-theme-btn .swatch');
        await expect(swatch).toHaveCSS('background-image', /gradient/);
        await expect(swatch).toHaveCSS('border-top-width', '1px');
    });
});

test.describe('language switch keeps the place', () => {
    test.beforeEach(async ({ page }) => {
        await page.setViewportSize({ width: 1280, height: 800 });
        await page.emulateMedia({ reducedMotion: 'reduce' }); // links jump: the section is in view at once
    });

    test("carries the address's #section to the other language", async ({ page }) => {
        await page.goto('/#path');
        await switchTo(page, 'fr');
        await expect(page).toHaveURL(/\/fr\/#path$/);
        await expect(page.locator('#path')).toBeInViewport();
    });

    test('carries the section in view, even with no #hash, or one the visitor has scrolled away from', async ({
        page
    }) => {
        await page.goto('/#work');
        // Contact's top a third of the way down: the section crosses the middle of the screen
        await page.evaluate(() =>
            scrollBy(0, document.getElementById('contact')!.getBoundingClientRect().top - innerHeight / 3)
        );
        await switchTo(page, 'fr');
        await expect(page).toHaveURL(/\/fr\/#contact$/);
        await page.evaluate(() => scrollTo(0, 0));
        await switchTo(page, 'en');
        await expect(page).toHaveURL(/\/$/); // the hero is the top of the page: no #hash
    });
});

test.describe('without JavaScript, the theme', () => {
    test('follows a light system preference, and stays Midnight for a dark one', async ({ browser }) => {
        for (const [colorScheme, bg] of [
            ['light', 'rgb(250, 250, 249)'], // Daylight's --bg
            ['dark', 'rgb(10, 14, 20)'] // Midnight's
        ] as const) {
            const context = await browser.newContext({ javaScriptEnabled: false, colorScheme });
            const page = await context.newPage();
            await page.goto('/');
            await expect(page.locator('html')).not.toHaveAttribute('data-theme');
            await expect(page.locator('body')).toHaveCSS('background-color', bg);
            await context.close();
        }
    });
});
