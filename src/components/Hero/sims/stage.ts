/**
 * What every hero simulation needs: a sized canvas, the theme's colours, the cursor over the hero, clicks on the
 * hero's empty space, and a frame loop that pauses off-screen, stops when the canvas is swapped out, and draws a
 * single still frame when nothing animates (reduced motion, the pause button).
 */
import { prefersReducedMotion } from '@/ui/motion';

/** Set by the hero's pause button: every frame loop holds still until it is cleared. */
let paused = false;
const isStill = () => paused || prefersReducedMotion();

/**
 * Simulations step once a frame, at most about 60 times a second: a 144 Hz screen would run them 2.4 times as fast,
 * for 2.4 times the work. A little under a 60 Hz frame, so a 60 Hz screen still steps on every one.
 */
const STEP_MS = 1000 / 64;
/** How early a frame may come and still step: frame times jitter by a millisecond or two. */
const EARLY_MS = 3;

/** The wake of every live loop, so that resuming (or turning reduced motion off) restarts them. */
const wakers = new Set<() => void>();

/** Hold every simulation still, or set them going again. */
export function pauseSims(on: boolean): void {
    paused = on;
    if (!on) wakers.forEach((wake) => wake());
}

export interface Point {
    x: number;
    y: number;
}

export interface Stage {
    ctx: CanvasRenderingContext2D;
    colors: { line: string; cold: string; signal: string };
    readonly width: number;
    readonly height: number;
    /** Cursor position over the hero, or null. */
    pointer: () => Point | null;
    /** A slow wandering point, for when nobody points. */
    wander: (t: number) => Point;
    /** Click on the hero's empty space (not on its links or buttons). */
    onClick: (fn: (p: Point) => void) => void;
    onResize: (fn: () => void) => void;
    /** Remove every listener and observer this stage added (the canvas is being swapped out). */
    dispose: () => void;
    /**
     * Run `frame` every animation frame, at most about 60 times a second, while on screen and the tab is shown; once
     * only while `still`.
     */
    loop: (frame: (t: number) => void) => void;
    /** True while nothing animates (reduced motion, the pause button): a simulation shows its finished picture. */
    readonly still: boolean;
}

export function stage(canvas: HTMLCanvasElement): Stage {
    const ctx = canvas.getContext('2d')!;
    const host = canvas.parentElement!;
    const colors = { line: '', cold: '', signal: '' };
    const read = () => {
        const s = getComputedStyle(host);
        colors.line = s.getPropertyValue('--line').trim();
        colors.cold = s.getPropertyValue('--cold').trim();
        colors.signal = s.getPropertyValue('--signal').trim();
    };
    const resizers: (() => void)[] = [];
    // When nothing animates, the picture is drawn again whenever the canvas is cleared or recoloured
    let drawOnce: (() => void) | undefined;
    const redraw = () => {
        if (isStill()) drawOnce?.();
    };
    let sized = '';
    const size = () => {
        const dpr = Math.min(1.5, devicePixelRatio || 1); // abstract art: no need for full Retina pixels
        const next = `${canvas.clientWidth}x${canvas.clientHeight}@${dpr}`;
        if (next === sized) return; // e.g. a phone's address bar sliding away: setting the size would clear the canvas
        sized = next;
        canvas.width = canvas.clientWidth * dpr;
        canvas.height = canvas.clientHeight * dpr;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        resizers.forEach((fn) => fn());
        redraw();
    };
    let pointer: Point | null = null;
    const local = (e: PointerEvent | MouseEvent): Point => {
        const r = canvas.getBoundingClientRect();
        return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    // Listeners live as long as this canvas: dispose() removes them when it is swapped out
    const life = new AbortController();
    const { signal } = life;
    host.addEventListener('pointermove', (e) => (pointer = local(e)), { signal });
    host.addEventListener('pointerleave', () => (pointer = null), { signal });
    window.addEventListener(
        'themechange',
        () => {
            read();
            redraw();
        },
        { signal }
    );
    // Resizing a canvas clears and reallocates it: once the window stops moving, not on every event
    let resizeTimer = 0;
    window.addEventListener(
        'resize',
        () => {
            clearTimeout(resizeTimer);
            resizeTimer = window.setTimeout(size, 120);
        },
        { signal }
    );
    signal.addEventListener('abort', () => clearTimeout(resizeTimer));
    let seen = true;
    let wake: (() => void) | undefined; // restarts the frame loop once it has stopped (set by `loop`)
    const visibility = new IntersectionObserver(([e]) => {
        if (!e) return;
        seen = e.isIntersecting;
        wake?.();
    });
    visibility.observe(canvas);
    signal.addEventListener('abort', () => visibility.disconnect());
    document.addEventListener('visibilitychange', () => wake?.(), { signal });
    // The setting can change mid-visit: loops hold still while it is on and start again when it is turned off
    matchMedia('(prefers-reduced-motion: reduce)').addEventListener(
        'change',
        () => {
            wake?.();
            redraw();
        },
        { signal }
    );
    read();
    size();

    return {
        ctx,
        colors,
        get width() {
            return canvas.clientWidth;
        },
        get height() {
            return canvas.clientHeight;
        },
        pointer: () => pointer,
        wander: (t) => ({
            x: canvas.clientWidth * (0.55 + 0.3 * Math.sin(t)),
            y: canvas.clientHeight * (0.42 + 0.25 * Math.sin(t * 1.7))
        }),
        onClick: (fn) =>
            host.addEventListener(
                'click',
                (e) => {
                    if ((e.target as Element).closest('a, button')) return;
                    fn(local(e));
                },
                { signal }
            ),
        onResize: (fn) => resizers.push(fn),
        dispose: () => life.abort(),
        loop: (frame) => {
            drawOnce = () => frame(performance.now());
            let running = false; // a frame is queued
            let due = -Infinity; // when the next step is due
            const tick = (t: number) => {
                // Scrolled away, tab hidden, paused, reduced motion turned on or replaced by another simulation:
                // stop asking for frames until `wake`
                if (!canvas.isConnected || !seen || document.hidden || isStill()) return void (running = false);
                if (t >= due - EARLY_MS) {
                    // A step after the last one was due, so a 144 Hz screen steps on every 2nd or 3rd frame and keeps
                    // the average; after a stall (or the first frame), a step from now
                    due = (t - due < STEP_MS ? due : t) + STEP_MS;
                    frame(t);
                }
                requestAnimationFrame(tick);
            };
            const restart = () => {
                if (running) return;
                running = true;
                requestAnimationFrame(tick);
            };
            wake = restart;
            wakers.add(restart);
            signal.addEventListener('abort', () => wakers.delete(restart));
            wake();
            if (isStill()) drawOnce(); // nothing will animate: it holds still, with something to show
        },
        get still() {
            return isStill();
        }
    };
}
