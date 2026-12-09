import { test, expect } from './fixtures';
import { OPT_OUT_KEY } from '../src/core/analytics';
import { en } from '../src/i18n/en';
import { fr } from '../src/i18n/fr';

// The footer of every page links to the legal notice in the page's language
for (const [prefix, name] of [
    ['', en.site.footer.legal],
    ['/fr', fr.site.footer.legal]
] as const)
    test(`${prefix || '/'} pages link to the legal notice from their footer`, async ({ page }) => {
        for (const path of ['/', '/projects/zappy.html', '/cv.html', '/404.html']) {
            await page.goto(prefix + path);
            const link = page.locator('footer').getByRole('link', { name, exact: true });
            await expect(link, path).toBeVisible();
            await expect(link, path).toHaveAttribute('href', `${prefix}/legal.html`);
        }
        await page.locator('footer').getByRole('link', { name, exact: true }).click();
        await expect(page).toHaveURL(new RegExp(`${prefix}/legal\\.html$`));
    });

for (const [path, words] of [
    ['/legal.html', en.legal],
    ['/fr/legal.html', fr.legal]
] as const)
    test.describe(path, () => {
        test('stops and resumes the audience measurement, and remembers the choice', async ({ page }) => {
            await page.goto(path);
            const button = page.locator('#opt-out-toggle');
            const status = page.getByRole('status');
            await expect(button).toHaveText(words.optOut.stop);
            await expect(status).toHaveText('');
            expect(await page.evaluate((key) => localStorage.getItem(key), OPT_OUT_KEY)).toBeNull();

            await button.click();
            await expect(button).toHaveText(words.optOut.resume);
            await expect(status).toHaveText(words.optOut.stopped);
            expect(await page.evaluate((key) => localStorage.getItem(key), OPT_OUT_KEY)).toBe('1');

            await page.reload();
            await expect(button).toHaveText(words.optOut.resume);
            await expect(status).toHaveText(words.optOut.stopped);

            await button.click();
            await expect(button).toHaveText(words.optOut.stop);
            await expect(status).toHaveText('');
            await page.reload();
            await expect(button).toHaveText(words.optOut.stop);
            expect(await page.evaluate((key) => localStorage.getItem(key), OPT_OUT_KEY)).toBeNull();
        });

        test('lands on the Asciarium section below the nav, with its site and the CNIL linked', async ({ page }) => {
            await page.goto(`${path}#asciarium`);
            const section = page.locator('#asciarium');
            const heading = section.getByRole('heading', { level: 2, name: words.asciarium.title });
            await expect(heading).toBeInViewport();
            const nav = (await page.locator('#nav').boundingBox())!; // the sticky bar
            expect((await heading.boundingBox())!.y).toBeGreaterThanOrEqual(nav.y + nav.height);

            const site = section.getByRole('link', { name: 'asciarium.nexlein.dev' });
            const home = path.startsWith('/fr/')
                ? 'https://asciarium.nexlein.dev/fr/'
                : 'https://asciarium.nexlein.dev/';
            await expect(site).toHaveAttribute('href', home);
            await expect(section.getByRole('link', { name: 'cnil.fr' })).toHaveAttribute(
                'href',
                'https://www.cnil.fr/'
            );
        });

        test.describe('without JavaScript', () => {
            test.use({ javaScriptEnabled: false });

            test('shows the whole text and no switch: nothing is measured', async ({ page }) => {
                await page.goto(path);
                await expect(page.locator('h1')).toHaveText(words.title);
                await expect(page.locator('main h2')).toHaveText(
                    [words.publisher, words.hosting, words.audience, words.data, words.asciarium, words.content].map(
                        (s) => s.title
                    )
                );
                await expect(page.locator('main li')).toHaveCount(14);
                await expect(page.locator('#opt-out')).toBeHidden();
            });
        });
    });
