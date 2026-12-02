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

export function valueIteration(s: Stage): void {
    const { ctx, colors } = s;
    let cols = 0,
        rows = 0,
        V = new Float32Array(0),
        angle = new Float32Array(0),
        wall = new Uint8Array(0);
    let goal = { x: 0, y: 0 };

    const grid = () => {
        cols = Math.ceil(s.width / CELL);
        rows = Math.ceil(s.height / CELL);
        V = new Float32Array(cols * rows);
        angle = new Float32Array(cols * rows);
        wall = new Uint8Array(cols * rows);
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
                    angle[i] = was + (s.still ? d : d * 0.25); // ease the arrows toward the new decision
                }
            }
    };

    // Arrows are batched: one path per (colour, brightness) bucket instead of a save/rotate/stroke per arrow
    const LEVELS = 8;
    const draw = () => {
        ctx.clearRect(0, 0, s.width, s.height);
        ctx.lineWidth = 1.6;
        ctx.fillStyle = colors.line;
        ctx.globalAlpha = 1;
        const buckets = Array.from({ length: 2 * LEVELS }, () => new Path2D());
        for (let y = 0; y < rows; y++)
            for (let x = 0; x < cols; x++) {
                const i = y * cols + x;
                if (wall[i]) {
                    ctx.fillRect(x * CELL + 3, y * CELL + 3, CELL - 6, CELL - 6);
                    continue;
                }
                const v = V[i]!;
                // The reward cell has no arrow: the dot drawn there would not fully cover it
                if (v <= 0 || (x === goal.x && y === goal.y)) continue;
                const root = Math.sqrt(v),
                    half = (5 + 8 * root) / 2,
                    turn = angle[i]!,
                    c = Math.cos(turn),
                    n = Math.sin(turn),
                    cx = x * CELL + CELL / 2,
                    cy = y * CELL + CELL / 2,
                    tipX = cx + c * half,
                    tipY = cy + n * half,
                    // barbs: 3px back along the arrow, 3px to either side
                    bx = tipX - c * 3,
                    by = tipY - n * 3;
                // Values stay in (0, 1] (1 at the reward, discounted from there): the bucket is one of the 2 × LEVELS
                const path = buckets[(v > 0.55 ? LEVELS : 0) + Math.round(root * (LEVELS - 1))]!;
                path.moveTo(cx - c * half, cy - n * half);
                path.lineTo(tipX, tipY);
                path.lineTo(bx + n * 3, by - c * 3);
                path.moveTo(tipX, tipY);
                path.lineTo(bx - n * 3, by + c * 3);
            }
        buckets.forEach((path, k) => {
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
