/**
 * schema.org JSON-LD for search engines (rendered into each page at build time).
 * Pure functions, no browser APIs, so Node can run them from the Vite plugins.
 */
import { SKILLS } from '../data/profile.ts';
import { projectPath, type ProjectEntry } from '../data/projects.ts';
import { OWNER, SITE } from './site.ts';
import { isoMonth } from './time.ts';
import { localizedPath, lookup, type Lang } from './translate.ts';

type JsonLd = Record<string, unknown>;

// Spellings people type in search engines. The displayed name stays OWNER.name.
const NAME_VARIANTS = [OWNER.alias, 'Nielsen Combe-Bracciale', 'Nielsen Combe Bracciale'];

/** CV labels that bundle or abbreviate, as the names search engines know them; other labels are already names. */
export const SKILL_ENTITIES: Record<string, string[]> = {
    'C/C++': ['C', 'C++'],
    'C#/.NET': ['C#', '.NET'],
    'LLMs (Ollama)': ['Large language models', 'Ollama'],
    'RL (PPO, DQN)': ['Reinforcement learning'],
    'MS Agent Framework': ['Microsoft Agent Framework']
};

const SKILL_NAMES = [
    ...new Set(SKILLS.flatMap((group) => group.items.flatMap((item) => SKILL_ENTITIES[item] ?? [item])))
];

/** The Person is one entity in both languages: its url and image never depend on the language. */
function person(lang: Lang): JsonLd {
    return {
        '@type': 'Person',
        '@id': `${SITE}/#person`,
        name: OWNER.name,
        alternateName: NAME_VARIANTS,
        url: SITE + '/',
        // The site has no photo of the owner: the square brand icon (public/apple-touch-icon.png) is his picture
        image: `${SITE}/apple-touch-icon.png`,
        jobTitle: lookup(lang, 'cv.hero.role'),
        knowsAbout: SKILL_NAMES,
        affiliation: { '@type': 'CollegeOrUniversity', name: OWNER.school },
        address: { '@type': 'PostalAddress', addressLocality: OWNER.city, addressCountry: OWNER.country },
        sameAs: [OWNER.github, OWNER.linkedin]
    };
}

/** Home page: a profile page about the owner. */
export function profilePage(lang: Lang, now = new Date()): JsonLd {
    return {
        '@context': 'https://schema.org',
        '@type': 'ProfilePage',
        url: SITE + localizedPath('/', lang),
        inLanguage: lang,
        dateModified: isoMonth(now), // the month of the build: every build redraws the page from today's date
        // The site itself, so search engines can show "Nexlein" as its name
        isPartOf: {
            '@type': 'WebSite',
            '@id': `${SITE}/#website`,
            name: OWNER.alias,
            alternateName: OWNER.name,
            url: SITE + '/'
        },
        mainEntity: person(lang)
    };
}

export function cvPerson(lang: Lang): JsonLd {
    return { '@context': 'https://schema.org', ...person(lang) };
}

export function projectSource(project: ProjectEntry, lang: Lang, description: string, image: string): JsonLd {
    return {
        '@context': 'https://schema.org',
        '@type': 'SoftwareSourceCode',
        name: project.title,
        description,
        url: SITE + localizedPath(projectPath(project.id), lang),
        image,
        inLanguage: lang,
        dateCreated: project.date, // 'YYYY-MM', a valid partial ISO date
        keywords: project.tags.join(', '),
        ...(project.github ? { codeRepository: project.github } : {}),
        author: { '@id': `${SITE}/#person` }
    };
}

/** Home, then the project, in the page's language. */
export function projectBreadcrumbs(project: ProjectEntry, lang: Lang): JsonLd {
    return {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: [
            {
                '@type': 'ListItem',
                position: 1,
                name: lookup(lang, 'meta.breadcrumbHome'),
                item: SITE + localizedPath('/', lang)
            },
            {
                '@type': 'ListItem',
                position: 2,
                name: project.title,
                item: SITE + localizedPath(projectPath(project.id), lang)
            }
        ]
    };
}
