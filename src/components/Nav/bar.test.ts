// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { paintBar, THEME_COLORS } from './themes';

const colours = () => [...document.head.querySelectorAll('meta')].map((m) => m.getAttribute('content'));

const page = () => {
    document.head.innerHTML =
        '<meta name="theme-color" content="#111111" media="(prefers-color-scheme: dark)">' +
        '<meta name="theme-color" content="#eeeeee" media="(prefers-color-scheme: light)">';
    return colours();
};

describe('paintBar', () => {
    it('sets a chosen theme in every theme-color meta', () => {
        page();
        paintBar('daylight');
        expect(colours()).toEqual(Array(2).fill(THEME_COLORS.daylight));
    });

    it('leaves the metas alone with no choice or an unknown one', () => {
        const before = page();
        for (const choice of [null, '', 'neon', 'toString', '__proto__']) paintBar(choice);
        expect(colours()).toEqual(before);
    });
});
