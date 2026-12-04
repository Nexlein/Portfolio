// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { BLOCKS, renderContent } from './render';
import { CV_PROJECTS, EDUCATION, EXPERIENCES, SKILLS } from '@/data/profile';
import { OWNER, SITE } from '@/core/site';
import { LANGS, localizedPath, lookup } from '@/core/translate';
import { QR_CODE } from '../cv/blocks';

const templates = import.meta.glob<string>('../../../*.html', { query: '?raw', import: 'default', eager: true });
const used = new Set(
    Object.values(templates).flatMap((html) => [...html.matchAll(/data-render="([^"]+)"/g)].map((m) => m[1]))
);

function render(block: string, lang: (typeof LANGS)[number], path = '/') {
    document.body.innerHTML = `<div data-render="${block}"></div>`;
    renderContent(document, lang, path);
    return document.body.firstElementChild!;
}

describe('content blocks', () => {
    it('every block a template asks for exists, and every block is used', () => {
        expect(used).toEqual(new Set(Object.keys(BLOCKS)));
    });

    it('fails loudly on an unknown block instead of leaving a gap', () => {
        document.body.innerHTML = '<div data-render="nope"></div>';
        expect(() => renderContent(document, 'en')).toThrow(/Unknown data-render block "nope"/);
    });

    describe.each(LANGS)('in %s', (lang) => {
        it('renders every CV experience with its bullets', () => {
            const root = render('cv-experience', lang);
            expect(root.querySelectorAll(':scope > div')).toHaveLength(EXPERIENCES.length);
            expect(root.querySelectorAll('li')).toHaveLength(EXPERIENCES.flatMap((e) => e.highlights).length);
        });

        it('renders the CV contact links, with the real LinkedIn address as text', () => {
            const contact = render('cv-contact', lang);
            expect([...contact.querySelectorAll('a')].map((a) => a.getAttribute('href'))).toEqual([
                `mailto:${OWNER.email}`,
                `${SITE}${localizedPath('/', lang)}`,
                OWNER.github,
                OWNER.linkedin
            ]);
            expect(contact.textContent).toContain('linkedin.com/in/');
        });

        it('lists the certifications on their own, not among the studies', () => {
            expect(render('cv-certs', lang).textContent).toContain('Google Cloud');
            expect(render('cv-education', lang).textContent).not.toContain('Google Cloud');
        });

        it('links CV projects to their pages, in the same language, in both columns', () => {
            for (const group of CV_PROJECTS) {
                const links = [...render(`cv-projects-${group.id}`, lang).querySelectorAll('h3 a')].map((a) =>
                    a.getAttribute('href')
                );
                // A grouped entry (AI Racing & Blackjack AI) links both projects
                expect(links).toHaveLength(group.projects.reduce((n, e) => n + (e.also ? 2 : 1), 0));
                for (const href of links) expect(href).toContain(`${lang === 'fr' ? '/fr' : ''}/projects/`);
            }
        });

        it('keeps each skill whole and the dots with the skill before them', () => {
            const groups = [...render('cv-skills', lang).querySelectorAll('.cv-group p')];
            expect(groups).toHaveLength(SKILLS.length);
            groups.forEach((p, i) => {
                expect(p.querySelectorAll('.cv-skill')).toHaveLength(SKILLS[i]!.items.length); // one group per skill line
                expect(p.innerHTML).not.toMatch(/ · /);
            });
        });

        it('links the footer to the legal notice in its language', () => {
            const link = render('footer', lang).querySelector(`a[href="${localizedPath('/legal.html', lang)}"]`);
            expect(link?.textContent).toBe(lookup(lang, 'site.footer.legal'));
        });

        it('marks the links to the page itself, in the nav and the footer, as the current page', () => {
            const current = (block: string, path: string) =>
                [...render(block, lang, path).querySelectorAll('[aria-current="page"]')].map((a) =>
                    a.getAttribute('href')
                );
            const cv = localizedPath('/cv.html', lang);
            const legal = localizedPath('/legal.html', lang);
            expect(current('nav', '/cv.html')).toEqual([cv]);
            expect(current('footer', '/cv.html')).toEqual([cv]);
            expect(current('footer', '/legal.html')).toEqual([legal]);
            for (const path of ['/', '/legal.html', '/projects/zappy.html']) expect(current('nav', path)).toEqual([]);
            expect(current('footer', '/')).toEqual([]);
        });

        it('names the theme menu by its button, with no theme a Tab stop until the script knows the checked one', () => {
            const nav = render('nav', lang);
            const menu = nav.querySelector('[role="menu"]')!;
            expect(nav.querySelector(`#${menu.getAttribute('aria-labelledby')}`)).toBe(
                nav.querySelector('.nav-theme-btn')
            );
            for (const item of menu.querySelectorAll('[role="menuitemradio"]'))
                expect(item.getAttribute('tabindex')).toBe('-1');
        });

        it('renders the section menu as a disclosure of the section links', () => {
            const nav = render('nav', lang);
            const button = nav.querySelector('.nav-menu-btn')!;
            expect(button.getAttribute('aria-expanded')).toBe('false');
            expect(button.getAttribute('aria-label')).toBe(lookup(lang, 'site.nav.sections'));
            const panel = nav.querySelector(`#${button.getAttribute('aria-controls')}`)!;
            expect([...panel.querySelectorAll('a')].map((a) => a.dataset.section)).toEqual(['work', 'path', 'contact']);
        });

        it('prints the QR code to the home page in the CV language', () => {
            const img = render('cv-qr', lang).querySelector('img')!;
            expect(img.getAttribute('src')).toBe(QR_CODE[lang]);
            expect(img.getAttribute('alt')).toBe(lookup(lang, 'cv.controls.qr'));
        });

        it('marks the skill names of the charts as English', () => {
            const names = [...render('numbers', lang).querySelectorAll('.bars .name, .chips li:not(.more)')];
            expect(names.length).toBeGreaterThan(7);
            for (const name of names) expect(name.getAttribute('lang'), name.textContent).toBe('en');
        });

        it('renders skills and education', () => {
            expect(render('cv-skills', lang).querySelectorAll('h3')).toHaveLength(SKILLS.length);
            // Studies and certifications are two lists that together hold every entry
            const count = (block: string) => render(block, lang).querySelectorAll('h3').length;
            expect(count('cv-education') + count('cv-certs')).toBe(EDUCATION.length);
        });
    });
});
