// Whether anything may move by itself: the visitor's pause (persisted, html.still) and their reduced-motion setting.

/**
 * True when the visitor asked for less motion: nothing moves by itself, and pictures are drawn once. A fresh query on
 * each call: a kept MediaQueryList stayed stale in WebKit when the setting changed during the visit.
 */
export function prefersReducedMotion(): boolean {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * localStorage key set (to '1') while the visitor holds every animation paused (a pause button); removed when
 * they set them going again. The head script (vite-plugins/shared-head.ts) reads it too, and marks html.still before
 * the first paint, so CSS loops never start.
 */
export const PAUSE_KEY = 'motion-paused';

/** Fired on window when the pause is switched. */
const PAUSE_EVENT = 'motionpause';

/** True while the visitor holds every animation paused: html.still, which the head script sets from storage. */
export function motionPaused(): boolean {
    return document.documentElement.classList.contains('still');
}

/** Pause every animation on the site (`true`) or set them going again, remembered for the next pages and visits. */
export function pauseMotion(paused: boolean): void {
    document.documentElement.classList.toggle('still', paused);
    try {
        if (paused) localStorage.setItem(PAUSE_KEY, '1');
        else localStorage.removeItem(PAUSE_KEY);
    } catch {
        // Storage blocked: the pause holds on this page, it just isn't remembered
    }
    window.dispatchEvent(new Event(PAUSE_EVENT));
}

/** The pause as stored: another page may have switched it since this one was drawn (the back button restores it). */
export function storedPause(): boolean {
    try {
        return !!localStorage.getItem(PAUSE_KEY);
    } catch {
        return false;
    }
}

/**
 * True when nothing may move by itself: the visitor paused animations here, or asked their system for less motion.
 * Loops, timers and videos check this; effects that only follow the visitor's own input check prefersReducedMotion().
 */
export function holdStill(): boolean {
    return motionPaused() || prefersReducedMotion();
}

/** Run `fn` whenever holdStill() may have changed: the pause switched, or reduced motion turned on or off mid-visit. */
export function onStillChange(fn: () => void, signal?: AbortSignal): void {
    window.addEventListener(PAUSE_EVENT, fn, { signal });
    window.matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', fn, { signal });
}

/** Makes the browser apply pending styles now, so a class removed and added again restarts its animation or transition. */
export function reflow(el: HTMLElement): void {
    el.getBoundingClientRect();
}
