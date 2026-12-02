import type { Lang } from './lang.ts';

/** A text without its HTML tags. */
export const stripTags = (text: string) => text.replace(/<[^>]+>/g, '');

/** First sentence of a text, without HTML tags, ending in one full stop ("A. B." gives "A."). Node-safe (relative imports only). */
export function firstSentence(text: string): string {
    const [first = ''] = text.split('. ');
    return `${stripTags(first).replace(/\.$/, '')}.`;
}

/**
 * A text cut at the last whole word within `max` characters: what a search result shows without cutting it itself.
 * One character more is read, so a word that ends right at the limit is kept.
 */
export function clampWords(text: string, max = 155): string {
    return text.length <= max ? text : `${text.slice(0, max + 1).replace(/[\s,;:.]+\S*$/, '')}…`;
}

/**
 * Line breaks that read badly: "191 ± 41" always stays whole; in French a non-breaking space also goes before
 * ; : ! ? % », after «, and inside numbers (1 406).
 */
export const typeset = (lang: Lang, text: string) => {
    const kept = text.replace(/ ± /g, '\u00a0±\u00a0');
    return lang === 'fr'
        ? kept
              .replace(/ ([;:!?%»])/g, '\u00a0$1')
              .replace(/« /g, '«\u00a0')
              .replace(/(\d) (?=\d{3}\b)/g, '$1\u00a0')
        : kept;
};

/**
 * `typeset` on every text node under `root`, the other ranges a <template> holds included. Scripts and styles are
 * code, and attributes are left alone: the build runs this on each page once its text is in place.
 */
export function typesetTree(root: Node, lang: Lang): void {
    for (const node of root.childNodes) {
        if (node.nodeType === node.TEXT_NODE) {
            const text = typeset(lang, node.nodeValue ?? '');
            if (text !== node.nodeValue) node.nodeValue = text;
        } else if (!/^(script|style)$/i.test(node.nodeName)) {
            typesetTree(node.nodeName === 'TEMPLATE' ? (node as HTMLTemplateElement).content : node, lang);
        }
    }
}

/** A number for an SVG attribute: one decimal is plenty. */
export const f1 = (n: number) => n.toFixed(1);

/** Data for a <script type="application/json"> block, which never runs: '<' is escaped so text can't close the tag. */
export const jsonBlock = (data: unknown) => JSON.stringify(data).replace(/</g, '\\u003c');

/**
 * Safe text for a double-quoted HTML attribute in the build's string templates. Ampersands stay as they are: the
 * dictionaries and the data write a plain '&' (never an entity: the same text fills titles, JSON-LD and images),
 * which HTML reads as itself before a space ('AI & RL'), and an entity a caller passes is not escaped twice.
 */
export function attr(text: string): string {
    return text.replace(/"/g, '&quot;').replace(/</g, '&lt;');
}
