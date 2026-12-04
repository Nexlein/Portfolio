import { describe, expect, it } from 'vitest';
import { SKILLS } from '@/data/profile';
import { PROJECTS } from '@/data/projects';
import { OWNER, SITE } from './site';
import { cvPerson, profilePage, projectBreadcrumbs, projectSource, SKILL_ENTITIES } from './structured-data';

/** Any real project. */
const PROJECT = PROJECTS[0]!;

describe('projectSource', () => {
    const image = 'https://example.test/og.jpg';

    it('names the repository only when the project has one', () => {
        const withRepo = projectSource({ ...PROJECT, github: 'https://github.com/x/y' }, 'en', 'd', image);
        expect(withRepo.codeRepository).toBe('https://github.com/x/y');
        const without = projectSource({ ...PROJECT, github: '' }, 'en', 'd', image);
        expect('codeRepository' in without).toBe(false);
    });

    it('keeps the language in the url and the keywords as one list', () => {
        const fr = projectSource(PROJECT, 'fr', 'd', image);
        expect(fr.url).toBe(`https://nexlein.vercel.app/fr/projects/${PROJECT.id}.html`);
        expect(fr.inLanguage).toBe('fr');
        expect(fr.keywords).toBe(PROJECT.tags.join(', '));
    });
});

describe('the structured data adds', () => {
    it('the month a project was started', () => {
        expect(projectSource(PROJECT, 'en', 'd', 'https://example.test/og.jpg').dateCreated).toBe(PROJECT.date);
    });

    it('the website to the home page, with the same id in both languages', () => {
        const [en, fr] = (['en', 'fr'] as const).map((lang) => profilePage(lang).isPartOf as Record<string, string>);
        expect(en).toMatchObject({ '@type': 'WebSite', name: 'Nexlein', url: 'https://nexlein.vercel.app/' });
        expect(fr?.['@id']).toBe(en?.['@id']);
    });
});

describe('the structured data adds (continued)', () => {
    it('the Person of the home page as the author of a project, the same in both languages', () => {
        for (const lang of ['en', 'fr'] as const)
            expect(projectSource(PROJECT, lang, 'd', 'https://example.test/og.jpg').author).toEqual({
                '@type': 'Person',
                '@id': (profilePage(lang).mainEntity as Record<string, unknown>)['@id'],
                name: OWNER.name,
                url: `${SITE}/`
            });
    });

    it('a trail of Home then the project, in the language of the page', () => {
        const items = (lang: 'en' | 'fr') =>
            (projectBreadcrumbs(PROJECT, lang).itemListElement as Record<string, unknown>[]).map((i) => [
                i.position,
                i.name,
                i.item
            ]);
        expect(items('en')).toEqual([
            [1, 'Home', `${SITE}/`],
            [2, PROJECT.title, `${SITE}/projects/${PROJECT.id}.html`]
        ]);
        expect(items('fr')).toEqual([
            [1, 'Accueil', `${SITE}/fr/`],
            [2, PROJECT.title, `${SITE}/fr/projects/${PROJECT.id}.html`]
        ]);
    });
});

describe('the Person block', () => {
    it('is one entity: the same id and url in both languages, and no stand-in picture', () => {
        const [en, fr] = (['en', 'fr'] as const).map((lang) => profilePage(lang).mainEntity as Record<string, unknown>);
        expect(en?.['@id']).toBeTruthy();
        expect(fr?.['@id']).toBe(en?.['@id']);
        expect(fr?.url).toBe(en?.url);
        expect(en?.url).toBe(`${SITE}/`);
        expect('image' in (en ?? {})).toBe(false);
        expect(cvPerson('fr').url).toBe(en?.url);
    });

    const people = (['en', 'fr'] as const).flatMap((lang) => [
        profilePage(lang).mainEntity as Record<string, unknown>,
        cvPerson(lang)
    ]);

    it('lists spelling variants as alternate names, never the displayed name', () => {
        for (const person of people) {
            const names = person.alternateName as string[];
            expect(names).toContain(OWNER.alias);
            expect(names).not.toContain(OWNER.name);
            expect(new Set(names).size).toBe(names.length);
            expect(person.name).toBe(OWNER.name);
        }
    });

    it('lists every skill once, in CV order, under the names search engines know', () => {
        const items = SKILLS.flatMap((group) => group.items.flatMap((item) => SKILL_ENTITIES[item] ?? [item]));
        for (const person of people) {
            const known = person.knowsAbout as string[];
            expect(known).toEqual([...new Set(items)]);
            expect(known).toEqual(expect.arrayContaining(['C++', 'Reinforcement learning', 'Kubernetes']));
            expect(known.filter((name) => name.includes('('))).toEqual([]); // no CV shorthand like "RL (PPO, DQN)"
        }
    });

    it('maps only labels the CV actually shows', () => {
        const labels = SKILLS.flatMap((group) => group.items);
        for (const label of Object.keys(SKILL_ENTITIES)) expect(labels).toContain(label);
    });
});
