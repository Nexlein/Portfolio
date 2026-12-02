import { describe, expect, it } from 'vitest';
import { EPITECH_START } from '@/components/Charts/data';
import { phaseLabel } from '@/components/Charts/render';
import { SIMS } from '@/components/Hero/sims';
import { PERIODS } from '@/data/projects';
import { lookupIn } from '@/core/lang';
import { clientStrings, LANGS, lookup } from '@/core/translate';
import { en } from './en';
import { fr } from './fr';

const dictionaries = { en, fr };

function flatten(obj: object, prefix = '', out: Record<string, unknown> = {}): Record<string, unknown> {
    for (const [key, value] of Object.entries(obj)) {
        const path = prefix ? `${prefix}.${key}` : key;
        if (value && typeof value === 'object') flatten(value, path, out);
        else out[path] = value;
    }
    return out;
}

const flat = { en: flatten(en), fr: flatten(fr) };

// Every static data-i18n key used in the HTML pages and in TS templates.
const sources = {
    ...import.meta.glob<string>('../../*.html', { query: '?raw', import: 'default', eager: true }),
    ...import.meta.glob<string>(['../**/*.ts', '!../**/*.test.ts'], { query: '?raw', import: 'default', eager: true })
};
const usedKeys = new Set(
    Object.values(sources).flatMap((src) => [...src.matchAll(/data-i18n="([^"$]+)"/g)].map(([, key = '']) => key))
);

const slots = (text: unknown) => [...String(text).matchAll(/\{(\w+)\}/g)].map(([, name = '']) => name).toSorted();

describe('translation dictionaries', () => {
    it('en and fr define the same keys', () => {
        expect(new Set(Object.keys(flat.fr))).toEqual(new Set(Object.keys(flat.en)));
    });

    it.each(Object.keys(dictionaries))('%s has only non-empty string values', (lang) => {
        for (const [key, value] of Object.entries(flat[lang as keyof typeof flat])) {
            expect(typeof value, key).toBe('string');
            expect((value as string).trim(), key).not.toBe('');
        }
    });

    it.each(Object.keys(dictionaries))('%s writes plain text: no double quote, no entity', (lang) => {
        // Values go unescaped into attributes (aria-label="..."), and as text into titles, JSON-LD and images
        for (const [key, value] of Object.entries(flat[lang as keyof typeof flat])) {
            expect(value, key).not.toMatch(/"|&#?\w+;/);
        }
    });

    it('en and fr fill the same {slots}', () => {
        for (const [key, text] of Object.entries(flat.en)) expect(slots(flat.fr[key]), key).toEqual(slots(text));
    });

    it('embeds every key the browser asks for, in both languages', () => {
        const literal = Object.values(sources).flatMap((src) =>
            [...src.matchAll(/i18n\.t\(\s*'([^']+)'/g)].map(([, key = '']) => key)
        );
        expect(literal.length).toBeGreaterThan(5);
        const built = [
            ...PERIODS.map((p) => `home.work.periods.${p}`),
            ...SIMS.flatMap(({ id }) => [`home.hero.sims.${id}.name`, `home.hero.sims.${id}.hint`]),
            ...['title2', 'title2b', 'title2c'].map((k) => `home.hero.${k}`)
        ];
        for (const lang of LANGS) {
            const strings = clientStrings(lang); // what the page carries, not the whole dictionary
            for (const key of [...literal, ...built]) expect(lookupIn(strings, key), `${lang}: ${key}`).not.toBe(key);
        }
    });

    it.each(LANGS)('names the school years as the path chart does, in %s', (lang) => {
        const years = PERIODS.filter((p) => p.startsWith('Tek'));
        expect(years.length).toBeGreaterThan(0);
        for (const period of years) {
            const n = Number(period.slice(3));
            const label = phaseLabel(lang, n, Math.floor(EPITECH_START) + n - 1);
            expect(lookup(lang, `home.work.periods.${period}`)).toBe(label);
        }
    });

    it('finds data-i18n keys to check', () => {
        expect(usedKeys.size).toBeGreaterThan(30);
    });

    it.each([...usedKeys])('data-i18n key "%s" exists in both languages', (key) => {
        expect(flat.en).toHaveProperty([key]);
        expect(flat.fr).toHaveProperty([key]);
    });
});
