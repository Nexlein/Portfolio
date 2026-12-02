// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { attr, clampWords, firstSentence, jsonBlock, typeset, typesetTree } from './text';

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
});
