// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { holdStill, motionPaused, onStillChange, PAUSE_KEY, pauseMotion, storedPause } from './motion';

/** The system's reduced-motion setting, and a way to change it mid-visit (fires the media query's change listeners). */
function system(reduce: boolean) {
    const listeners: (() => void)[] = [];
    const state = { reduce };
    vi.spyOn(window, 'matchMedia').mockImplementation(
        () =>
            ({
                get matches() {
                    return state.reduce;
                },
                addEventListener: (_type: string, fn: () => void, options?: { signal?: AbortSignal }) => {
                    listeners.push(fn);
                    options?.signal?.addEventListener('abort', () => listeners.splice(listeners.indexOf(fn), 1));
                }
            }) as unknown as MediaQueryList
    );
    return (next: boolean) => {
        state.reduce = next;
        listeners.forEach((fn) => fn());
    };
}

const still = () => document.documentElement.classList.contains('still');

describe('the site-wide pause', () => {
    beforeEach(() => {
        localStorage.clear();
        document.documentElement.classList.remove('still');
    });
    afterEach(() => {
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
    });

    it('is off until the visitor pauses', () => {
        system(false);
        expect(motionPaused()).toBe(false);
        expect(storedPause()).toBe(false);
        expect(holdStill()).toBe(false);
    });

    it('marks html.still and remembers the pause, then clears both when lifted', () => {
        system(false);
        pauseMotion(true);
        expect(still()).toBe(true);
        expect(motionPaused()).toBe(true);
        expect(localStorage.getItem(PAUSE_KEY)).toBe('1');
        expect(storedPause()).toBe(true);
        expect(holdStill()).toBe(true);
        pauseMotion(false);
        expect(still()).toBe(false);
        expect(localStorage.getItem(PAUSE_KEY)).toBeNull();
        expect(holdStill()).toBe(false);
    });

    it('reads html.still, the class the head script sets from storage before the first paint', () => {
        system(false);
        document.documentElement.classList.add('still');
        expect(motionPaused()).toBe(true);
        expect(holdStill()).toBe(true);
    });

    it('holds still under reduced motion without a pause', () => {
        system(true);
        expect(motionPaused()).toBe(false);
        expect(holdStill()).toBe(true);
    });

    it('tells running loops at once, on a pause and on a change of the reduced-motion setting', () => {
        const setReduced = system(false);
        const life = new AbortController();
        const seen: boolean[] = [];
        onStillChange(() => seen.push(holdStill()), life.signal);
        pauseMotion(true);
        pauseMotion(false);
        setReduced(true);
        setReduced(false);
        expect(seen).toEqual([true, false, true, false]);
        life.abort();
        pauseMotion(true);
        setReduced(true);
        expect(seen).toHaveLength(4);
    });

    it('still pauses this page when the browser blocks storage', () => {
        system(false);
        vi.stubGlobal('localStorage', {
            getItem: () => {
                throw new DOMException('denied', 'SecurityError');
            },
            setItem: () => {
                throw new DOMException('denied', 'SecurityError');
            },
            removeItem: () => {
                throw new DOMException('denied', 'SecurityError');
            }
        });
        const heard = vi.fn();
        const life = new AbortController();
        onStillChange(heard, life.signal);
        expect(() => pauseMotion(true)).not.toThrow();
        expect(motionPaused()).toBe(true);
        expect(storedPause()).toBe(false);
        expect(heard).toHaveBeenCalledOnce();
        life.abort();
        pauseMotion(false);
    });
});
