import { readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import vercel from '../../vercel.json';
import { HEAD_SCRIPT } from '../../vite-plugins/shared-head';
import { SITE } from '../core/site';
import { PROJECTS } from '../data/projects';

const siteHeaders = Object.fromEntries(
    vercel.headers.find((rule) => rule.source === '/(.*)')!.headers.map((h) => [h.key, h.value])
);

const csp = Object.fromEntries(
    (siteHeaders['Content-Security-Policy'] ?? '').split(';').map((directive) => {
        const [name, ...values] = directive.trim().split(/\s+/);
        return [name, values];
    })
);

async function sha256(text: string): Promise<string> {
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return `'sha256-${btoa(String.fromCharCode(...new Uint8Array(digest)))}'`;
}

describe('Content-Security-Policy', () => {
    it('allows the inline head script (theme, motion, language) by hash, and nothing else inline', async () => {
        expect(csp['script-src']).toEqual(["'self'", await sha256(HEAD_SCRIPT)]);
        expect(csp['style-src']).toEqual(["'self'"]);
    });

    it('never allows unsafe-inline or unsafe-eval', () => {
        expect(siteHeaders['Content-Security-Policy']).not.toMatch(/unsafe-(inline|eval)/);
    });

    it('locks every fetch to our own origin', () => {
        for (const directive of ['default-src', 'img-src', 'media-src', 'font-src', 'connect-src']) {
            expect(csp[directive], directive).toEqual(["'self'"]);
        }
        expect(csp['object-src']).toEqual(["'none'"]);
        expect(csp['frame-src']).toEqual(["'none'"]);
        expect(csp['frame-ancestors']).toEqual(["'none'"]); // nothing frames the site, not even itself
    });
});

describe('security headers', () => {
    it.each([
        ['X-Content-Type-Options', 'nosniff'],
        ['X-Frame-Options', 'DENY'],
        ['Referrer-Policy', 'strict-origin-when-cross-origin']
    ])('sends %s: %s', (key, value) => {
        expect(siteHeaders[key]).toBe(value);
    });
});

describe('HTML pages', () => {
    const pages = import.meta.glob<string>('../../*.html', { query: '?raw', import: 'default', eager: true });

    it.each(Object.keys(pages))('%s has no inline style attributes or inline scripts (CSP blocks them)', (file) => {
        const html = pages[file];
        expect(html).not.toMatch(/\sstyle="/);
        expect(html).not.toMatch(/<script(?![^>]*\ssrc=)[^>]*>/);
        expect(html).not.toMatch(/\son[a-z]+="/); // inline event handlers
    });
});

describe('old host', () => {
    // Search Console's verification file for the old property: Google follows no redirect to another domain to read it
    const verification = readdirSync(new URL('../../public', import.meta.url)).filter((f) =>
        /^google\w+\.html$/.test(f)
    );

    // `/:path*` misses `/` and `/fr/` (a path that ends in a slash) on Vercel: the regex group takes every path
    it('nexlein.vercel.app moves for good to SITE, every path kept but the verification file, before any other redirect runs', () => {
        expect(verification).toHaveLength(1);
        expect(vercel.redirects[0]).toEqual({
            source: `/:path((?!${verification[0]!.replaceAll('.', '\\.')}$).*)`,
            has: [{ type: 'host', value: 'nexlein\\.vercel\\.app' }],
            destination: `${SITE}/:path`,
            permanent: true
        });
    });
});

describe('retired project pages', () => {
    it('redirect no project that still exists', () => {
        const retired = vercel.redirects.flatMap((r) => /:id\(([^)]+)\)/.exec(r.source)?.[1]?.split('|') ?? []);
        expect(retired.length).toBeGreaterThan(0);
        for (const { id } of PROJECTS) expect(retired).not.toContain(id);
    });
});

describe('CV PDF redirects', () => {
    const release = 'https://github.com/Nexlein/Portfolio/releases/download/cv/';
    const redirects = Object.fromEntries(vercel.redirects.map((r) => [r.source, r.destination]));

    it.each([
        ['/cv.pdf', 'Nielsen-Combe-Bracciale-CV-EN.pdf'],
        ['/fr/cv.pdf', 'Nielsen-Combe-Bracciale-CV-FR.pdf']
    ])('%s points at %s in the rolling cv release (published by CI)', (source, file) => {
        expect(redirects[source]).toBe(release + file);
    });

    it('the redirects are temporary, so the target can change without browsers caching it', () => {
        for (const r of vercel.redirects.filter((rule) => rule.source.endsWith('cv.pdf')))
            expect(r.permanent).toBe(false);
    });
});

describe('retired pages', () => {
    const redirects = Object.fromEntries(vercel.redirects.map((r) => [r.source, r]));

    it.each([
        ['/availability.html', '/#contact'],
        ['/fr/availability.html', '/fr/#contact']
    ])('%s moves for good to %s', (source, destination) => {
        expect(redirects[source]).toMatchObject({ destination, permanent: true });
    });
});

describe('the French home', () => {
    it('/fr moves for good to /fr/, the canonical URL, and /fr/ itself is never redirected', () => {
        const sources = vercel.redirects.map((r) => r.source);
        expect(vercel.redirects.find((r) => r.source === '/fr')).toMatchObject({
            destination: '/fr/',
            permanent: true
        });
        expect(sources).not.toContain('/fr/'); // no loop with the trailing slash
        expect('trailingSlash' in vercel).toBe(false); // an exact match: Vercel adds no slash of its own
    });
});
