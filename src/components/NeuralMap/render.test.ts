// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { firstSentence } from '@/core/text';
import { LANGS, localizedPath, type Lang } from '@/core/translate';
import { NOW } from '@/data/profile';
import { PROJECTS, projectPath, type ProjectEntry } from '@/data/projects';
import { MAP_MAX, pickShown, type MapNode } from './graph';
import { mapBoard } from './render';

/** The board as the page holds it: the cards inside the template, the layout's inputs beside it. */
function board(lang: Lang, projects: ProjectEntry[]) {
    const host = document.createElement('div');
    host.innerHTML = mapBoard(lang, projects);
    const content = host.querySelector<HTMLTemplateElement>('template.nm-board')!.content;
    return {
        cards: [...content.querySelectorAll<HTMLAnchorElement>('.nm-card')],
        now: content.querySelector('.nm-now'),
        nodes: JSON.parse(host.querySelector('.nm-data')!.textContent) as MapNode[]
    };
}

/** The texts of the elements `ids` (an aria-labelledby or aria-describedby value) inside `card`. */
const textsOf = (card: Element, ids: string | null) =>
    (ids ?? '').split(' ').map((id) => card.querySelector(`[id="${id}"]`)?.textContent);

describe.each(LANGS)('the map board in %s', (lang) => {
    it('has one card per shown project, in order, linking to its page in this language', () => {
        const shown = pickShown(PROJECTS, MAP_MAX);
        const { cards, nodes, now } = board(lang, PROJECTS);
        expect(cards.map((c) => c.dataset.id)).toEqual(shown.map((p) => p.id));
        expect(cards.map((c) => c.getAttribute('href'))).toEqual(
            shown.map((p) => localizedPath(projectPath(p.id), lang))
        );
        expect(nodes.map((n) => n.id)).toEqual(shown.map((p) => p.id));
        expect(now?.querySelector('strong')?.textContent).toBe(NOW.role[lang]);
    });

    it('holds MAP_MAX cards when there are more projects', () => {
        const many = Array.from({ length: MAP_MAX + 6 }, (_, k) => ({
            ...PROJECTS[k % PROJECTS.length]!,
            id: `p${k}`
        }));
        expect(board(lang, many).cards).toHaveLength(MAP_MAX);
    });

    it('names each card link by its title alone, and describes it with its sentence and skills', () => {
        for (const card of board(lang, PROJECTS).cards) {
            const p = PROJECTS.find((q) => q.id === card.dataset.id)!;
            expect(textsOf(card, card.getAttribute('aria-labelledby'))).toEqual([p.title]);
            const described = textsOf(card, card.getAttribute('aria-describedby'));
            expect(described).toHaveLength(2);
            expect(described[0]).toBe(firstSentence(p.description[lang]));
            expect(described[1]).toContain(p.tags.slice(0, 4).join(' · '));
        }
    });

    it('gives the layout only what it reads of each project', () => {
        for (const node of board(lang, PROJECTS).nodes)
            expect(Object.keys(node).toSorted()).toEqual(['category', 'id', 'tags', 'year']);
    });
});
