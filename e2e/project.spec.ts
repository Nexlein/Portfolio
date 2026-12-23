import type { Locator, Page } from '@playwright/test';
import { test, expect } from './fixtures';
import { PROJECTS } from '../src/data/projects';

const video = PROJECTS.find((p) => p.media.type === 'video' && p.github)!;
const gallery = PROJECTS.find((p) => p.media.type === 'gallery')!;
const running = PROJECTS.find((p) => p.site && p.github)!;
const pictures = gallery.media.type === 'gallery' ? gallery.media.images.length : 0;

/** A computed style of an element or one of its pseudo-elements. */
const style = (el: Locator, prop: string, pseudo = '') =>
    el.evaluate((node, [p, ps]) => getComputedStyle(node, ps || null).getPropertyValue(p!), [prop, pseudo]);

/** The sRGB colour of CSS colours painted one over the other, bottom first (a canvas reads any colour syntax). */
const paint = (page: Page, layers: string[]) =>
    page.evaluate((colours) => {
        const ctx = document.createElement('canvas').getContext('2d')!;
        for (const c of colours) {
            ctx.fillStyle = c;
            ctx.fillRect(0, 0, 1, 1);
        }
        return [...ctx.getImageData(0, 0, 1, 1).data].slice(0, 3);
    }, layers);

const linear = (v: number) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);
const luminance = ([r = 0, g = 0, b = 0]: number[]) => 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);

/** WCAG contrast ratio of two sRGB colours. */
function contrast(a: number[], b: number[]): number {
    const [hi = 0, lo = 0] = [luminance(a), luminance(b)].toSorted((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
}

/** Whether a touch this far from the element's centre still lands on it, up and down (and sideways when asked). */
const reaches = (el: Locator, reach: number, sideways: boolean) =>
    el.evaluate(
        (node, [d, side]) => {
            const r = node.getBoundingClientRect();
            const [x, y] = [r.left + r.width / 2, r.top + r.height / 2];
            const points: [number, number][] = [
                [x, y - d],
                [x, y + d]
            ];
            if (side) points.push([x - d, y], [x + d, y]);
            return points.every(([px, py]) => node.contains(document.elementFromPoint(px, py)));
        },
        [reach, sideways] as const
    );

test.describe('project page', () => {
    test.describe(() => {
        test.use({ playVideos: true }); // WebKit plays no video otherwise (playwright.config.ts)

        test('renders the project, plays its video and links to GitHub', async ({ page }) => {
            await page.goto(`/projects/${video.id}.html`);
            await expect(page).toHaveTitle(`${video.title} — Nielsen COMBE--BRACCIALE`);
            await expect(page.locator('h1')).toHaveText(video.title);
            await expect(page.locator('#project-desc')).toHaveText(video.description.en);
            await expect(page.locator('#project-github')).toHaveAttribute('href', video.github);
            await expect(page.locator('#project-media video')).toHaveJSProperty('paused', false);
            await expect(page.locator('#project-media video')).toHaveAttribute('controls', ''); // it plays by itself: it can be stopped
        });
    });

    test('the gallery fetches only the pictures it shows or is next to, and a screen reader reads one', async ({
        page
    }) => {
        const loaded: string[] = [];
        page.on('response', (r) => /\/projects\/[^/]+\/[^/]+\.webp$/.test(r.url()) && loaded.push(r.url()));
        await page.goto(`/projects/${gallery.id}.html`, { waitUntil: 'networkidle' });
        const own = loaded.filter((u) => u.includes(`/projects/${gallery.id}/`));
        expect(own.length).toBeGreaterThan(0);
        expect(own.length).toBeLessThan(pictures); // not all of them at load
        await expect(page.locator('#project-media .gallery img[aria-hidden="false"]')).toHaveCount(1);
        await expect(page.locator('#project-media .gallery img[aria-hidden="true"]')).toHaveCount(pictures - 1);
        await page.locator('.gallery-dots button').last().click();
        await expect(page.locator('#project-media .gallery img.active')).toHaveJSProperty('complete', true);
    });

    test('the gallery moves with its arrows, dots and keys', async ({ page }) => {
        await page.goto(`/projects/${gallery.id}.html`);
        const active = page.locator('#project-media .gallery img.active');
        const count = page.locator('.gallery-count');
        await expect(active).toHaveAttribute('data-idx', '0');
        await page.locator('#project-media .next').click();
        await expect(active).toHaveAttribute('data-idx', '1');
        await expect(count).toHaveText(`2 / ${pictures}`);
        await page.keyboard.press('ArrowLeft');
        await expect(active).toHaveAttribute('data-idx', '0');
        await page.locator('.gallery-dots button').last().click();
        await expect(page.locator('.gallery-dots button').last()).toHaveAttribute('aria-current', 'true');
    });

    test('a sideways swipe turns the gallery; scrolling, a short move or a mouse drag does not', async ({ page }) => {
        await page.goto(`/projects/${gallery.id}.html`);
        const frame = page.locator('#project-media .gallery-frame');
        const active = page.locator('#project-media .gallery img.active');
        await expect(frame).toHaveCSS('touch-action', /pan-y/); // the browser keeps vertical scrolling
        const box = (await frame.boundingBox())!;
        const swipe = async (dx: number, dy: number, pointerType = 'touch') => {
            const at = { pointerId: 7, pointerType, isPrimary: true, bubbles: true };
            const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
            await frame.dispatchEvent('pointerdown', { ...at, clientX: x, clientY: y });
            await frame.dispatchEvent('pointerup', { ...at, clientX: x + dx, clientY: y + dy });
        };
        await swipe(-120, 12);
        await expect(active).toHaveAttribute('data-idx', '1');
        await swipe(120, -12);
        await expect(active).toHaveAttribute('data-idx', '0');
        await swipe(-60, 200); // a scroll
        await swipe(-20, 0); // too short
        await swipe(-120, 0, 'mouse');
        await expect(active).toHaveAttribute('data-idx', '0');
    });

    test('the gallery dots and counter read over a white picture', async ({ page, isMobile }) => {
        test.skip(isMobile, 'phones show the counter under the picture');
        await page.goto(`/projects/${gallery.id}.html`);
        const dots = page.locator('#project-media .gallery-dots');
        const count = page.locator('#project-media .gallery-count');
        const glass = await paint(page, ['#fff', await style(dots, 'background-color')]);
        for (const dot of [dots.locator('button[aria-current]'), dots.locator('button:not([aria-current])').first()]) {
            const ink = await paint(page, [
                '#fff',
                await style(dots, 'background-color'),
                await style(dot, 'background-color', '::after')
            ]);
            expect(contrast(ink, glass)).toBeGreaterThanOrEqual(3); // WCAG 1.4.11
        }
        const behind = await paint(page, ['#fff', await style(count, 'background-color')]);
        const text = await paint(page, ['#fff', await style(count, 'background-color'), await style(count, 'color')]);
        expect(contrast(text, behind)).toBeGreaterThanOrEqual(4.5); // WCAG 1.4.3
    });

    for (const colorScheme of ['dark', 'light'] as const)
        test(`on a phone the gallery controls sit under the picture (${colorScheme})`, async ({ page, isMobile }) => {
            test.skip(!isMobile, 'a phone layout');
            await page.emulateMedia({ colorScheme }); // the head script picks Daylight for a light system
            await page.goto(`/projects/${gallery.id}.html`);
            const frame = (await page.locator('#project-media .gallery-frame').boundingBox())!;
            for (const sel of ['.gallery-dots', '.prev', '.next', '.gallery-count']) {
                const box = (await page.locator(`#project-media ${sel}`).boundingBox())!;
                expect(box.y, sel).toBeGreaterThanOrEqual(frame.y + frame.height);
            }
            const bodyBackground = await style(page.locator('body'), 'background-color');
            const paintedGround = await paint(page, ['#fff', bodyBackground]);
            /** Contrast of a colour on the page background. */
            const ground = (colour: string) =>
                paint(page, ['#fff', bodyBackground, colour]).then((ink) => contrast(ink, paintedGround));
            const next = page.locator('#project-media .next');
            const button = await paint(page, ['#fff', await style(next, 'background-color')]);
            const icon = await paint(page, ['#fff', await style(next, 'background-color'), await style(next, 'color')]);
            expect(contrast(icon, button)).toBeGreaterThanOrEqual(3);
            expect(
                await ground(await style(page.locator('#project-media .gallery-count'), 'color'))
            ).toBeGreaterThanOrEqual(4.5);
            for (const dot of await page.locator('.gallery-dots button').all())
                expect(await ground(await style(dot, 'background-color', '::after'))).toBeGreaterThanOrEqual(3);
        });

    test('small links and the gallery controls take a 44px touch', async ({ page, isMobile }) => {
        await page.goto(`/projects/${gallery.id}.html`);
        const targets: [Locator, boolean][] = [
            [page.locator('#project-back'), true],
            ...(await page.locator('.footer nav a').all()).map((a) => [a, true] as [Locator, boolean]),
            // The dots, side by side, reach up and down; the arrows are 44px already, over the picture or under it
            ...(await page.locator('.gallery-dots button').all()).map((b) => [b, false] as [Locator, boolean]),
            ...(isMobile ? [page.locator('#project-media .prev'), page.locator('#project-media .next')] : []).map(
                (b) => [b, true] as [Locator, boolean]
            )
        ];
        for (const [target, sideways] of targets) {
            await target.scrollIntoViewIfNeeded();
            expect(await reaches(target, 21, sideways), await target.innerText()).toBe(true);
        }
    });

    test('a running site is the button, the code a link that takes a 44px touch', async ({ page, isMobile }) => {
        await page.goto(`/projects/${running.id}.html`);
        const [site, code] = [page.locator('#project-site'), page.locator('#project-github')];
        await expect(site).toHaveAttribute('href', running.site!);
        await expect(site).toHaveClass(/btn/);
        await expect(code).toHaveAttribute('href', running.github);
        await expect(code).toHaveClass('link');
        for (const target of isMobile ? [site, code] : []) expect(await reaches(target, 21, true)).toBe(true);
    });

    test('the video shows a focus ring the frame does not clip', async ({ page }) => {
        await page.goto(`/projects/${video.id}.html`);
        await page.locator('#project-github').focus();
        await page.keyboard.press('Tab');
        await expect(page.locator('#project-media video')).toBeFocused();
        await expect(page.locator('#project-media')).toHaveCSS('outline-style', 'solid'); // drawn around the frame
        await expect(page.locator('#project-media')).toHaveCSS('outline-width', '2px');
    });

    test('the header and the media show before the page script runs, the blocks below still wait', async ({ page }) => {
        let release!: () => void;
        const held = new Promise<void>((resolve) => (release = resolve));
        await page.route(/\/assets\/project-[\w-]+\.js$/, async (route) => {
            await held;
            await route.continue();
        });
        await page.goto(`/projects/${gallery.id}.html`, { waitUntil: 'commit' });
        await expect(page.locator('#project-specs')).toHaveCSS('opacity', '0'); // its reveal waits for the script
        await expect(page.locator('.project-head')).toHaveCSS('opacity', '1'); // the LCP waits for nothing
        await expect(page.locator('#project-media')).toHaveCSS('opacity', '1');
        release();
        await page.waitForLoadState('load');
    });

    test('every project name fits a phone without breaking inside a word', async ({ page }) => {
        for (const width of [320, 375, 390]) {
            await page.setViewportSize({ width, height: 800 });
            await page.goto(`/projects/${gallery.id}.html`);
            for (const { title } of PROJECTS) {
                const broken = await page.locator('h1').evaluate((h1, name) => {
                    h1.textContent = name;
                    const text = h1.firstChild!;
                    let at = 0;
                    return name.split(' ').filter((word) => {
                        const range = document.createRange();
                        range.setStart(text, at);
                        range.setEnd(text, at + word.length);
                        at += word.length + 1;
                        return range.getClientRects().length > 1;
                    });
                }, title);
                expect(broken, `${title} at ${width}px`).toEqual([]);
            }
        }
    });

    test('connected projects lead to other project pages', async ({ page }) => {
        await page.goto(`/projects/${video.id}.html`);
        const card = page.locator('#project-related a').first();
        await card.scrollIntoViewIfNeeded();
        await expect(card.locator('.overlap-fill')).toHaveCSS('width', /^[1-9]/);
        await card.click();
        await expect(page).toHaveURL(/\/projects\/[\w-]+\.html$/);
        await expect(page).not.toHaveURL(new RegExp(`/${video.id}\\.html$`));
    });

    test('the back link returns to the projects on the home page', async ({ page }) => {
        await page.goto(`/projects/${video.id}.html`);
        await page.locator('#project-back').click();
        await expect(page).toHaveURL(/\/#work$/);
        await expect(page.locator('#work h2')).toBeVisible();
    });

    test('the nav links back to the home sections', async ({ page }) => {
        await page.goto(`/projects/${video.id}.html`);
        await expect(page.locator('.nav-link[data-section="contact"]')).toHaveAttribute('href', '/#contact');
        await expect(page.locator('.nav-name')).toHaveAttribute('href', '/');
    });

    test('exists in French, and the toggle switches to the English page', async ({ page }) => {
        await page.goto(`/fr/projects/${video.id}.html`);
        await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
        await expect(page.locator('#project-desc')).toHaveText(video.description.fr);
        await expect(page.locator('#project-back')).toHaveAttribute('href', '/fr/#work');

        await page.locator('.nav-lang [data-lang="en"]').click();
        await expect(page).toHaveURL(new RegExp(`/projects/${video.id}\\.html$`));
        await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    });
});

test.describe('without JavaScript', () => {
    test.use({ javaScriptEnabled: false });

    test('every gallery picture shows, one under the other, and no control that needs the script', async ({ page }) => {
        await page.goto(`/projects/${gallery.id}.html`);
        const images = page.locator('#project-media .gallery img');
        await expect(images).toHaveCount(pictures);
        for (const img of await images.all()) {
            await expect(img).toBeVisible();
            await expect(img).not.toHaveAttribute('aria-hidden', 'true');
        }
        const tops = await images.evaluateAll((all) => all.map((img) => img.getBoundingClientRect().top));
        tops.slice(1).forEach((top, i) => expect(top).toBeGreaterThan(tops[i]!));
        for (const control of await page.locator('.gallery-btn, .gallery-dots, .gallery-count, .nav-themes').all())
            await expect(control).toBeHidden();
    });
});

test.describe('from the home page', () => {
    test('project links open the page in the current language', async ({ page }) => {
        for (const [home, prefix] of [
            ['/', ''],
            ['/fr/', '/fr']
        ] as const) {
            await page.goto(home);
            await page.locator(`.feature[href$="/projects/${PROJECTS.find((p) => p.featured)!.id}.html"]`).click();
            await expect(page).toHaveURL(new RegExp(`${prefix}/projects/[\\w-]+\\.html$`));
            await expect(page.locator('h1')).toBeVisible();
        }
    });
});
