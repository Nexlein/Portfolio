// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { stage } from './stage';

/**
 * Runs a stage's frame loop for `seconds` on a screen refreshing `hz` times a second, each frame `jitter` ms early or
 * late in turn; returns how many frames it asked for and how many times the simulation stepped.
 */
function run(hz: number, seconds: number, jitter = 0): { frames: number; steps: number } {
    document.body.innerHTML = '<div><canvas></canvas></div>';
    const canvas = document.querySelector('canvas')!;
    vi.spyOn(canvas, 'getContext').mockReturnValue({ setTransform() {} } as unknown as CanvasRenderingContext2D);
    let queued: FrameRequestCallback[] = [];
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => queued.push(cb));
    const s = stage(canvas);
    let steps = 0;
    s.loop(() => steps++);
    const frames = hz * seconds;
    for (let k = 1; k <= frames; k++) {
        const due = queued;
        queued = [];
        for (const cb of due) cb((k * 1000) / hz + (k % 2 ? jitter : -jitter));
    }
    s.dispose();
    return { frames, steps };
}

describe('stage frame loop', () => {
    afterEach(() => {
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
    });

    it('steps on every frame of a 60 Hz screen, even when frame times jitter', () => {
        for (const jitter of [0, 1.5]) {
            const { frames, steps } = run(60, 2, jitter);
            expect(steps).toBe(frames);
        }
    });

    it('steps about 60 times a second on a faster screen, not once a frame', () => {
        for (const hz of [120, 144, 240]) {
            const { steps } = run(hz, 2);
            expect(steps / 2).toBeGreaterThanOrEqual(55);
            expect(steps / 2).toBeLessThanOrEqual(65);
        }
    });
});
