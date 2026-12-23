/**
 * The maths behind the project map, without any DOM: which projects are similar, where each one sits, and which
 * ones are shown when there are more than the map can hold.
 * - Similarity: Jaccard overlap of skills (src/data/skills.ts), same domain counts as shared.
 * - Direction from the centre = similarity (classical MDS), distance = period (recent work closest).
 */
import { PERIODS, type Period, type ProjectEntry } from '../../data/projects.ts';
import { skillsOf } from '../../data/skills.ts';

/** Orbit per period, as a fraction of the usable ellipse: recent work closest to the centre. */
export const ORBIT: Record<Period, number> = { Tek3: 0.4, Personal: 0.58, Tek2: 0.76, Tek1: 0.94 };

/** Most projects the map shows at once: the list has the others. As many as the board of a 1366x768 window
 * places inside the ellipse (graph.test.ts); a narrower board overflows it. */
export const MAP_MAX = 23;

/** Card size the layout keeps apart (px). */
export const CARD = { w: 190, h: 52, gap: 22 };

/** The "Now" block in the middle of the board (px): its width is `.nm-now` in NeuralMap.css; the French text is the
 * tallest (156px measured, 7 lines), the height leaves a little room. */
export const NOW_BOX = { w: 300, h: 170 };

/** What the map reads of a project: the browser gets only this, embedded in the page by the build (render.ts). */
export type MapNode = Pick<ProjectEntry, 'id' | 'tags' | 'category' | 'year'>;

export const skillSet = (p: MapNode) => new Set([...skillsOf(p.tags), `domain:${p.category}`]);

/** Jaccard similarity of two projects' skills, 0..1. */
export function similarity(a: MapNode, b: MapNode): number {
    return jaccard(skillSet(a), skillSet(b));
}

/** Jaccard overlap of two sets of skills, 0..1. */
function jaccard(sa: Set<string>, sb: Set<string>): number {
    const inter = [...sa].filter((t) => sb.has(t)).length;
    return inter / (sa.size + sb.size - inter);
}

/** The 3 most similar projects in `pool`. */
export function neighbours<P extends MapNode>(p: P, pool: P[]): { q: P; s: number }[] {
    return pool
        .filter((q) => q !== p)
        .map((q) => ({ q, s: similarity(p, q) }))
        .toSorted((a, b) => b.s - a.s)
        .slice(0, 3);
}

/** Classical MDS: 2D coordinates whose distances approximate 1 - similarity. */
export function mds(items: MapNode[]): [number, number][] {
    return finish(mdsSteps(items));
}

/** `mds` a step at a time (see layoutSteps). */
function* mdsSteps(items: MapNode[]): Generator<undefined, [number, number][]> {
    const n = items.length;
    // Every matrix below is n×n and every vector has n entries: an index taken from one stays inside the others
    const sets = items.map(skillSet); // once per project, not once per pair
    const d2 = sets.map((a) => sets.map((b) => (1 - jaccard(a, b)) ** 2));
    const rowMean = d2.map((r) => r.reduce((s, v) => s + v, 0) / n);
    const all = rowMean.reduce((s, v) => s + v, 0) / n;
    const B = d2.map((r, i) => r.map((v, j) => -0.5 * (v - rowMean[i]! - rowMean[j]! + all)));
    const eig = function* (m: number[][]) {
        let v = items.map((_, i) => Math.sin(i + 1));
        let val = 0;
        for (let it = 0; it < 200; it++) {
            if (it % 25 === 0) yield;
            const w = m.map((r) => r.reduce((s, x, j) => s + x * v[j]!, 0));
            val = Math.hypot(...w) || 1;
            v = w.map((x) => x / val);
        }
        return { vec: v, val };
    };
    const e1 = yield* eig(B);
    const e2 = yield* eig(B.map((r, i) => r.map((x, j) => x - e1.val * e1.vec[i]! * e1.vec[j]!)));
    return items.map((_, i) => [e1.vec[i]! * Math.sqrt(e1.val), e2.vec[i]! * Math.sqrt(e2.val)]);
}

export interface Star {
    p: MapNode;
    /** Resting position (px). */
    x: number;
    y: number;
}

/**
 * Lay `items` out round the centre of a W×H board, card centres inside the ellipse `fit`. Similar projects share a
 * direction, periods sit on their orbit, then cards are nudged apart until none overlap.
 */
export function layout(W: number, H: number, fit: { rx: number; ry: number }, items: MapNode[]): Star[] {
    return finish(layoutSteps(W, H, fit, items));
}

/**
 * `layout` a step at a time: it yields between rounds of nudging, so the map can spread the work over idle time
 * (NeuralMap.ts), and returns the same places.
 */
export function* layoutSteps(
    W: number,
    H: number,
    fit: { rx: number; ry: number },
    items: MapNode[]
): Generator<undefined, Star[]> {
    const coords = yield* mdsSteps(items);
    // How much the similarity directions bend the even spread round the circle. Settling is a heuristic: when a crowded
    // board leaves cards overlapping or past the ellipse, a more even start usually settles cleanly, so try in turn
    let best: { stars: Star[]; cost: number } | undefined;
    for (const bend of BENDS) {
        yield;
        const stars = yield* settle(W, H, fit, items, coords, bend);
        const cost = layoutCost(W, H, fit, stars);
        if (cost === 0) return stars;
        if (!best || cost < best.cost) best = { stars, cost };
    }
    return best!.stars;
}

/** Runs `steps` to the end at once, and returns what they return. */
export function finish<T>(steps: Generator<unknown, T>): T {
    for (;;) {
        const step = steps.next();
        if (step.done) return step.value;
    }
}

const BENDS = [0.3, 0.2, 0.1, 0];

/** 0 when no two cards overlap and every card sits inside the ellipse; overlaps weigh more than overflow. */
function layoutCost(W: number, H: number, fit: { rx: number; ry: number }, stars: Star[]): number {
    let cost = 0;
    for (let i = 0; i < stars.length; i++) {
        const a = stars[i]!;
        for (let j = i + 1; j < stars.length; j++) {
            const b = stars[j]!;
            if (Math.abs(a.x - b.x) < CARD.w && Math.abs(a.y - b.y) < CARD.h) cost += 10;
        }
        cost += Math.max(0, Math.hypot((a.x - W / 2) / fit.rx, (a.y - H / 2) / fit.ry) - 1.001);
    }
    return cost;
}

function* settle(
    W: number,
    H: number,
    fit: { rx: number; ry: number },
    items: MapNode[],
    coords: [number, number][],
    bend: number
): Generator<undefined, Star[]> {
    const cx = W / 2,
        cy = H / 2;
    // Spread directions round the full circle while keeping their order
    const raw = coords.map(([x, y]) => Math.atan2(y, x));
    const rank = raw.map((a, i) => raw.filter((b, j) => b < a || (b === a && j < i)).length);
    const stars = items.map((p, i) => {
        // coords (so raw and rank) has one entry per item
        const angle = (-Math.PI + (2 * Math.PI * (rank[i]! + 0.5)) / raw.length) * (1 - bend) + raw[i]! * bend;
        const r = ORBIT[p.year];
        return { p, x: cx + Math.cos(angle) * fit.rx * r, y: cy + Math.sin(angle) * fit.ry * r };
    });
    const { w, h, gap } = CARD;
    /** One round of pushing overlapping cards apart along the axis with the smaller overlap. */
    const separate = () => {
        let moved = false;
        for (let i = 0; i < stars.length; i++)
            for (let j = i + 1; j < stars.length; j++) {
                const a = stars[i]!,
                    b = stars[j]!,
                    dx = b.x - a.x,
                    dy = b.y - a.y;
                const ox = w + gap - Math.abs(dx),
                    oy = h + gap - Math.abs(dy);
                if (ox <= 0 || oy <= 0) continue;
                moved = true;
                if (ox / w < oy / h) {
                    a.x -= (ox / 2) * Math.sign(dx || 1);
                    b.x += (ox / 2) * Math.sign(dx || 1);
                } else {
                    a.y -= (oy / 2) * Math.sign(dy || 1);
                    b.y += (oy / 2) * Math.sign(dy || 1);
                }
            }
        return moved;
    };
    /** Clear of the "Now" block in the middle: the whole card, not just its centre, pushed out the shorter way. */
    const clearOfNow = (s: Star) => {
        const dx = s.x - cx,
            dy = s.y - cy,
            spanX = (NOW_BOX.w + w) / 2 + gap / 2,
            spanY = (NOW_BOX.h + h) / 2 + gap / 2,
            ox = spanX - Math.abs(dx),
            oy = spanY - Math.abs(dy);
        if (ox <= 0 || oy <= 0) return;
        if (ox / spanX < oy / spanY) s.x += ox * Math.sign(dx || 1);
        else s.y += oy * Math.sign(dy || 1);
    };
    for (let pass = 0; pass < 240; pass++) {
        yield;
        separate();
        for (const s of stars) {
            // Inside the ellipse, and clear of the "Now" block in the middle
            const n = Math.hypot((s.x - cx) / fit.rx, (s.y - cy) / fit.ry);
            if (n > 1) {
                s.x = cx + (s.x - cx) / n;
                s.y = cy + (s.y - cy) / n;
            }
            clearOfNow(s);
        }
    }
    // Where the ellipse is too tight for every card, overlap is worse than leaving it: keep separating, now only
    // held inside the board
    const touching = () =>
        stars.some((a, i) => stars.slice(i + 1).some((b) => Math.abs(a.x - b.x) < w && Math.abs(a.y - b.y) < h));
    for (let pass = 0; pass < 400 && touching(); pass++) {
        yield;
        separate();
        for (const s of stars) {
            s.x = Math.min(W - w / 2, Math.max(w / 2, s.x));
            s.y = Math.min(H - h / 2, Math.max(h / 2, s.y));
            clearOfNow(s);
        }
    }
    return stars;
}

/** Usable ellipse for card centres on a W×H board (the outer layer, minus room for the cards themselves). */
export function fitFor(W: number, H: number): { rx: number; ry: number } {
    const ry = H / 2 - 26;
    return { rx: Math.min(W / 2 - 22, ry * 1.75) - 125, ry: ry - 44 };
}

/** Which projects the map shows when it can hold `max`: featured first, then the most recent periods. */
export function pickShown(projects: ProjectEntry[], max: number): ProjectEntry[] {
    return [
        ...projects.filter((p) => p.featured),
        ...PERIODS.toReversed().flatMap((y) => projects.filter((p) => !p.featured && p.year === y))
    ].slice(0, max);
}
