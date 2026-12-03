import { test, expect } from './fixtures';
import { OPT_OUT_KEY } from '../src/core/analytics';
import { en } from '../src/i18n/en';
import { fr } from '../src/i18n/fr';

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

        test.describe('without JavaScript', () => {
            test.use({ javaScriptEnabled: false });

            test('shows the whole text and no switch: nothing is measured', async ({ page }) => {
                await page.goto(path);
                await expect(page.locator('h1')).toHaveText(words.title);
                await expect(page.locator('main h2')).toHaveText(
                    [words.publisher, words.hosting, words.audience, words.data, words.content].map((s) => s.title)
                );
                await expect(page.locator('main li')).toHaveCount(5);
                await expect(page.locator('#opt-out')).toBeHidden();
            });
        });
    });
