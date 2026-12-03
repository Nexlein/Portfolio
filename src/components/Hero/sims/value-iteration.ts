/**
 * Value iteration on a grid: every cell's arrow points along the best path to the reward (the cursor).
 * A click toggles a wall and the policy re-plans around it.
 */
import { seeded } from '@/core/seeded';
import type { Stage } from './stage';

const CELL = 30;
const GAMMA = 0.95;
const DIRS = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1]
] as const;
/** What a cell shows on the canvas besides an arrow (an arrow shows as its bucket, 0 or more). */
const EMPTY = -1,
    WALL = -2,
    REWARD = -3;
/** How far an arrow may grow (px) or turn (radians) from its drawn picture before it is drawn again: under a pixel. */
const DRIFT_PX = 0.2,
    DRIFT_RAD = 0.02;
/**
 * Most arrows drawn again in one frame. A wide hero has about 1,300 (1440 px) to 2,200 (1920 px), and a fast-moving
 * reward turns half of them at once: stroking them all made frames late on slower machines.
 */
const MAX_ARROWS = 400;

export function valueIteration(s: Stage): void {
    const { ctx, colors } = s;
    let cols = 0,
        rows = 0,
        V = new Float32Array(0),
        angle = new Float32Array(0),
        wall = new Uint8Array(0);
    let goal = { x: 0, y: 0 };
    // The picture each cell shows on the canvas; `stale` until a new grid is drawn in full
    let shown = new Int8Array(0),
        shownHalf = new Float32Array(0),
        shownTurn = new Float32Array(0),
        stale = true,
        firstRow = 0;

    const grid = () => {
        cols = Math.ceil(s.width / CELL);
        rows = Math.ceil(s.height / CELL);
        V = new Float32Array(cols * rows);
        angle = new Float32Array(cols * rows);
        wall = new Uint8Array(cols * rows);
        shown = new Int8Array(cols * rows);
        shownHalf = new Float32Array(cols * rows);
        shownTurn = new Float32Array(cols * rows);
        stale = true;
        // Short wall segments, seeded so the layout is stable, make the policy bend around obstacles
        const rnd = seeded(7);
        for (let k = 0; k < (cols * rows) / 40; k++) {
            const x = Math.floor(rnd() * cols),
                y = Math.floor(rnd() * rows),
                horizontal = rnd() > 0.5;
            for (let i = 0; i < 4; i++) {
                const cx = x + (horizontal ? i : 0),
                    cy = y + (horizontal ? 0 : i);
                if (cx < cols && cy < rows) wall[cy * cols + cx] = 1;
            }
        }
        // The old reward cell may not exist on the new grid (a phone turned upright): put it back where it starts
        setGoal({ x: s.width * 0.7, y: s.height * 0.35 });
    };

    const sweep = () => {
        // Ease the arrows toward the new decision, or turn them at once for a still picture. Read once a sweep, not once
        // a cell: `still` asks matchMedia, which cost more than the whole sweep
        const ease = s.still ? 1 : 0.25;
        for (let y = 0; y < rows; y++)
            for (let x = 0; x < cols; x++) {
                const i = y * cols + x;
                if (wall[i]) continue;
                if (x === goal.x && y === goal.y) {
                    V[i] = 1;
                    continue;
                }
                let best = 0,
                    bx = 0,
                    by = 0;
                for (const [dx, dy] of DIRS) {
                    const nx = x + dx,
                        ny = y + dy;
                    if (nx < 0 || ny < 0 || nx >= cols || ny >= rows || wall[ny * cols + nx]) continue;
                    const v = GAMMA * V[ny * cols + nx]! * (dx && dy ? 0.98 : 1); // inside the grid: checked above
                    if (v > best) {
                        best = v;
                        bx = dx;
                        by = dy;
                    }
                }
                V[i] = best;
                if (best > 0) {
                    const was = angle[i]!; // i is a cell of the grid, like every index of V, angle and wall here
                    const d = Math.atan2(Math.sin(Math.atan2(by, bx) - was), Math.cos(Math.atan2(by, bx) - was));
                    angle[i] = was + d * ease;
                }
            }
    };

    // Arrows are batched: one path per (colour, brightness) bucket instead of a save/rotate/stroke per arrow. Every
    // drawing stays inside its cell, so a frame clears and draws again only the cells whose picture changed: on a wide
    // screen most arrows hold still from one frame to the next, and stroking them all again took the whole frame
    const LEVELS = 8;
    const buckets = Array.from<Path2D | undefined>({ length: 2 * LEVELS });
    const inked = { line: '', cold: '', signal: '' }; // the colours on the canvas: a theme change draws everything again
    const draw = () => {
        const full =
            stale ||
            s.still ||
            inked.line !== colors.line ||
            inked.cold !== colors.cold ||
            inked.signal !== colors.signal;
        if (full) {
            ctx.clearRect(0, 0, s.width, s.height);
            shown.fill(EMPTY);
            Object.assign(inked, colors);
            stale = false;
        }
        ctx.lineWidth = 1.6;
        ctx.fillStyle = colors.line;
        ctx.globalAlpha = 1;
        buckets.fill(undefined);
        // At most MAX_ARROWS arrows a frame: the others wait for the next one, which starts on the row this one ran out
        let budget = full ? Infinity : MAX_ARROWS,
            ranOut = -1;
        for (let k = 0; k < rows; k++) {
            const y = (k + firstRow) % rows;
            for (let x = 0; x < cols; x++) {
                const i = y * cols + x,
                    left = x * CELL,
                    top = y * CELL;
                // Walls and the reward are few, and a click can put one on the other: both are drawn on every frame
                if (wall[i] || (x === goal.x && y === goal.y)) {
                    if (!full) ctx.clearRect(left, top, CELL, CELL);
                    if (wall[i]) ctx.fillRect(left + 3, top + 3, CELL - 6, CELL - 6);
                    shown[i] = wall[i] ? WALL : REWARD; // the reward cell has no arrow: the dot would not fully cover it
                    continue;
                }
                const v = V[i]!;
                if (v <= 0) {
                    if (shown[i] !== EMPTY) ctx.clearRect(left, top, CELL, CELL);
                    shown[i] = EMPTY;
                    continue;
                }
                const root = Math.sqrt(v),
                    half = (5 + 8 * root) / 2,
                    turn = angle[i]!,
                    // Values stay in (0, 1] (1 at the reward, discounted from there): one of the 2 × LEVELS buckets
                    bucket = (v > 0.55 ? LEVELS : 0) + Math.round(root * (LEVELS - 1));
                // Drawn already, within a fraction of a pixel: left as it is
                if (
                    shown[i] === bucket &&
                    Math.abs(half - shownHalf[i]!) < DRIFT_PX &&
                    Math.abs(turn - shownTurn[i]!) < DRIFT_RAD
                )
                    continue;
                if (!budget) {
                    // Its arrow can wait, not a wall just removed or the reward's old dot: those go now
                    if (shown[i]! < EMPTY) ctx.clearRect(left, top, CELL, CELL);
                    shown[i] = Math.max(shown[i]!, EMPTY);
                    if (ranOut < 0) ranOut = y;
                    continue;
                }
                budget--;
                if (shown[i] !== EMPTY) ctx.clearRect(left, top, CELL, CELL);
                shown[i] = bucket;
                shownHalf[i] = half;
                shownTurn[i] = turn;
                const c = Math.cos(turn),
                    n = Math.sin(turn),
                    cx = left + CELL / 2,
                    cy = top + CELL / 2,
                    tipX = cx + c * half,
                    tipY = cy + n * half,
                    // barbs: 3px back along the arrow, 3px to either side
                    bx = tipX - c * 3,
                    by = tipY - n * 3;
                const path = (buckets[bucket] ??= new Path2D());
                path.moveTo(cx - c * half, cy - n * half);
                path.lineTo(tipX, tipY);
                path.lineTo(bx + n * 3, by - c * 3);
                path.moveTo(tipX, tipY);
                path.lineTo(bx - n * 3, by + c * 3);
            }
        }
        firstRow = ranOut < 0 ? 0 : ranOut;
        buckets.forEach((path, k) => {
            if (!path) return;
            const level = k % LEVELS;
            ctx.strokeStyle = k >= LEVELS ? colors.signal : colors.cold;
            ctx.globalAlpha = 0.25 + 0.75 * (level / (LEVELS - 1));
            ctx.stroke(path);
        });
        ctx.globalAlpha = 1;
        ctx.fillStyle = colors.signal;
        ctx.beginPath();
        ctx.arc(goal.x * CELL + CELL / 2, goal.y * CELL + CELL / 2, 6, 0, Math.PI * 2);
        ctx.fill();
    };

    const setGoal = (p: { x: number; y: number }) => {
        const x = Math.max(0, Math.min(cols - 1, Math.floor(p.x / CELL))),
            y = Math.max(0, Math.min(rows - 1, Math.floor(p.y / CELL)));
        if (!wall[y * cols + x]) goal = { x, y };
    };

    s.onClick((p) => {
        const x = Math.floor(p.x / CELL),
            y = Math.floor(p.y / CELL);
        // The reward stays free when it holds still. Otherwise it is under the cursor, so that is where a click lands
        if (s.still && x === goal.x && y === goal.y) return;
        const i = y * cols + x;
        wall[i] = wall[i] ? 0 : 1;
        V[i] = 0;
        if (s.still) {
            for (let k = 0; k < cols + rows; k++) sweep();
            draw();
        }
    });
    s.onResize(grid);
    grid();

    let t = 0;
    s.loop(() => {
        if (s.still) {
            for (let k = 0; k < cols + rows; k++) sweep();
            return draw();
        }
        setGoal(s.pointer() ?? s.wander((t += 0.004)));
        sweep();
        sweep();
        draw();
    });
}
