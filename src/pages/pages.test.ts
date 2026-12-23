// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { NOT_FOUND, outputFile, PAGES, renderPage, sitemap, type PageSpec } from '../../vite-plugins/pages';
import { HEAD_SCRIPT, sharedHead } from '../../vite-plugins/shared-head';
import { PROJECTS, projectImage } from '@/data/projects';
import { neighbours } from '@/components/NeuralMap/graph';
import { OWNER, SITE } from '@/core/site';
import { LANGS, localizedPath, lookup, type Lang } from '@/core/translate';
import { stripTags, typesetTree } from '@/core/text';
import { QR_CODE } from './cv/blocks';
import { sharedSkills } from './project/render';

/** Every element matching `selector`, in the document and in its templates' content (the map board), which it hides. */
const queryAll = (doc: Document, selector: string) => [
    ...doc.querySelectorAll(selector),
    ...[...doc.querySelectorAll('template')].flatMap((t) => Array.from(t.content.querySelectorAll(selector)))
];

const sources = import.meta.glob<string>('../../*.html', { query: '?raw', import: 'default', eager: true });
const publicFiles = new Set(
    Object.keys(import.meta.glob('../../public/**/*')).map((p) => p.replace('../../public', ''))
);

function render(page: PageSpec, lang: Lang): Document {
    // The real build renders Vite's output, which already contains the injected redirect script
    const template = sources[`../../${page.template}`];
    if (template === undefined) throw new Error(`No template ${page.template}`);
    const html = template.replace('</head>', `<script>${HEAD_SCRIPT}</script></head>`);
    return new DOMParser().parseFromString(renderPage(html, page, lang), 'text/html');
}

const meta = (doc: Document, attr: string, name: string) =>
    doc.querySelector(`meta[${attr}="${name}"]`)?.getAttribute('content');

describe.each(PAGES.map((p) => [p.path, p] as const))('%s', (_path, page) => {
    describe.each(LANGS)('in %s', (lang) => {
        const doc = render(page, lang);
        const url = SITE + localizedPath(page.path, lang);

        it('sets <html lang> and translates every [data-i18n] element', () => {
            expect(doc.documentElement.lang).toBe(lang);
            const expected = doc.createElement('div'); // serialize the dictionary text the same way (& -> &amp;)
            for (const el of doc.querySelectorAll('[data-i18n]')) {
                expected.innerHTML = lookup(lang, el.getAttribute('data-i18n')!);
                typesetTree(expected, lang);
                expect(el.innerHTML, el.getAttribute('data-i18n')!).toBe(expected.innerHTML);
            }
        });

        it('keeps signs and numbers with the word before them (French spacing, 191 ± 41)', () => {
            const body = doc.body.cloneNode(true) as HTMLElement;
            body.querySelectorAll('script, style').forEach((el) => el.remove());
            const text = stripTags(body.innerHTML); // the ranges in <template>s too, without attributes
            expect(text).not.toMatch(/ ± /);
            if (lang === 'fr') expect(text).not.toMatch(/ [;:!?%»]|« |\d \d{3}\b/);
        });

        it('keeps words whole on screen only: the head and the JSON-LD read as written, the name included', () => {
            expect(doc.head.querySelector('.nowrap')).toBeNull();
            for (const block of doc.querySelectorAll('script[type="application/ld+json"]'))
                expect(block.textContent).not.toMatch(/nowrap/);
            // Spans, never invisible or look-alike characters: a copy and a search give the words as written
            expect(doc.documentElement.innerHTML).not.toMatch(/[\u2011\u2060]/);
            if (doc.body.textContent.includes('COMBE')) expect(doc.body.textContent).toContain(OWNER.name);
        });

        it('has one h1', () => {
            expect(doc.querySelectorAll('h1')).toHaveLength(1);
        });

        it('leaves no {slot} unfilled in what visitors read', () => {
            const html = doc.documentElement.cloneNode(true) as HTMLElement;
            html.querySelectorAll('script, template').forEach((el) => el.remove());
            expect(html.outerHTML).not.toMatch(/\{\w+\}/);
        });

        it('has a localized title, a real description and matching social tags', () => {
            expect(doc.title).toBe(page.title(lang));
            const description = meta(doc, 'name', 'description')!;
            expect(description.length).toBeGreaterThan(50);
            expect(description.length).toBeLessThanOrEqual(160); // what a search result shows
            expect(description).toBe(page.description(lang));
            expect(meta(doc, 'property', 'og:title')).toBe(doc.title);
            expect(meta(doc, 'property', 'og:description')).toBe(description);
            expect(meta(doc, 'property', 'og:url')).toBe(url);
            expect(meta(doc, 'property', 'og:locale')).toBe(lang === 'fr' ? 'fr_FR' : 'en_US');
            expect(meta(doc, 'name', 'twitter:card')).toBe('summary_large_image');
            expect(meta(doc, 'property', 'og:type')).toBe(page.template === 'project.html' ? 'article' : 'website');
            expect(meta(doc, 'property', 'og:site_name')).toBe(OWNER.alias);
        });

        it('points og:image at a 1200x630 file that exists', () => {
            expect(meta(doc, 'property', 'og:image:width')).toBe('1200');
            expect(meta(doc, 'property', 'og:image:height')).toBe('630');
            const image = meta(doc, 'property', 'og:image')!;
            expect(image.startsWith(SITE)).toBe(true);
            expect(publicFiles, `${image} (npm run media, or media:brand for og-image)`).toContain(
                new URL(image).pathname
            );
        });

        it('uses the social image of its language', () => {
            const image = meta(doc, 'property', 'og:image')!;
            expect(image).toBe(
                page.template === 'project.html'
                    ? `${SITE}${projectImage(page.path.split('/').pop()!.replace('.html', ''))}`
                    : `${SITE}/og-image${lang === 'fr' ? '-fr' : ''}.png`
            );
        });

        it('points canonical at itself and lists every language as an alternate', () => {
            expect(doc.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe(url);
            const alternates = Object.fromEntries(
                [...doc.querySelectorAll('link[rel="alternate"][hreflang]')].map((l) => [
                    l.getAttribute('hreflang'),
                    l.getAttribute('href')
                ])
            );
            expect(alternates).toEqual({
                en: SITE + page.path,
                fr: SITE + localizedPath(page.path, 'fr'),
                'x-default': SITE + page.path
            });
        });

        it('keeps the only executable inline script byte-identical (its CSP hash must match)', () => {
            // Data blocks (JSON-LD, the strings and chart data scripts read) are never executed
            const scripts = [...doc.querySelectorAll('script:not([src]):not([type^="application/"])')];
            expect(scripts.map((s) => s.textContent)).toEqual([HEAD_SCRIPT]);
        });

        it('keeps the strict CSP: no inline style and no event handler, in templates too', () => {
            expect(queryAll(doc, '[style]').map((el) => el.outerHTML.slice(0, 80))).toEqual([]);
            const handlers = queryAll(doc, '*').flatMap((el) =>
                el
                    .getAttributeNames()
                    .filter((n) => n.startsWith('on'))
                    .map((n) => `${el.localName}[${n}]`)
            );
            expect(handlers).toEqual([]);
        });

        if (page.jsonLd)
            it('embeds valid JSON-LD', () => {
                const blocks = [...doc.querySelectorAll('script[type="application/ld+json"]')].map((block) =>
                    JSON.parse(block.textContent)
                );
                for (const data of blocks) expect(data['@context']).toBe('https://schema.org');
                expect(blocks).toEqual(JSON.parse(JSON.stringify([page.jsonLd!(lang)].flat())));
            });
    });
});

describe('shared head', () => {
    it('links icons that exist: the ico browsers ask for, a 48 multiple for Google, 192 for Android', () => {
        const hook = sharedHead().transformIndexHtml as (
            html: string,
            ctx: object
        ) => { tag: string; attrs?: Record<string, string> }[];
        const links = hook('', {}).filter((t) => t.tag === 'link' && /icon/.test(t.attrs?.rel ?? ''));
        expect(links.map((l) => [l.attrs!.rel, l.attrs!.sizes ?? null, l.attrs!.href])).toEqual([
            ['icon', '32x32 48x48', '/favicon.ico'],
            ['icon', '32x32', '/favicon.png'],
            ['icon', '48x48', '/icon-48.png'],
            ['icon', '192x192', '/icon-192.png'],
            ['apple-touch-icon', null, '/apple-touch-icon.png']
        ]);
        for (const { attrs } of links) expect(publicFiles, attrs!.href).toContain(attrs!.href);
    });
});

describe('home title', () => {
    it.each(LANGS)(
        'keeps only the wording shown as the h1 text in %s (the others take room from attributes)',
        (lang) => {
            const home = PAGES.find((p) => p.path === '/')!;
            const text = render(home, lang).querySelector('h1')?.textContent ?? '';
            expect(text).not.toContain(lookup(lang, 'home.hero.title2b'));
            expect(text).not.toContain(lookup(lang, 'home.hero.title2c'));
        }
    );
});

describe('project pages', () => {
    it('exist for every project', () => {
        expect(PAGES.filter((p) => p.template === 'project.html').map((p) => p.path)).toEqual(
            PROJECTS.map((p) => `/projects/${p.id}.html`)
        );
    });

    describe.each(PROJECTS.map((p) => [p.id, p] as const))('%s', (id, project) => {
        const page = PAGES.find((p) => p.path === `/projects/${id}.html`)!;

        it.each(LANGS)('renders its content in %s', (lang) => {
            const doc = render(page, lang);
            expect(doc.getElementById('project-title')!.textContent).toBe(project.title);
            expect(doc.querySelectorAll('#project-specs .project-tag')).toHaveLength(project.tags.length);
            expect(doc.querySelector('#nav')).not.toBeNull();
            expect(doc.querySelector('#project-media video, #project-media img')).not.toBeNull();
            expect(doc.getElementById('project-back')!.getAttribute('href')).toBe(`${localizedPath('/', lang)}#work`);
            // The running site first, when there is one; no link without an address
            const links = [...doc.querySelectorAll('.project-links a')].map((a) => a.getAttribute('href'));
            expect(links).toEqual([project.site, project.github].filter(Boolean));
            // Skill names stay English on a French page, like the tags: the skills shared with each neighbour
            const shared = neighbours(project, PROJECTS).map(({ q }) => sharedSkills(project, q).join(', '));
            const marked = [...doc.querySelectorAll('#project-related .related-why [lang="en"]')];
            expect(marked.map((el) => el.textContent)).toEqual(shared.filter(Boolean));
        });

        it.each(LANGS)('links to its three nearest projects in %s, never to itself', (lang) => {
            const links = [...render(page, lang).querySelectorAll('#project-related a')].map((a) =>
                a.getAttribute('href')
            );
            expect(links).toHaveLength(3);
            expect(new Set(links).size).toBe(3);
            expect(links).not.toContain(localizedPath(`/projects/${id}.html`, lang));
            for (const href of links)
                expect(href).toMatch(new RegExp(`^${lang === 'fr' ? '/fr' : ''}/projects/[\\w-]+\\.html$`));
        });

        it.each(LANGS)('adds a breadcrumb trail, Home then the project, in %s', (lang) => {
            const blocks = [...render(page, lang).querySelectorAll('script[type="application/ld+json"]')].map((b) =>
                JSON.parse(b.textContent)
            );
            const trail = blocks.find((b) => b['@type'] === 'BreadcrumbList');
            expect(trail.itemListElement.map((i: Record<string, unknown>) => [i.position, i.item])).toEqual([
                [1, SITE + localizedPath('/', lang)],
                [2, SITE + localizedPath(`/projects/${id}.html`, lang)]
            ]);
        });

        it('uses SoftwareSourceCode structured data pointing at the repository', () => {
            const data = [page.jsonLd!('en')].flat()[0] as Record<string, unknown>;
            expect(data['@type']).toBe('SoftwareSourceCode');
            if (project.github) expect(data.codeRepository).toBe(project.github);
        });
    });
});

describe('sitemap', () => {
    const xml = sitemap();

    it('lists every page in every language, once', () => {
        const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
        const expected = PAGES.flatMap((p) => LANGS.map((l) => SITE + localizedPath(p.path, l)));
        expect(locs).toEqual(expected);
    });

    it('declares hreflang alternates for each URL', () => {
        expect(xml.match(/<xhtml:link /g)).toHaveLength(PAGES.length * LANGS.length * (LANGS.length + 1));
        expect(xml).toContain(`hreflang="fr" href="${SITE}/fr/projects/zappy.html"`);
    });
});

describe('outputFile', () => {
    it.each([
        ['/', 'index.html'],
        ['/fr/', 'fr/index.html'],
        ['/cv.html', 'cv.html'],
        ['/fr/projects/zappy.html', 'fr/projects/zappy.html']
    ])('%s -> %s', (path, file) => {
        expect(outputFile(path)).toBe(file);
    });
});

describe('404 page', () => {
    it.each(LANGS)('is a noindex page that stays out of the sitemap and keeps its language in %s', (lang) => {
        const doc = render(NOT_FOUND, lang);
        expect(doc.documentElement.lang).toBe(lang);
        expect(doc.documentElement.hasAttribute('data-static')).toBe(true); // the head script must not redirect it
        expect(doc.querySelector('meta[name="robots"]')?.getAttribute('content')).toBe('noindex');
        expect(doc.querySelector('link[rel="canonical"]')).toBeNull();
        expect(doc.querySelectorAll('link[rel="alternate"][hreflang]')).toHaveLength(0);
        expect(doc.getElementById('nf-home')!.getAttribute('href')).toBe(localizedPath('/', lang));
        expect(doc.getElementById('nf-work')!.getAttribute('href')).toBe(`${localizedPath('/', lang)}#work`);
        expect(doc.title).toBe(lookup(lang, 'meta.notFound.title'));
        expect(sitemap()).not.toContain(localizedPath(NOT_FOUND.path, lang));
    });
});

describe('the CV page', () => {
    it.each(LANGS)(
        'in %s, names the role in its title (search results, the PDF title) and prints a QR code that exists',
        (lang) => {
            expect(lookup(lang, 'meta.cv.title')).toContain(lookup(lang, 'cv.hero.role'));
            expect(publicFiles).toContain(QR_CODE[lang]);
        }
    );
});

describe('the legal page', () => {
    const page = PAGES.find((p) => p.path === '/legal.html')!;

    it.each(LANGS)('in %s, names its publisher and links his email, host, regulator and Asciarium', (lang) => {
        const doc = render(page, lang);
        expect(doc.querySelector('h1')!.textContent).toBe(lookup(lang, 'legal.title'));
        expect(doc.querySelectorAll('#main h2')).toHaveLength(6);
        expect(doc.querySelectorAll('#main li')).toHaveLength(15);
        expect(doc.querySelectorAll('#asciarium li')).toHaveLength(10);
        const links = [...doc.querySelectorAll('#main p a')].map((a) => [a.getAttribute('href'), a.textContent]);
        expect(links).toEqual([
            [`mailto:${OWNER.email}`, OWNER.email],
            ['https://vercel.com/contact', 'vercel.com/contact'],
            ['https://www.cnil.fr/', 'cnil.fr'],
            [
                lang === 'fr' ? 'https://asciarium.nexlein.dev/fr/' : 'https://asciarium.nexlein.dev/',
                'asciarium.nexlein.dev'
            ],
            ['https://www.cnil.fr/', 'cnil.fr']
        ]);
    });

    it.each(LANGS)('in %s, keeps the measurement switch out of sight until its script runs', (lang) => {
        const doc = render(page, lang);
        const box = doc.getElementById('opt-out')!;
        expect(box.hidden).toBe(true); // without JavaScript nothing is measured: nothing to refuse
        expect(doc.getElementById('opt-out-status')!.getAttribute('role')).toBe('status');
        for (const id of ['stop', 'resume', 'stopped']) {
            const words = doc.getElementById(`opt-out-${id}`)!;
            expect(words.hidden, id).toBe(true);
            expect(words.textContent, id).not.toBe('');
        }
    });
});

describe('templates', () => {
    it.each(Object.keys(sources))('%s leaves [data-i18n] elements empty: the build writes their text', (file) => {
        const doc = new DOMParser().parseFromString(sources[file]!, 'text/html'); // one of its own keys
        const filled = [...doc.querySelectorAll('[data-i18n]')].filter((el) => el.innerHTML !== '');
        expect(filled.map((el) => el.getAttribute('data-i18n'))).toEqual([]);
    });
});
