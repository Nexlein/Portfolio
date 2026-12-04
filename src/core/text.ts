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

/** A month, written out or short, in English or French: "Sep", "sept.", "October", "févr.". */
const MONTH =
    '(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|June?|July?|Aug(?:ust)?|Sep(?:t|tember)?|Oct(?:ober)?|' +
    'Nov(?:ember)?|Dec(?:ember)?|janv\\.|janvier|févr\\.|février|mars|avr\\.|avril|mai|juin|juil\\.|juillet|août|' +
    'sept\\.|septembre|oct\\.|octobre|nov\\.|novembre|déc\\.|décembre)';
/** The space inside a short date: after a day ("9 October"), before a year ("sept. 2026"). */
const DAY_MONTH = new RegExp(`(?<![\\p{L}\\p{N}])(\\d{1,2}) (?=${MONTH}(?!\\p{L}))`, 'giu');
const MONTH_YEAR = new RegExp(`(?<!\\p{L})(${MONTH}) (?=\\d{4}(?!\\d))`, 'giu');

/**
 * Line breaks that read badly: "191 ± 41" always stays whole, a line never starts with the separator " · ", and a
 * short date (day and month, month and year) stays whole; in French a non-breaking space also goes before
 * ; : ! ? % », after «, and inside numbers (1 406).
 */
export const typeset = (lang: Lang, text: string) => {
    const kept = text
        .replace(/ ± /g, '\u00a0±\u00a0')
        .replace(/ · /g, '\u00a0· ')
        .replace(DAY_MONTH, '$1\u00a0')
        .replace(MONTH_YEAR, '$1\u00a0');
    return lang === 'fr'
        ? kept
              .replace(/ ([;:!?%»])/g, '\u00a0$1')
              .replace(/« /g, '«\u00a0')
              .replace(/(\d) (?=\d{3}\b)/g, '$1\u00a0')
        : kept;
};

/** A word with hyphens in it ("e-mail", "COMBE--BRACCIALE"). */
const COMPOUND = /[\p{L}\p{N}]+(?:-{1,2}[\p{L}\p{N}]+)+/gu;
/** An email address up to its "@" (the rest is its domain): it may break after the "@", nowhere else. */
const MAILBOX = /[\p{L}\p{N}._%+-]+@(?=[\p{L}\p{N}-]+\.)/gu;

/**
 * Whether a hyphenated word must not break at its hyphen: a short compound reads as one word ("full- / stack",
 * "4000- / series"), a part of three characters or fewer would be stranded on a line ("un e- / mail", "Écrivez- /
 * moi", "5- / week"), and a double hyphen joins a name (COMBE--BRACCIALE). Up to 24 characters, so a long compound
 * still wraps rather than widen a phone's page.
 */
export const keepsWhole = (word: string) =>
    word.length <= 24 &&
    (word.length <= 13 || word.includes('--') || word.split(/-+/).some((part) => part.length <= 3));

/**
 * The words of a text node that must not break (keepsWhole), each wrapped in a span.nowrap; an email address too, up
 * to its "@", with a <wbr> after it (its only break). A span, not a non-breaking hyphen: the text stays as written,
 * for a copy and for search engines (and neither web font draws U+2011, which would come from a fallback font).
 */
function keepWhole(node: Text): void {
    if ((node.parentNode as Element | null)?.classList?.contains('nowrap')) return; // kept whole already
    const text = node.nodeValue ?? '';
    const mailboxes = [...text.matchAll(MAILBOX)];
    const inMailbox = (i: number) => mailboxes.some((m) => m.index <= i && i < m.index + m[0].length);
    const words = [
        ...mailboxes,
        ...[...text.matchAll(COMPOUND)].filter((m) => keepsWhole(m[0]) && !inMailbox(m.index))
    ].toSorted((a, b) => a.index - b.index);
    if (!words.length) return;
    const doc = node.ownerDocument;
    const parts = doc.createDocumentFragment();
    let at = 0;
    for (const { 0: word, index } of words) {
        const span = doc.createElement('span');
        span.className = 'nowrap';
        span.textContent = word;
        parts.append(text.slice(at, index), span);
        if (word.endsWith('@')) parts.append(doc.createElement('wbr'));
        at = index + word.length;
    }
    parts.append(text.slice(at));
    node.replaceWith(parts);
}

/**
 * `typeset` on every text node under `root`, the other ranges a <template> holds included, and the words that must
 * not break kept whole (keepWhole). Scripts and styles are code, SVG text never wraps (and takes no HTML span), and
 * attributes are left alone: the build runs this on each page once its text is in place.
 */
export function typesetTree(root: Node, lang: Lang): void {
    // A copy of the list: keepWhole swaps a text node for its pieces as it goes
    for (const node of Array.from(root.childNodes)) {
        if (node.nodeType === node.TEXT_NODE) {
            const text = typeset(lang, node.nodeValue ?? '');
            if (text !== node.nodeValue) node.nodeValue = text;
            keepWhole(node as Text);
        } else if (!/^(script|style|svg)$/i.test(node.nodeName)) {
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
