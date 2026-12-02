/**
 * Translation helpers for the build (vite-plugins/pages.ts, which pre-renders every page in every language) and for
 * tests. Browser code imports src/core/lang.ts and src/core/i18n.ts instead: this file carries every dictionary.
 * No side effects and no '@/' imports, so Node can load this file from vite.config.ts.
 */
import { en } from '../i18n/en.ts';
import { fr } from '../i18n/fr.ts';
import { fill, lookupIn, type Lang, type Slots } from './lang.ts';
import { typeset } from './text.ts';

export { DEFAULT_LANG, LANGS, langOfPath, localizedPath, type Lang, type Text } from './lang.ts';

const dictionaries: Record<Lang, typeof en> = { en, fr };

/** Look up a dotted key ('projectPage.back') and fill its {slots}. A missing key stops the build: no visitor reads one. */
export function lookup(lang: Lang, key: string, slots: Slots = {}): string {
    const text = lookupIn(dictionaries[lang], key);
    if (text === key) throw new Error(`No ${lang} text for "${key}"`);
    return fill(text, slots);
}

/** `lookup` under one part of the dictionary: `scoped('home')(lang, 'work.open')`. */
export const scoped = (prefix: string) => (lang: Lang, key: string, slots?: Slots) =>
    lookup(lang, `${prefix}.${key}`, slots);

/** The name of a project domain ('ai'). */
export const domainName = (lang: Lang, domain: string) => lookup(lang, `home.domains.${domain}`);

/**
 * The strings the home page's scripts write at runtime (toasts, labels, the map's cards), in one language: only the
 * parts they read, embedded in the page as JSON so the browser never downloads both dictionaries.
 * src/i18n/dictionaries.test.ts checks that every key a script asks for is in here.
 */
export function clientStrings(lang: Lang) {
    const { hero, work, contact } = dictionaries[lang].home;
    return typesetStrings(lang, { home: { hero, work, contact: { copied: contact.copied } } });
}

/** `typeset` on every string of a tree: scripts write these after the build has spaced the page. */
function typesetStrings<T>(lang: Lang, value: T): T {
    if (typeof value === 'string') return typeset(lang, value) as T;
    if (Array.isArray(value)) return value.map((v: unknown) => typesetStrings(lang, v)) as T;
    if (value && typeof value === 'object')
        return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, typesetStrings(lang, v)])) as T;
    return value;
}

/** Fill every [data-i18n] element under `root` with its translation. */
export function translateTree(root: ParentNode, lang: Lang): void {
    root.querySelectorAll<HTMLElement>('[data-i18n]').forEach((el) => {
        const key = el.getAttribute('data-i18n');
        if (key) el.innerHTML = lookup(lang, key);
    });
}
