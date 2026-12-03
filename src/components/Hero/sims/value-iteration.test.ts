import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Stage } from './stage';
import { valueIteration } from './value-iteration';

/** Records each arrow's tail->tip segment: an arrow is five path calls (moveTo tail, lineTo tip, barb, moveTo tip, barb). */
class RecordingPath {
    static arrows: { x: number; y: number; angle: number }[] = [];
    private calls = 0;
    private tail = { x: 0, y: 0 };
    moveTo(x: number, y: number) {
        if (this.calls++ % 5 === 0) this.tail = { x, y };
    }
    lineTo(x: number, y: number) {
        if (this.calls++ % 5 !== 1) return;
        const { tail } = this;
        RecordingPath.arrows.push({
            x: (tail.x + x) / 2,
            y: (tail.y + y) / 2,
            angle: Math.atan2(y - tail.y, x - tail.x)
        });
    }
}

/** A stage with a recording context, in reduced-motion mode: the simulation settles and draws once. */
function run(width: number, height: number) {
    RecordingPath.arrows = [];
    vi.stubGlobal('Path2D', RecordingPath);
    const ctx = {
        clearRect() {},
        fillRect() {},
        beginPath() {},
        stroke() {},
        arc() {},
        fill() {}
    } as unknown as CanvasRenderingContext2D;
    const stage: Stage = {
        ctx,
        colors: { line: '#000', cold: '#000', signal: '#000' },
        width,
        height,
        pointer: () => null,
        wander: () => ({ x: 0, y: 0 }),
        onClick: () => {},
        onResize: () => {},
        dispose: () => {},
        loop: (frame) => frame(0),
        still: true
    };
    valueIteration(stage);
    return RecordingPath.arrows;
}

describe('valueIteration', () => {
    afterEach(() => vi.unstubAllGlobals());

    it('points most arrows toward the reward', () => {
        const width = 600,
            height = 400;
        const goal = { x: width * 0.7, y: height * 0.35 };
        const arrows = run(width, height);
        expect(arrows.length).toBeGreaterThan(100);

        const toward = arrows.filter((a) => {
            const dx = goal.x - a.x,
                dy = goal.y - a.y;
            return Math.cos(a.angle) * dx + Math.sin(a.angle) * dy > 0;
        });
        expect(toward.length / arrows.length).toBeGreaterThan(0.9);
    });

    it('still has a reward after the window turns from landscape to portrait (reduced motion redraws only on resize)', () => {
        RecordingPath.arrows = [];
        vi.stubGlobal('Path2D', RecordingPath);
        const ctx = { clearRect() {}, fillRect() {}, beginPath() {}, stroke() {}, arc() {}, fill() {} };
        const size = { width: 844, height: 390 };
        let draw: ((t: number) => void) | undefined;
        const resizers: (() => void)[] = [];
        const stage = {
            ctx: ctx as unknown as CanvasRenderingContext2D,
            colors: { line: '#000', cold: '#000', signal: '#000' },
            get width() {
                return size.width;
            },
            get height() {
                return size.height;
            },
            pointer: () => null,
            wander: () => ({ x: 0, y: 0 }),
            onClick: () => {},
            onResize: (fn: () => void) => resizers.push(fn),
            dispose: () => {},
            loop: (frame: (t: number) => void) => {
                draw = frame;
                frame(0);
            },
            still: true
        } satisfies Stage;
        valueIteration(stage);
        Object.assign(size, { width: 390, height: 844 }); // a phone turned upright
        resizers.forEach((fn) => fn());
        RecordingPath.arrows = [];
        draw!(0);
        expect(RecordingPath.arrows.length).toBeGreaterThan(100);
    });

    it('a click toggles a wall (never on the reward) and the arrows re-plan around it', () => {
        RecordingPath.arrows = [];
        vi.stubGlobal('Path2D', RecordingPath);
        let walls = 0;
        const ctx = {
            clearRect() {},
            fillRect: () => walls++,
            beginPath() {},
            stroke() {},
            arc() {},
            fill() {}
        };
        let click: ((p: { x: number; y: number }) => void) | undefined;
        let draw: ((t: number) => void) | undefined;
        const stage = {
            ctx: ctx as unknown as CanvasRenderingContext2D,
            colors: { line: '#000', cold: '#000', signal: '#000' },
            width: 600,
            height: 400,
            pointer: () => null,
            wander: () => ({ x: 0, y: 0 }),
            onClick: (fn: (p: { x: number; y: number }) => void) => (click = fn),
            onResize: () => {},
            dispose: () => {},
            loop: (frame: (t: number) => void) => {
                draw = frame;
                frame(0);
            },
            still: true
        } satisfies Stage;
        valueIteration(stage);
        const drawnWalls = () => {
            walls = 0;
            draw!(0);
            return walls;
        };
        const before = drawnWalls();
        click!({ x: 100, y: 300 }); // a free spot far from the reward: one wall more (or one less, if it was one)
        const after = drawnWalls();
        expect(Math.abs(after - before)).toBe(1);
        click!({ x: 100, y: 300 }); // the same spot again puts it back
        expect(drawnWalls()).toBe(before);
        click!({ x: 600 * 0.7, y: 400 * 0.35 }); // on the reward: nothing happens
        expect(drawnWalls()).toBe(before);
    });

    it('a mouse click places a wall right under the cursor, where the running reward is', () => {
        RecordingPath.arrows = [];
        vi.stubGlobal('Path2D', RecordingPath);
        let walls = 0;
        const ctx = { clearRect() {}, fillRect: () => walls++, beginPath() {}, stroke() {}, arc() {}, fill() {} };
        let click: ((p: { x: number; y: number }) => void) | undefined;
        let draw: ((t: number) => void) | undefined;
        const cursor = { x: 100, y: 300 };
        valueIteration({
            ctx: ctx as unknown as CanvasRenderingContext2D,
            colors: { line: '#000', cold: '#000', signal: '#000' },
            width: 600,
            height: 400,
            pointer: () => cursor,
            wander: () => cursor,
            onClick: (fn) => (click = fn),
            onResize: () => {},
            dispose: () => {},
            loop: (frame) => (draw = frame),
            still: false
        });
        const drawnWalls = () => {
            walls = 0;
            draw!(0);
            return walls;
        };
        const before = drawnWalls();
        click!(cursor);
        expect(Math.abs(drawnWalls() - before)).toBe(1);
    });
});

const CELL = 30;
const cellOf = (x: number, y: number) => `${Math.floor(x / CELL)},${Math.floor(y / CELL)}`;

/** A path that keeps its arrows (tail->tip, five calls each), so a stroke knows what it drew. */
class ArrowPath {
    arrows: { tail: { x: number; y: number }; tip: { x: number; y: number } }[] = [];
    private calls = 0;
    private tail = { x: 0, y: 0 };
    moveTo(x: number, y: number) {
        if (this.calls++ % 5 === 0) this.tail = { x, y };
    }
    lineTo(x: number, y: number) {
        if (this.calls++ % 5 === 1) this.arrows.push({ tail: this.tail, tip: { x, y } });
    }
}

type Mark = 'wall' | 'reward' | { style: string; alpha: number; angle: number; half: number };

/**
 * A running value iteration on a `width` × `height` hero, with a canvas that remembers what each cell shows (what the
 * visitor sees): `frame()` steps it once and returns how many arrows that frame stroked.
 */
function running(width: number, height: number, pointer: { x: number; y: number }, still = () => false) {
    vi.stubGlobal('Path2D', ArrowPath);
    const picture = new Map<string, Mark>();
    let stroked = 0;
    const ctx = {
        lineWidth: 0,
        fillStyle: '',
        strokeStyle: '',
        globalAlpha: 1,
        clearRect(x: number, y: number, w: number, h: number) {
            for (let cy = y; cy < y + h; cy += CELL)
                for (let cx = x; cx < x + w; cx += CELL) picture.delete(cellOf(cx, cy));
        },
        fillRect: (x: number, y: number) => picture.set(cellOf(x, y), 'wall'),
        beginPath() {},
        arc: (x: number, y: number) => picture.set(cellOf(x, y), 'reward'),
        fill() {},
        stroke(path: ArrowPath) {
            for (const { tail, tip } of path.arrows) {
                stroked++;
                picture.set(cellOf((tail.x + tip.x) / 2, (tail.y + tip.y) / 2), {
                    style: ctx.strokeStyle,
                    alpha: ctx.globalAlpha,
                    angle: Math.atan2(tip.y - tail.y, tip.x - tail.x),
                    half: Math.hypot(tip.x - tail.x, tip.y - tail.y) / 2
                });
            }
        }
    };
    const colors = { line: 'line', cold: 'cold', signal: 'signal' };
    let draw: ((t: number) => void) | undefined;
    valueIteration({
        ctx: ctx as unknown as CanvasRenderingContext2D,
        colors,
        width,
        height,
        pointer: () => pointer,
        wander: () => pointer,
        onClick: () => {},
        onResize: () => {},
        dispose: () => {},
        loop: (frame) => (draw = frame),
        get still() {
            return still();
        }
    });
    return {
        picture,
        colors,
        frame: () => {
            stroked = 0;
            draw!(0);
            return stroked;
        }
    };
}

describe('valueIteration on a wide hero', () => {
    afterEach(() => vi.unstubAllGlobals());

    it('reads "still" (a media query) a few times a frame, not once per cell', () => {
        let reads = 0;
        const { frame } = running(1440, 848, { x: 900, y: 400 }, () => (reads++, false));
        frame();
        reads = 0;
        frame();
        expect(reads).toBeLessThan(10);
    });

    it('caps the arrows drawn in a frame while the reward moves fast, and draws none once it rests', () => {
        const pointer = { x: 900, y: 400 };
        const { frame, picture } = running(1920, 1028, pointer);
        frame(); // the first frame draws everything
        let most = 0,
            rewards = new Set<number>();
        for (let k = 0; k < 90; k++) {
            pointer.x = 960 + 600 * Math.sin(k * 0.1);
            most = Math.max(most, frame());
            rewards.add([...picture.values()].filter((mark) => mark === 'reward').length);
        }
        expect(most).toBeLessThanOrEqual(400);
        expect([...rewards]).toEqual([1]); // the arrows wait, the reward never leaves a copy behind
        for (let k = 0; k < 150; k++) frame(); // the values settle and the arrows finish turning
        expect(frame()).toBe(0);
    });

    it('shows the same picture as a frame drawn in full, once the reward rests', () => {
        const pointer = { x: 900, y: 400 },
            twin = { ...pointer };
        const kept = running(1440, 848, pointer);
        const full = running(1440, 848, twin);
        for (let k = 0; k < 240; k++) {
            if (k < 90) pointer.x = twin.x = 720 + 500 * Math.sin(k * 0.1);
            kept.frame();
            full.colors.cold = k % 2 ? 'cold' : 'cold '; // a new colour every frame: drawn in full every frame
            full.frame();
        }
        expect(kept.picture.size).toBe(full.picture.size);
        for (const [cell, mark] of full.picture) {
            const seen = kept.picture.get(cell);
            if (typeof mark === 'string') {
                expect(seen, cell).toBe(mark);
                continue;
            }
            expect(seen, cell).toMatchObject({ style: mark.style.trim(), alpha: mark.alpha });
            const { angle, half } = seen as { angle: number; half: number };
            expect(Math.abs(Math.atan2(Math.sin(angle - mark.angle), Math.cos(angle - mark.angle))), cell).toBeLessThan(
                0.03
            );
            expect(Math.abs(half - mark.half), cell).toBeLessThan(0.25);
        }
    });

    it('draws every arrow again with the new colours after a theme change', () => {
        const { frame, colors } = running(1440, 848, { x: 900, y: 400 });
        for (let k = 0; k < 120; k++) frame();
        expect(frame()).toBe(0);
        colors.signal = 'new signal';
        expect(frame()).toBeGreaterThan(1000);
    });
});
