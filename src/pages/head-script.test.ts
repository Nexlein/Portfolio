// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HEAD_SCRIPT, sharedHead } from '../../vite-plugins/shared-head';
import { PAUSE_KEY } from '../ui/motion';

/** Run the inline head script as a page would, with a made-up address, and report where it sent the visitor. */
function run({
    path,
    lang = 'en',
    staticPage = false,
    search = '',
    hash = '',
    referrer = ''
}: {
    path: string;
    lang?: string;
    staticPage?: boolean;
    search?: string;
    hash?: string;
    referrer?: string;
}) {
    const root = document.documentElement;
    root.lang = lang;
    root.removeAttribute('data-static');
    if (staticPage) root.setAttribute('data-static', '');
    root.style.visibility = '';
    const replace = vi.fn();
    vi.stubGlobal('location', { origin: 'https://site.test', pathname: path, search, hash, replace });
    Object.defineProperty(document, 'referrer', { value: referrer, configurable: true });
    new Function(HEAD_SCRIPT)(); // oxlint-disable-line typescript/no-implied-eval -- runs it as the page would
    return { replace, hidden: root.style.visibility === 'hidden' };
}

/** The visitor's stored choices, and whether their system prefers light. `null`: the browser blocks storage. */
function visitor(stored: Record<string, string> | null, light = false) {
    vi.stubGlobal('localStorage', {
        getItem: (key: string) => {
            if (!stored) throw new DOMException('denied', 'SecurityError');
            return stored[key] ?? null;
        }
    });
    vi.stubGlobal('matchMedia', () => ({ matches: light }));
}

const theme = () => document.documentElement.getAttribute('data-theme');
const still = () => document.documentElement.classList.contains('still');

describe('the head script on every page', () => {
    beforeEach(() => vi.stubGlobal('navigator', { language: 'en-US' }));
    afterEach(() => vi.unstubAllGlobals());

    it('applies the stored theme', () => {
        visitor({ theme: 'daylight' });
        run({ path: '/' });
        expect(theme()).toBe('daylight');
    });

    it('ignores a stored theme that is not a theme name, and follows the system', () => {
        visitor({ theme: 'Bad Value!' }, true);
        run({ path: '/' });
        expect(theme()).toBe('daylight');
        visitor({ theme: 'Bad Value!' }, false);
        run({ path: '/' });
        expect(theme()).toBe('midnight');
    });

    it('still works when the browser blocks storage', () => {
        visitor(null, true);
        expect(() => run({ path: '/' })).not.toThrow();
        expect(theme()).toBe('daylight');
        expect(still()).toBe(false);
    });

    it('marks html.still before the first paint when the visitor paused animations, and only then', () => {
        document.documentElement.classList.remove('still');
        visitor({});
        run({ path: '/' });
        expect(still()).toBe(false);
        visitor({ [PAUSE_KEY]: '1' });
        run({ path: '/' });
        expect(still()).toBe(true);
        document.documentElement.classList.remove('still');
    });

    it('sends a first visit from a French browser to the same address in French', () => {
        vi.stubGlobal('navigator', { language: 'fr-FR' });
        visitor({});
        const { replace, hidden } = run({ path: '/cv.html', search: '?a=1', hash: '#x' });
        expect(replace).toHaveBeenCalledWith('/fr/cv.html?a=1#x');
        expect(hidden).toBe(true);
    });

    it('lets a French browser reach the English page from the site, even with storage blocked', () => {
        vi.stubGlobal('navigator', { language: 'fr-FR' });
        visitor(null);
        expect(run({ path: '/', referrer: 'https://site.test/fr/' }).replace).not.toHaveBeenCalled();
        expect(run({ path: '/', referrer: 'https://site.test.evil.example/' }).replace).toHaveBeenCalled();
    });

    it('is the script the plugin injects', () => {
        const inject = sharedHead().transformIndexHtml as unknown as (
            html: string,
            ctx: object
        ) => { tag: string; children?: string }[];
        expect(inject('', {}).find((tag) => tag.tag === 'script')?.children).toBe(HEAD_SCRIPT);
    });

    it('leaves a French browser alone once English was picked', () => {
        vi.stubGlobal('navigator', { language: 'fr-FR' });
        visitor({ lang: 'en' });
        expect(run({ path: '/cv.html' }).replace).not.toHaveBeenCalled();
    });

    it('sends any browser to the French page once French was picked, and still lets it reach the English one', () => {
        vi.stubGlobal('navigator', { language: 'en-US' });
        visitor({ lang: 'fr' });
        expect(run({ path: '/cv.html' }).replace).toHaveBeenCalledWith('/fr/cv.html');
        expect(run({ path: '/', referrer: 'https://site.test/fr/' }).replace).not.toHaveBeenCalled();
    });
});

describe('the head script on the 404 page', () => {
    beforeEach(() => vi.stubGlobal('navigator', { language: 'en-US' }));
    afterEach(() => vi.unstubAllGlobals());

    it('moves an unknown /fr/ address to the French 404 page, without showing the English one first', () => {
        for (const path of ['/fr/nope', '/fr/a/b/c', '/fr']) {
            const { replace, hidden } = run({ path, staticPage: true });
            expect(replace, path).toHaveBeenCalledWith('/fr/404.html');
            expect(hidden).toBe(true);
        }
    });

    it('leaves an unknown English address on the English 404 page', () => {
        for (const path of ['/nope', '/404.html', '/frozen', '/france/x']) {
            expect(run({ path, staticPage: true }).replace, path).not.toHaveBeenCalled();
        }
    });

    it('does not loop: the French 404 page itself stays put', () => {
        expect(run({ path: '/fr/404.html', lang: 'fr', staticPage: true }).replace).not.toHaveBeenCalled();
    });

    it('does not touch ordinary pages under /fr/', () => {
        expect(run({ path: '/fr/cv.html', lang: 'fr' }).replace).not.toHaveBeenCalled();
    });
});
