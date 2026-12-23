import { describe, expect, it } from 'vitest';
import { PROJECTS, type ProjectEntry } from '@/data/projects';
import {
    CARD,
    fitFor,
    layout,
    layoutSteps,
    MAP_MAX,
    mds,
    neighbours,
    NOW_BOX,
    pickShown,
    similarity,
    skillSet
} from './graph';

/** The first real project. */
const FIRST = PROJECTS[0]!;

/** Today's projects as the map lays them out: their order changes the places. */
const SHOWN = pickShown(PROJECTS, MAP_MAX);

/** `n` projects made from the real ones (same skills, other ids), as when the portfolio grows. */
function grown(n: number): ProjectEntry[] {
    const years = ['Tek1', 'Tek2', 'Tek3', 'Personal'] as const;
    return Array.from({ length: n }, (_, k) => {
        const p = PROJECTS[k % PROJECTS.length]!;
        return k < PROJECTS.length ? p : { ...p, id: `${p.id}-${k}`, featured: undefined, year: years[k % 4]! };
    });
}

function overlaps(stars: { x: number; y: number }[]): number {
    let n = 0;
    for (let i = 0; i < stars.length; i++)
        for (let j = i + 1; j < stars.length; j++) {
            const a = stars[i]!,
                b = stars[j]!;
            if (Math.abs(a.x - b.x) < CARD.w && Math.abs(a.y - b.y) < CARD.h) n++;
        }
    return n;
}

/** Cards that cover part of the "Now" block in the middle of a W×H board. */
function onNow(W: number, H: number, stars: { x: number; y: number }[]): number {
    return stars.filter(
        (s) => Math.abs(s.x - W / 2) < (NOW_BOX.w + CARD.w) / 2 && Math.abs(s.y - H / 2) < (NOW_BOX.h + CARD.h) / 2
    ).length;
}

describe('similarity', () => {
    it('is 1 with itself, symmetric, and between 0 and 1', () => {
        for (const a of PROJECTS) {
            expect(similarity(a, a)).toBe(1);
            for (const b of PROJECTS) {
                expect(similarity(a, b)).toBeCloseTo(similarity(b, a));
                expect(similarity(a, b)).toBeGreaterThanOrEqual(0);
                expect(similarity(a, b)).toBeLessThanOrEqual(1);
            }
        }
    });

    it('finds three neighbours, most similar first', () => {
        const near = neighbours(FIRST, PROJECTS);
        expect(near).toHaveLength(3);
        expect(near[0]!.s).toBeGreaterThanOrEqual(near[1]!.s);
        expect(near.map((n) => n.q)).not.toContain(FIRST);
    });
});

// The board of a 1440x900, 1280x800, 1366x768 and 1920x1080 window (--map-h in tokens.css)
describe.each([
    [1440, 846],
    [1280, 748],
    [1366, 716],
    [1920, 1015]
])('layout on a %ix%i board', (W, H) => {
    const fit = fitFor(W, H);
    const inside = (s: { x: number; y: number }) => Math.hypot((s.x - W / 2) / fit.rx, (s.y - H / 2) / fit.ry) <= 1.001;

    it("places today's projects without overlap, inside the ellipse", () => {
        const stars = layout(W, H, fit, SHOWN);
        expect(overlaps(stars)).toBe(0);
        expect(onNow(W, H, stars)).toBe(0);
        expect(stars.every(inside)).toBe(true);
    });

    it('still has room when the portfolio reaches 40 projects (MAP_MAX shown)', () => {
        const stars = layout(W, H, fit, pickShown(grown(40), MAP_MAX));
        expect(overlaps(stars)).toBe(0);
        expect(stars.every(inside)).toBe(true);
    });
});

describe('layout at every window width the map is shown at (900px and up; the board is at least 716px tall)', () => {
    // A board where the ellipse is too tight used to leave a few cards overlapping (up to 25px at 1303x800)
    it("never overlaps today's projects, nor the Now block", () => {
        const bad: string[] = [];
        for (let W = 901; W <= 1700; W += 10)
            for (const H of [716, 748, 800, 900, 1000]) {
                const stars = layout(W, H, fitFor(W, H), SHOWN);
                if (overlaps(stars) || onNow(W, H, stars)) bad.push(`${W}x${H}`);
            }
        expect(bad).toEqual([]);
    }, 30_000); // 400 layouts; coverage instrumentation makes it several times slower

    it('keeps every card on the board', () => {
        for (const [W, H] of [
            [901, 716],
            [1024, 716],
            [1303, 748]
        ] as const)
            for (const s of layout(W, H, fitFor(W, H), SHOWN)) {
                expect(s.x - CARD.w / 2).toBeGreaterThanOrEqual(-1);
                expect(s.x + CARD.w / 2).toBeLessThanOrEqual(W + 1);
                expect(s.y - CARD.h / 2).toBeGreaterThanOrEqual(-1);
                expect(s.y + CARD.h / 2).toBeLessThanOrEqual(H + 1);
            }
    });
});

describe('layout a step at a time', () => {
    it('stops often along the way (the map spreads it over idle time) and ends with the same places', () => {
        const fit = fitFor(1440, 846);
        const steps = layoutSteps(1440, 846, fit, PROJECTS);
        let stops = 0;
        let step = steps.next();
        for (; !step.done; step = steps.next()) stops++;
        expect(stops).toBeGreaterThan(100);
        expect(step.value).toEqual(layout(1440, 846, fit, PROJECTS));
    });
});

describe('small inputs', () => {
    it('lays out zero, one and two projects without NaN', () => {
        for (const n of [0, 1, 2]) {
            const items = PROJECTS.slice(0, n);
            expect(mds(items).flat().every(Number.isFinite)).toBe(true);
            expect(layout(1280, 760, fitFor(1280, 760), items).every((s) => Number.isFinite(s.x + s.y))).toBe(true);
        }
    });

    it('ignores empty skills ("C/" or a blank tag)', () => {
        const odd = { ...FIRST, tags: ['C/', ' ', 'Net / work'] };
        expect([...skillSet(odd)]).not.toContain('');
    });

    it('finds fewer than three neighbours when the pool is small', () => {
        expect(neighbours(FIRST, PROJECTS.slice(0, 2))).toHaveLength(1);
        expect(neighbours(FIRST, [FIRST])).toHaveLength(0);
    });
});

describe('pickShown', () => {
    it('shows everything while it fits', () => {
        expect(pickShown(PROJECTS, MAP_MAX)).toHaveLength(PROJECTS.length);
    });

    it('keeps featured projects, then the most recent, when it does not', () => {
        const shown = pickShown(grown(40), MAP_MAX);
        expect(shown).toHaveLength(MAP_MAX);
        expect(shown.slice(0, 3).every((p) => p.featured)).toBe(true);
        const order = ['Tek3', 'Personal', 'Tek2', 'Tek1'];
        const rest = shown.slice(3).map((p) => order.indexOf(p.year));
        expect(rest).toEqual(rest.toSorted((a, b) => a - b));
    });
});
