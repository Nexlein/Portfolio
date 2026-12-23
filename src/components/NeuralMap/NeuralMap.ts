/**
 * The project map: projects as a small neural network.
 * - Synapses join each project to its 2 most similar ones; width and brightness are the similarity.
 * - Hidden neurons: a faint latent layer between the projects.
 * - Spreading activation: now and then a "thought" starts at a project and spreads to its neighbours, weaker at
 *   each step. Hovering a project, or asking for a domain, starts one too.
 * - The cursor is an input: nearby hidden neurons light up, attention lines reach the 3 nearest projects.
 * - Living motion: a slow breeze moves neighbours together, synapses act as soft springs, events push. All of it,
 *   and the thoughts, hold still while the visitor paused animations or asked for reduced motion.
 * - More than MAP_MAX projects: the map shows the first ones (pickShown), the list always has them all.
 * The static project list stays the source of truth (no JavaScript, phones); this map is drawn on top of it.
 * The build renders the cards and "Now" into the page (render.ts): this code never downloads the project data.
 */
import { i18n } from '@/core/i18n';
import { f1 } from '@/core/text';
import { PERIODS } from '@/data/projects';
import { holdStill, onStillChange, prefersReducedMotion as reduced, reflow } from '@/ui/motion';
import { CARD, finish, fitFor, layoutSteps, neighbours, NOW_BOX, ORBIT, type MapNode, type Star } from './graph';
import {
    ANGLES,
    breeze,
    port,
    quad,
    scatterNeurons,
    SPRING,
    stepBodies,
    widestGap,
    wireNeurons,
    type Body,
    type Pt
} from './scene';

const SVG = 'http://www.w3.org/2000/svg';
const OPEN_W = 330;
const ATTN_REACH = 340;
/** The places tried for a layer's label, in order: how far off its line it sits, and the room it keeps from the cards
 * in all, both sides together (px). Room for their drift first, then hardly any, where the board is crowded. */
const LABEL_PLACES = [
    { off: 0, w: 24, h: 14 },
    { off: -10, w: 24, h: 14 },
    { off: 10, w: 24, h: 14 },
    { off: 0, w: 8, h: 0 },
    { off: -10, w: 8, h: 0 },
    { off: 10, w: 8, h: 0 }
];
/** Room an open card keeps from the top and bottom of the map (px): its focus ring stays inside too. */
const EDGE = 8;

type Dir = 'up' | 'down';

/**
 * A card's height closed, unfolded downward and unfolded upward (px): laid out at once, without its transitions (a
 * card closed a moment ago may still be folding), then folded back before the caller unfolds it, so it still unfolds
 * smoothly from the closed card.
 */
function unfoldedHeights(el: HTMLElement): Record<Dir | 'closed', number> {
    el.classList.add('nm-sizing');
    const closed = el.offsetHeight;
    el.classList.add('open');
    el.dataset.dir = 'down';
    const down = el.offsetHeight;
    el.dataset.dir = 'up';
    const up = el.offsetHeight;
    el.classList.remove('open');
    reflow(el); // closed again now: the unfolding that follows starts from here
    el.classList.remove('nm-sizing');
    return { closed, down, up };
}

/** A card's height closed (px), even one closed a moment ago that is still folding. */
function closedHeight(el: HTMLElement): number {
    el.classList.add('nm-sizing');
    const height = el.offsetHeight;
    el.classList.remove('nm-sizing');
    return height;
}

/** The drifting map redraws about 30 times a second: every redraw restyles dozens of cards and hundreds of lines. */
const FRAME_MS = 30;

/** How long the page stays still after a scroll before the map moves again (ms): longer than between wheel notches. */
const SCROLL_REST_MS = 150;

/** A step of the map's drawing: `'frame'` lets the browser draw what came before it ahead of the next step. */
type Pause = 'frame' | undefined;

/** Most the first drawing works at a stretch before it hands the main thread back (ms). */
const SLICE_MS = 8;

/**
 * Runs `steps` a slice at a time: no task runs for long, so the page keeps scrolling and drawing its own frames while
 * the map is drawn. Resolves once they are done.
 */
function unhurried(steps: Generator<Pause, void>): Promise<void> {
    return new Promise((done) => {
        const slice = () => {
            const since = performance.now();
            for (;;) {
                const step = steps.next();
                if (step.done) return done();
                if (step.value === 'frame') return void requestAnimationFrame(() => setTimeout(slice));
                if (performance.now() - since > SLICE_MS) return void setTimeout(slice);
            }
        };
        slice();
    });
}

/** Enough of the map is on screen to boot it: most of it, or as much as a short window can hold (heights in px; none
 * while it is not shown). */
const enoughInView = (seen: number, whole: number) => seen > 0 && (seen >= whole * 0.35 || seen >= innerHeight * 0.75);

const written = new WeakMap<Element, Record<string, string>>();
/** Write an attribute, a --custom property or `translate` only when its value changed: most frames move nothing visible. */
function put(el: Element, name: string, value: string): void {
    let seen = written.get(el);
    if (!seen) written.set(el, (seen = {}));
    if (seen[name] === value) return;
    seen[name] = value;
    if (name === 'translate') (el as HTMLElement).style.translate = value;
    else if (name.startsWith('--')) (el as HTMLElement | SVGElement).style.setProperty(name, value);
    else el.setAttribute(name, value);
}

interface Card extends Body {
    star: Star;
    el: HTMLAnchorElement;
    delay: number;
    act: number; // activation 0..1, shown as a glow
    timer: number; // pending hover-intent timeout (open or close) of this card
}

interface Synapse {
    a: Card;
    b: Card;
    s: number;
    bend: number;
    path: SVGPathElement;
    pa: SVGCircleElement;
    pb: SVGCircleElement;
    geo: { p: Pt; q: Pt; c: Pt };
}

interface Neuron extends Pt {
    x0: number;
    y0: number;
    act: number;
    dot: SVGCircleElement;
}

interface Wire {
    n: Neuron;
    m: Neuron | Card;
    line: SVGLineElement;
}

interface Signal {
    syn: Synapse;
    from: Card;
    t0: number;
    dur: number;
    strength: number;
    visited: Set<Card>;
    head: SVGCircleElement;
    tail: SVGLineElement;
}

function svg<K extends keyof SVGElementTagNameMap>(tag: K, cls: string, parent: Element): SVGElementTagNameMap[K] {
    const node = document.createElementNS(SVG, tag);
    node.setAttribute('class', cls);
    parent.appendChild(node);
    return node;
}

export interface NeuralMap {
    /** Light up a domain and keep it lit (the other projects dim): its projects fire. `null` clears the filter. */
    query: (domain: string | null) => void;
}

export function mountNeuralMap(host: HTMLElement): NeuralMap {
    // The board waits in the page, rendered by the build in its language, with the layout's inputs (render.ts); it
    // goes in with the first drawing
    const shown = JSON.parse(host.querySelector('.nm-data')!.textContent) as MapNode[];
    const board = host.querySelector<HTMLTemplateElement>('.nm-board')!.content;

    const web = board.querySelector<HTMLElement>('.nm')!;
    const group = (c: string) => web.querySelector(`.nm-${c}`)!;
    const layersG = group('layers'),
        wiresG = group('wires'),
        neuronsG = group('neurons'),
        synsG = group('syns'),
        signalsG = group('signals'),
        attnG = group('attn'),
        labelsG = group('labels');
    const now = web.querySelector<HTMLElement>('.nm-now')!;
    const els = [...web.querySelectorAll<HTMLAnchorElement>('.nm-card')];
    const elOf = (p: MapNode) => els.find((c) => c.dataset.id === p.id)!;

    let cards: Card[] = [],
        syns: Synapse[] = [],
        neurons: Neuron[] = [],
        wires: Wire[] = [],
        signals: Signal[] = [];
    let size = ''; // what the map was last drawn for, `${W}x${H}`
    let ready = false; // the first drawing is done
    const attn = Array.from({ length: 3 }, () => svg('line', 'nm-attn-line', attnG));

    /** Synapses: each shown project to its 2 most similar shown ones (a step per project). */
    const wire = function* (): Generator<Pause, void> {
        const byId = new Map(cards.map((c) => [c.star.p.id, c]));
        const seen = new Set<string>();
        for (const c of cards) {
            yield;
            for (const { q, s } of neighbours(c.star.p, shown).slice(0, 2)) {
                const key = c.star.p.id < q.id ? `${c.star.p.id}|${q.id}` : `${q.id}|${c.star.p.id}`;
                if (seen.has(key)) continue;
                seen.add(key);
                const b = byId.get(q.id)!;
                const path = svg('path', 'nm-syn', synsG);
                path.setAttribute('pathLength', '1');
                path.style.setProperty('--w', String(s));
                const delay = `${Math.max(c.delay, b.delay) + 250}ms`;
                path.style.setProperty('--d', delay);
                const pa = svg('circle', 'nm-port', synsG),
                    pb = svg('circle', 'nm-port', synsG);
                for (const pt of [pa, pb]) {
                    pt.setAttribute('r', '2.2');
                    pt.style.setProperty('--d', delay);
                }
                syns.push({
                    a: c,
                    b,
                    s,
                    bend: (syns.length % 2 ? 1 : -1) * 0.12,
                    path,
                    pa,
                    pb,
                    geo: { p: c, q: b, c }
                });
            }
        }
    };

    /**
     * Draw the map for its size. A generator: the first drawing runs a slice at a time in idle time, a `'frame'` step
     * letting the browser draw what came before; a redraw runs it whole (`finish`).
     */
    const build = function* (): Generator<Pause, void> {
        if (!web.isConnected) {
            // First the board, cards and all (still hidden): the page can tell which domains the map has from here
            host.replaceChildren(board);
            yield 'frame';
        }
        const W = web.clientWidth,
            H = web.clientHeight;
        size = `${W}x${H}`;
        if (W < 400) return; // hidden: phones get the list
        reset();
        const cx = W / 2,
            cy = H / 2,
            fit = fitFor(W, H);
        for (const g of [layersG, wiresG, neuronsG, synsG, signalsG, labelsG]) g.innerHTML = '';
        syns = [];
        signals = [];
        attended = []; // they point at the cards about to be replaced
        const stars = yield* layoutSteps(W, H, fit, shown);
        cards = stars.map((star) => ({
            star,
            el: elOf(star.p),
            hold: false,
            delay: 0,
            x: star.x,
            y: star.y,
            ox: 0,
            oy: 0,
            vx: 0,
            vy: 0,
            act: 0,
            timer: 0
        }));

        yield;
        // Period layers: a dotted ellipse each, labelled in its widest gap that no card (of any layer) covers, a little
        // off its line where the line has none. The labels are measured together, in one layout: a label's box then
        // moves with it
        const periods = PERIODS.toReversed();
        const texts = periods.map((period) => {
            const text = svg('text', 'nm-layer-label', labelsG);
            text.textContent = i18n.t(`home.work.periods.${period}`);
            return text;
        });
        const boxes = texts.map((text) => text.getBBox());
        // A card is drawn taller than the layout's CARD.h, downwards: its top edge stays where the layout puts it
        const drawn = cards[0] ? closedHeight(cards[0].el) : CARD.h;
        periods.forEach((period, ring) => {
            const r = ORBIT[period];
            const own = cards.filter((c) => c.star.p.year === period);
            const ang = own.map((c) => Math.atan2((c.y - cy) / fit.ry, (c.x - cx) / fit.rx));
            // texts and boxes have one entry per period
            const text = texts[ring]!,
                at = boxes[ring]!;
            const clear = (a: number, { off, w, h }: (typeof LABEL_PLACES)[number]) => {
                const tw = at.width + w,
                    th = at.height + h,
                    x = cx + Math.cos(a) * fit.rx * r,
                    y = cy + Math.sin(a) * fit.ry * r + off;
                return (
                    cards.every(
                        (c) =>
                            Math.abs(c.x - x) >= (CARD.w + tw) / 2 ||
                            Math.abs(c.y + (drawn - CARD.h) / 2 - y) >= (drawn + th) / 2
                    ) &&
                    (Math.abs(x - cx) >= (NOW_BOX.w + tw) / 2 || Math.abs(y - cy) >= (NOW_BOX.h + th) / 2)
                );
            };
            const place = LABEL_PLACES.find((p) => ANGLES.some((a) => clear(a, p))) ?? LABEL_PLACES[0]!;
            const mid = widestGap(ang, (a) => clear(a, place));
            const e = svg('ellipse', 'nm-layer', layersG);
            e.setAttribute('cx', f1(cx));
            e.setAttribute('cy', f1(cy));
            e.setAttribute('rx', f1(fit.rx * r));
            e.setAttribute('ry', f1(fit.ry * r));
            e.style.setProperty('--d', `${100 + ring * 300}ms`);
            const x = f1(cx + Math.cos(mid) * fit.rx * r),
                y = f1(cy + Math.sin(mid) * fit.ry * r + place.off + 3.5);
            text.setAttribute('x', x);
            text.setAttribute('y', y);
            const box = { x: at.x + Number(x), y: at.y + Number(y), width: at.width, height: at.height },
                plate = svg('rect', 'nm-layer-plate', labelsG);
            labelsG.insertBefore(plate, text);
            plate.setAttribute('x', f1(box.x - 8));
            plate.setAttribute('y', f1(box.y - 3));
            plate.setAttribute('width', f1(box.width + 16));
            plate.setAttribute('height', f1(box.height + 6));
            plate.setAttribute('rx', '4');
            for (const n of [text, plate]) n.style.setProperty('--d', `${250 + ring * 300}ms`);
            own.forEach((c, i) => (c.delay = 380 + ring * 300 + i * 45));
        });
        yield;
        cards.forEach((c) => c.el.style.setProperty('--d', `${c.delay}ms`));
        yield* wire();
        yield 'frame';

        const spots = scatterNeurons({ x: cx, y: cy }, fit, cards);
        yield;
        neurons = spots.map(({ x, y, delay }) => {
            const dot = svg('circle', 'nm-neuron', neuronsG);
            dot.style.setProperty('--d', `${delay}ms`);
            return { x0: x, y0: y, x, y, act: 0, dot };
        });
        yield 'frame';
        // wireNeurons indexes spots, and neurons has one entry per spot
        const links = wireNeurons(spots, cards);
        yield;
        wires = links.map(({ from, to }) => ({
            n: neurons[from]!,
            m: typeof to === 'number' ? neurons[to]! : to,
            line: svg('line', 'nm-wire', wiresG)
        }));
        yield 'frame';

        now.style.left = `${cx}px`;
        now.style.top = `${cy}px`;
        pose();
        applyFilter();
    };

    // The map's own time (ms): it runs only while the frame loop does, so after a pause (off screen, a scroll) the drift
    // and the thoughts in flight go on from where they stopped
    let clock = 0;

    // Boot once, the first time most of the map is on screen
    let visible = false,
        bootEnd = Infinity;
    const boot = (t: number) => {
        if (bootEnd !== Infinity) return;
        web.classList.add('booted');
        if (reduced()) {
            bootEnd = t;
            return;
        }
        web.classList.add('booting');
        bootEnd = t + 2300;
        setTimeout(() => web.classList.remove('booting'), 2500);
    };
    // The map also measures itself, not only through the observer: on a slow machine Chromium can miss the observer's
    // crossing of a threshold (the map comes into view, no callback follows), and the cards would stay hidden on screen
    const bootIfInView = () => {
        if (!ready || bootEnd !== Infinity) return;
        const r = web.getBoundingClientRect(); // all 0 while the list is shown instead: never enough
        if (!enoughInView(Math.min(r.bottom, innerHeight) - Math.max(r.top, 0), r.height)) return;
        visible = true;
        boot(clock);
        wake();
    };
    const watchView = () =>
        new IntersectionObserver(
            ([e]) => {
                if (!e) return;
                visible = e.isIntersecting;
                if (enoughInView(e.intersectionRect.height, e.boundingClientRect.height)) boot(clock);
                wake();
            },
            { threshold: [0.05, 0.1, 0.15, 0.2, 0.25, 0.3, 0.35] }
        ).observe(web);
    document.addEventListener('visibilitychange', () => wake());
    // While the page scrolls the map holds still: its frames would take time from the scroll's own
    let scrolling = 0; // the timer that ends the scroll, 0 when the page is still
    addEventListener(
        'scroll',
        () => {
            bootIfInView(); // until it boots
            clearTimeout(scrolling);
            scrolling = window.setTimeout(() => {
                scrolling = 0;
                wake();
            }, SCROLL_REST_MS);
        },
        { passive: true }
    );

    let pointer: Pt | null = null;
    web.addEventListener('pointermove', (e) => {
        if (e.pointerType === 'touch') return;
        const r = web.getBoundingClientRect();
        pointer = { x: e.clientX - r.left, y: e.clientY - r.top };
        wake(); // held still, the loop stops once nothing glows: the cursor lights neurons up again
    });
    web.addEventListener('pointerleave', () => (pointer = null));

    // Attention: the 3 nearest projects to the cursor, weighted by distance
    let attended: { c: Card; w: number }[] = [];
    const drawAttention = () => {
        const at = pointer;
        attended =
            at && !opened
                ? cards
                      .map((c) => ({ c, d: Math.hypot(c.x - at.x, c.y - at.y) }))
                      .toSorted((a, b) => a.d - b.d)
                      .slice(0, 3)
                      .filter(({ d }) => d < ATTN_REACH)
                      .map(({ c, d }) => ({ c, w: 1 - d / ATTN_REACH }))
                : [];
        attn.forEach((line, k) => {
            const a = attended[k];
            if (!a || !at) {
                line.style.opacity = '0';
                return;
            }
            const p = port(a.c, at);
            line.setAttribute('x1', f1(at.x));
            line.setAttribute('y1', f1(at.y));
            line.setAttribute('x2', f1(p.x));
            line.setAttribute('y2', f1(p.y));
            line.style.opacity = String(a.w * 0.85);
        });
    };

    // Spreading activation
    let nextThought = 0;
    const fire = (from: Card, syn: Synapse, t: number, strength: number, visited: Set<Card>) => {
        const head = svg('circle', 'nm-sig-head', signalsG),
            tail = svg('line', 'nm-sig-tail', signalsG);
        head.setAttribute('r', '2.6');
        syn.path.classList.add('live');
        const to = syn.a === from ? syn.b : syn.a;
        signals.push({
            syn,
            from,
            t0: t,
            dur: 260 + Math.hypot(to.x - from.x, to.y - from.y) * 1.5,
            strength,
            visited,
            head,
            tail
        });
    };
    const spread = (from: Card, t: number, strength: number, visited: Set<Card>, except?: Synapse) => {
        visited.add(from);
        from.act = Math.max(from.act, strength);
        const next = strength * 0.62;
        if (next < 0.3) return;
        for (const sy of syns)
            if (sy !== except && (sy.a === from || sy.b === from) && !visited.has(sy.a === from ? sy.b : sy.a))
                fire(from, sy, t + 60, next, visited);
    };
    const signalStep = (t: number) => {
        if (!opened && !signals.length && cards.length && t > Math.max(nextThought, bootEnd + 400)) {
            spread(cards[Math.floor(Math.random() * cards.length)]!, t, 1, new Set()); // cards is not empty
            nextThought = t + 3000 + Math.random() * 1800;
        }
        const arrived: Signal[] = [];
        signals = signals.filter((sg) => {
            const u = Math.max(0, (t - sg.t0) / sg.dur);
            if (u >= 1) {
                arrived.push(sg);
                return false;
            }
            const forward = sg.syn.a === sg.from;
            const e = u < 0.5 ? 2 * u * u : 1 - (-2 * u + 2) ** 2 / 2;
            const at = (k: number) => {
                const v = Math.min(1, Math.max(0, k));
                return quad(sg.syn.geo.p, sg.syn.geo.c, sg.syn.geo.q, forward ? v : 1 - v);
            };
            const h = at(e),
                tl = at(e - 0.16);
            sg.head.setAttribute('cx', f1(h.x));
            sg.head.setAttribute('cy', f1(h.y));
            sg.head.style.opacity = String(0.4 + sg.strength * 0.6);
            sg.tail.setAttribute('x1', f1(tl.x));
            sg.tail.setAttribute('y1', f1(tl.y));
            sg.tail.setAttribute('x2', f1(h.x));
            sg.tail.setAttribute('y2', f1(h.y));
            sg.tail.style.opacity = String(sg.strength * 0.8);
            for (const n of neurons) {
                const d = Math.hypot(n.x - h.x, n.y - h.y);
                if (d < 46) n.act = Math.max(n.act, (1 - d / 46) * sg.strength);
            }
            return true;
        });
        for (const sg of arrived) {
            sg.head.remove();
            sg.tail.remove();
            if (!signals.some((o) => o.syn === sg.syn)) sg.syn.path.classList.remove('live');
            const to = sg.syn.a === sg.from ? sg.syn.b : sg.syn.a;
            const len = Math.hypot(to.x - sg.from.x, to.y - sg.from.y) || 1;
            to.vx += ((to.x - sg.from.x) / len) * 30 * sg.strength;
            to.vy += ((to.y - sg.from.y) / len) * 30 * sg.strength;
            spread(to, t, sg.strength, sg.visited, sg.syn);
        }
    };

    /**
     * Write where the cards, the hidden neurons, their wires and the synapses are: every frame, and once when the map
     * is drawn (its frames may be held then, by a scroll, while it boots in).
     */
    const pose = () => {
        for (const c of cards) {
            c.x = c.star.x + c.ox;
            c.y = c.star.y + c.oy;
            put(c.el, 'translate', `${f1(c.x)}px ${f1(c.y)}px`);
        }
        for (const n of neurons) {
            put(n.dot, 'cx', f1(n.x));
            put(n.dot, 'cy', f1(n.y));
            put(n.dot, 'r', f1(1.3 + n.act * 1.6));
            put(n.dot, '--a', n.act.toFixed(2));
        }
        for (const w of wires) {
            const m = w.m;
            const end = 'star' in m ? port(m, w.n) : m;
            put(w.line, 'x1', f1(w.n.x));
            put(w.line, 'y1', f1(w.n.y));
            put(w.line, 'x2', f1(end.x));
            put(w.line, 'y2', f1(end.y));
            put(w.line, '--a', Math.max(w.n.act, 'star' in m ? 0 : m.act).toFixed(2));
        }
        for (const sy of syns) {
            const p = port(sy.a, sy.b),
                q = port(sy.b, sy.a);
            const dx = q.x - p.x,
                dy = q.y - p.y,
                len = Math.hypot(dx, dy) || 1;
            const c = {
                x: (p.x + q.x) / 2 - (dy / len) * len * sy.bend,
                y: (p.y + q.y) / 2 + (dx / len) * len * sy.bend
            };
            sy.geo = { p, q, c };
            put(sy.path, 'd', `M${f1(p.x)} ${f1(p.y)}Q${f1(c.x)} ${f1(c.y)} ${f1(q.x)} ${f1(q.y)}`);
            put(sy.pa, 'cx', f1(p.x));
            put(sy.pa, 'cy', f1(p.y));
            put(sy.pb, 'cx', f1(q.x));
            put(sy.pb, 'cy', f1(q.y));
        }
    };

    let last = performance.now();
    let running = false; // a frame is queued
    /** Nothing left to fade: every neuron and card glow has died down. */
    const settled = () => neurons.every((n) => n.act < 0.01) && cards.every((c) => c.act < 0.01);
    const frame = (t: number) => {
        // Scrolled away, tab hidden or the page scrolling: stop asking for frames until `wake`
        if (!web.isConnected || !visible || document.hidden || scrolling) return void (running = false);
        if (t - last < FRAME_MS) return void requestAnimationFrame(frame); // 30 fps is plenty for a slow drift
        const dt = Math.min(50, t - last);
        clock += t - last;
        last = t;
        if (cards.length) {
            const calm = holdStill(),
                s = clock / 1000;
            if (!calm) stepBodies(cards, syns, attended, pointer, dt, s);
            const decay = Math.exp(-dt / 650);
            for (const n of neurons) {
                if (!calm) {
                    const w = breeze(n.x0, n.y0, s);
                    n.x = n.x0 + w.x / SPRING;
                    n.y = n.y0 + w.y / SPRING;
                }
                n.act *= decay;
                if (pointer) {
                    const d = Math.hypot(n.x - pointer.x, n.y - pointer.y);
                    if (d < 150) n.act = Math.max(n.act, (1 - d / 150) * 0.85);
                }
            }
            pose();
            if (!calm) signalStep(clock);
            else if (signals.length) {
                // Paused or reduced motion turned on mid-thought: nothing may stay frozen halfway along a synapse
                for (const sg of signals) {
                    sg.head.remove();
                    sg.tail.remove();
                    sg.syn.path.classList.remove('live');
                }
                signals = [];
            }
            drawAttention();
            for (const c of cards) {
                c.act *= decay;
                put(c.el, '--act', c.act.toFixed(2));
            }
            // Held still, with no cursor to follow and nothing left to fade: no frame to draw until `wake`
            if (calm && !pointer && settled()) return void (running = false);
        }
        requestAnimationFrame(frame);
    };

    // A card unfolds in place (hover with intent, focus, first tap); its neighbours light up with their similarity
    let opened: Card | null = null;
    // A card that slides back inside the map leaves a cursor that has not moved, until it has unfolded over it again
    // (and Safari tells nothing then): while the cursor stays where the closed card was (`rest`, in the map's own
    // coordinates), the card stays open (`lingering`)
    let rest: { left: number; top: number; right: number; bottom: number } | null = null;
    let lingering = false;
    const onRest = (e: PointerEvent) => {
        if (!rest) return false;
        const box = web.getBoundingClientRect(),
            x = e.clientX - box.left,
            y = e.clientY - box.top;
        return x >= rest.left && x <= rest.right && y >= rest.top && y <= rest.bottom;
    };
    // The domain filter: its projects stay lit, the others dim until it is cleared
    let filter: string | null = null;
    const applyFilter = () => {
        web.classList.toggle('filtered', filter !== null);
        for (const el of els) el.classList.toggle('dim', filter !== null && el.dataset.domain !== filter);
    };

    /** Forget every transient state (open card, badges, hover timers) before the map is redrawn. */
    const reset = () => {
        for (const c of cards) clearTimeout(c.timer);
        if (opened) close(opened);
        for (const el of els) {
            el.classList.remove('open', 'near');
            delete el.dataset.score;
        }
        web.classList.remove('focus');
        opened = null;
    };
    const mark = (c: Card, on: boolean) => {
        for (const sy of syns) {
            if (sy.a !== c && sy.b !== c) continue;
            for (const n of [sy.path, sy.pa, sy.pb]) n.classList.toggle('hot', on);
            const other = (sy.a === c ? sy.b : sy.a).el;
            other.classList.toggle('near', on);
            if (on) other.dataset.score = i18n.t('home.work.similar', { s: Math.round(sy.s * 100) });
            else delete other.dataset.score;
        }
    };
    const close = (c: Card) => {
        c.hold = false;
        // Already closed, e.g. by the neighbour it was left for: its links are now that neighbour's
        if (opened !== c) return;
        c.el.classList.remove('open');
        mark(c, false);
        opened = null;
        rest = null;
        lingering = false;
        web.classList.remove('focus');
    };
    const open = (c: Card) => {
        // Open already. A card that slides back inside the map leaves a still cursor for a moment, until it has
        // unfolded over it again; measured again open, it would take its open height for its closed one, slide away
        // and loop
        if (opened === c) return;
        if (opened) close(opened);
        opened = c;
        c.hold = true;
        const box = c.el.getBoundingClientRect(),
            map = web.getBoundingClientRect();
        rest = {
            left: box.left - map.left,
            top: box.top - map.top,
            right: box.right - map.left,
            bottom: box.bottom - map.top
        };
        const W = web.clientWidth,
            H = web.clientHeight;
        const tall = unfoldedHeights(c.el);
        // Unfolding upward keeps the closed card's bottom edge in place: with any gap, a pointer resting there
        // would leave the open card, close it, land on it again and loop
        const h0 = tall.closed;
        c.el.style.setProperty('--h0', `${h0}px`);
        const overflow = Math.max(0, c.star.x + OPEN_W / 2 + 16 - W) - Math.max(0, OPEN_W / 2 + 16 - c.star.x);
        c.el.style.setProperty('--dx', `${-overflow}px`);
        // Near the bottom it unfolds upward, unless the room is on the other side; where neither way fits whole (a
        // short map), it slides in from that edge as little as needed, still over the closed card
        const top = c.y - CARD.h / 2; // the closed card's top edge (the card is held where it is while open)
        const spill = (dir: Dir) => (dir === 'down' ? top + tall.down - (H - EDGE) : EDGE - (top + h0 - tall.up));
        const wanted: Dir = c.star.y > H * 0.58 ? 'up' : 'down',
            other: Dir = wanted === 'up' ? 'down' : 'up';
        const dir = spill(wanted) <= 0 || spill(wanted) <= spill(other) ? wanted : other;
        c.el.dataset.dir = dir;
        c.el.style.setProperty('--dy', `${dir === 'down' ? -Math.max(0, spill(dir)) : Math.max(0, spill(dir))}px`);
        c.el.classList.add('open');
        web.classList.add('focus');
        mark(c, true);
        if (!holdStill()) spread(c, clock + 150, 0.75, new Set());
    };

    // Hover intent is per card: moving from one card to the next must not cancel the first one's close
    const later = (c: Card, fn: () => void, ms: number) => {
        clearTimeout(c.timer);
        c.timer = window.setTimeout(fn, ms);
    };
    const cardOf = (a: HTMLAnchorElement) => cards.find((c) => c.el === a);
    /** The cursor has gone from where a lingering card was: it closes as if left. */
    const letGo = () => {
        const o = opened;
        if (!lingering || !o) return;
        lingering = false;
        later(o, () => close(o), 160);
    };
    web.addEventListener('pointermove', (e) => {
        if (lingering && opened && !onRest(e) && !opened.el.contains(e.target as Node)) letGo();
    });
    web.addEventListener('pointerleave', letGo);
    els.forEach((a) => {
        a.addEventListener('pointerenter', (e) => {
            const c = cardOf(a);
            if (e.pointerType === 'touch' || !c) return;
            c.hold = true;
            if (opened === c) lingering = false; // back on the card
            later(c, () => open(c), 120);
        });
        a.addEventListener('pointerleave', (e) => {
            const c = cardOf(a);
            if (e.pointerType === 'touch' || !c) return;
            if (opened === c && onRest(e)) return void (lingering = true); // the card slid away, the cursor did not
            later(c, () => close(c), 160);
        });
        a.addEventListener('focus', () => {
            const c = cardOf(a);
            // Keyboard focus only: a tap focuses the link too, and opening there would make the first tap follow it
            if (c && a.matches(':focus-visible')) open(c);
        });
        a.addEventListener('blur', () => {
            const c = cardOf(a);
            if (c) close(c);
        });
        a.addEventListener('click', (e) => {
            const c = cardOf(a);
            // A first tap unfolds, the second follows the link. A mouse has hover for that: its click is always a click
            if (c && !a.classList.contains('open') && e.pointerType !== 'mouse') {
                e.preventDefault();
                open(c);
            }
        });
    });
    window.addEventListener('keydown', (e) => e.key === 'Escape' && opened && close(opened));
    document.addEventListener('pointerdown', (e) => opened && !opened.el.contains(e.target as Node) && close(opened));

    let resizeTimer = 0;
    // The map's own box, not the window: it also changes when the map comes back from the list view (hidden there,
    // so a window resize meanwhile measured nothing and the cards would keep the old width's places)
    const watchSize = () =>
        new ResizeObserver(() => {
            clearTimeout(resizeTimer);
            resizeTimer = window.setTimeout(() => {
                const next = `${web.clientWidth}x${web.clientHeight}`;
                if (next === size) return; // e.g. a phone's address bar sliding away: nothing to redraw
                finish(build());
                wake(); // the new places are drawn by the frame loop, stopped if the map holds still
            }, 150);
        }).observe(web);
    function wake() {
        if (running) return;
        running = true;
        last = performance.now();
        requestAnimationFrame(frame);
    }

    /** A domain asked for: its projects fire (paused or with reduced motion, they glow at once). */
    const light = (domain: string) => {
        const t = clock;
        nextThought = t + 4000;
        cards
            .filter((c) => c.star.p.category === domain)
            .forEach((c, i) => (holdStill() ? (c.act = 1) : spread(c, t + i * 140, 0.95, new Set())));
        wake(); // the glow fades frame by frame
    };

    // The first drawing goes a slice at a time while the page goes on (it starts in idle time, before the map is in
    // view: home.ts); the map comes to life once it is done
    void unhurried(build()).then(() => {
        ready = true;
        watchView();
        requestAnimationFrame(bootIfInView); // in view already, and the observer may say nothing
        watchSize(); // its first call compares the size now with the one drawn for
        // A card the keyboard reached meanwhile opens now, and a domain asked for meanwhile lights up
        const focused = cards.find((c) => c.el === document.activeElement);
        if (focused?.el.matches(':focus-visible')) open(focused);
        if (filter) light(filter);
        wake();
        onStillChange(wake); // the pause lifted: the drift starts again
    });

    return {
        query: (domain) => {
            filter = domain;
            applyFilter();
            if (domain && ready) light(domain);
        }
    };
}
