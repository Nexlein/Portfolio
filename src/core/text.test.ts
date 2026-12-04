// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { attr, clampWords, firstSentence, jsonBlock, keepsWhole, typeset, typesetTree } from './text';

describe('firstSentence', () => {
    it('keeps the first sentence and ends it with one full stop', () => {
        expect(firstSentence('A first one. A second one.')).toBe('A first one.');
        expect(firstSentence('Only one.')).toBe('Only one.');
        expect(firstSentence('No full stop')).toBe('No full stop.');
    });

    it('drops HTML tags', () => {
        expect(firstSentence('A <b>bold</b> start. Then more.')).toBe('A bold start.');
    });

    it('does not cut at a dot inside a word (C++ 17, v1.2)', () => {
        expect(firstSentence('Built with v1.2 of the engine. Next.')).toBe('Built with v1.2 of the engine.');
    });
});

describe('attr', () => {
    it('escapes quotes and tags but keeps entities', () => {
        expect(attr('a "quoted" <b> &amp; c')).toBe('a &quot;quoted&quot; &lt;b> &amp; c');
    });
});

describe('clampWords', () => {
    it('leaves a short text alone', () => {
        expect(clampWords('Short enough.', 20)).toBe('Short enough.');
    });

    it('cuts at the last whole word, within the limit', () => {
        expect(clampWords('One two three four', 10)).toBe('One two…');
    });

    it('keeps a word that ends right at the limit', () => {
        expect(clampWords('aaa bbb ccc', 7)).toBe('aaa bbb…');
        expect(clampWords('One, two three', 8)).toBe('One, two…');
    });

    it('drops the punctuation before the cut', () => {
        expect(clampWords('One, two three', 6)).toBe('One…');
        expect(clampWords('One two, three', 8)).toBe('One two…');
    });
});

describe('jsonBlock', () => {
    it('cannot close its script tag, and still parses back', () => {
        const block = jsonBlock({ text: '</script><script>alert(1)</script>' });
        expect(block).not.toContain('<');
        expect(JSON.parse(block)).toEqual({ text: '</script><script>alert(1)</script>' });
    });
});

describe('typeset', () => {
    it('in French, puts a non-breaking space before ; : ! ? % », after «, and inside numbers', () => {
        expect(typeset('fr', 'mémoire ; 1 406 tests (95 %) : « oui »')).toBe(
            'mémoire\u00a0; 1\u00a0406 tests (95\u00a0%)\u00a0: «\u00a0oui\u00a0»'
        );
        expect(typeset('fr', '1 234 567 requêtes')).toBe('1\u00a0234\u00a0567 requêtes');
    });

    it('keeps 191 ± 41 whole in every language', () => {
        expect(typeset('en', 'reward of 191 ± 41')).toBe('reward of 191\u00a0±\u00a041');
        expect(typeset('fr', 'moyenne de 191 ± 41')).toBe('moyenne de 191\u00a0±\u00a041');
    });

    it('leaves English spacing, years, scores and links alone', () => {
        expect(typeset('en', 'memory; 1 406 tests')).toBe('memory; 1 406 tests');
        for (const text of ['2025 - 2026', '(2025, 2026)', '835/990', '<a href="https://issanka.com">issanka.com</a>'])
            expect(typeset('fr', text)).toBe(text);
    });

    it('keeps a short date whole: month and year, day and month, in both languages', () => {
        expect(typeset('fr', 'depuis sept. 2026')).toBe('depuis sept.\u00a02026');
        expect(typeset('fr', 'sept. 2026 - févr. 2027')).toBe('sept.\u00a02026 - févr.\u00a02027');
        expect(typeset('fr', 'en ligne depuis le 9 octobre')).toBe('en ligne depuis le 9\u00a0octobre');
        expect(typeset('en', 'since Sep 2026')).toBe('since Sep\u00a02026');
        expect(typeset('en', 'live since 9 October')).toBe('live since 9\u00a0October');
    });

    it('leaves numbers and words that only look like dates alone', () => {
        for (const text of [
            '3 junior roles',
            'sept ans de code',
            'in 2026',
            'Marseille 2026',
            'mais 2026',
            '19 projects'
        ])
            expect(typeset('fr', text)).toBe(text);
    });

    it('never starts a line with a " · " separator', () => {
        expect(typeset('en', 'Intern at Issanka · since')).toBe('Intern at Issanka\u00a0· since');
    });
});

describe('keepsWhole', () => {
    it('keeps a hyphenated word whole when it is short, a part is short, or the hyphen is doubled (a name)', () => {
        for (const word of [
            'e-mail',
            'Écrivez-moi',
            '5-week',
            'COMBE--BRACCIALE',
            'end-to-end',
            '2024-25',
            'full-stack',
            '4000-series',
            'auto-hébergés'
        ])
            expect(keepsWhole(word), word).toBe(true);
    });

    it('lets a long compound of long parts break, and one too long for a phone', () => {
        for (const word of ['combe-bracciale', 'prompt-injection', 'Supercalifragilistic-ab-extraordinarily'])
            expect(keepsWhole(word), word).toBe(false);
    });
});

describe('typesetTree', () => {
    it('spaces the text of every element, templates included, and leaves code and attributes alone', () => {
        document.body.innerHTML = `<p title="a : b">En commun : <b>1 406</b> tests</p><template><span>96 %</span></template>
<script type="application/json">{"a":"b : c"}</script><style>a { b : c }</style>`;
        typesetTree(document.body, 'fr');
        expect(document.querySelector('p')!.outerHTML).toBe(
            '<p title="a : b">En commun\u00a0: <b>1\u00a0406</b> tests</p>'.replace(/\u00a0/g, '&nbsp;')
        );
        expect(document.querySelector('template')!.content.textContent).toBe('96\u00a0%');
        expect(document.querySelector('script')!.textContent).toBe('{"a":"b : c"}');
        expect(document.querySelector('style')!.textContent).toBe('a { b : c }');
    });

    it('wraps the words that must not break in span.nowrap, the text itself unchanged, once', () => {
        document.body.innerHTML =
            '<p>Le plus rapide : un e-mail. Écrivez-moi, <b>Nielsen COMBE--BRACCIALE</b>.</p><p>prompt-injection tests</p>';
        const text = document.body.textContent.replace(/ (?=:)/g, '\u00a0');
        typesetTree(document.body, 'fr');
        typesetTree(document.body, 'fr'); // the build's own pass, then a test's: nothing doubles
        expect([...document.querySelectorAll('.nowrap')].map((s) => s.textContent)).toEqual([
            'e-mail',
            'Écrivez-moi',
            'COMBE--BRACCIALE'
        ]);
        expect(document.querySelector('.nowrap .nowrap')).toBeNull();
        expect(document.body.textContent).toBe(text); // a copy and a search engine read what was written
    });

    it('lets an email address break after its "@" and nowhere else, its text unchanged', () => {
        document.body.innerHTML = '<p>Write to <a href="mailto:x">nielsen.combe-bracciale@epitech.eu</a> or me.</p>';
        typesetTree(document.body, 'en');
        typesetTree(document.body, 'en');
        expect(document.querySelector('a')!.innerHTML).toBe(
            '<span class="nowrap">nielsen.combe-bracciale@</span><wbr>epitech.eu'
        );
        expect(document.body.textContent).toBe('Write to nielsen.combe-bracciale@epitech.eu or me.');
    });

    it('leaves SVG text alone: it never wraps, and an HTML span in it would not be drawn', () => {
        document.body.innerHTML = '<svg><text>year 1 · 2024-25</text></svg>';
        typesetTree(document.body, 'en');
        expect(document.querySelector('text')!.innerHTML).toBe('year 1 · 2024-25');
    });
});
