/**
 * Legal page blocks, rendered at build time in every language (src/pages/content/render.ts calls them for the
 * matching data-render names): the paragraphs that hold a link. The rest of the text is data-i18n in legal.html.
 * Relative imports only: rendered from Node.
 */
import { OWNER } from '../../core/site.ts';
import { scoped, type Lang } from '../../core/translate.ts';

const t = scoped('legal');

const link = (href: string, text: string) => `<a href="${href}">${text}</a>`;

export const publisher = (lang: Lang) =>
    t(lang, 'publisher.text', { email: link(`mailto:${OWNER.email}`, OWNER.email) });

export const hosting = (lang: Lang) =>
    t(lang, 'hosting.text', { contact: link('https://vercel.com/contact', 'vercel.com/contact') });

export const rights = (lang: Lang) => t(lang, 'audience.rights', { cnil: link('https://www.cnil.fr/', 'cnil.fr') });

/** Asciarium's own legal page in each language: its French pages live under /fr/, like this site's. */
const ASCIARIUM_LEGAL: Record<Lang, string> = {
    en: 'https://asciarium.nexlein.dev/legal.html',
    fr: 'https://asciarium.nexlein.dev/fr/legal.html'
};

export const asciarium = (lang: Lang) =>
    t(lang, 'asciarium.text', { page: link(ASCIARIUM_LEGAL[lang], t(lang, 'asciarium.page')) });
