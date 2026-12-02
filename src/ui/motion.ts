/**
 * True when the visitor asked for less motion: nothing moves by itself, and pictures are drawn once. A fresh query on
 * each call: a kept MediaQueryList stayed stale in WebKit when the setting changed during the visit.
 */
export function prefersReducedMotion(): boolean {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Makes the browser apply pending styles now, so a class removed and added again restarts its animation or transition. */
export function reflow(el: HTMLElement): void {
    el.getBoundingClientRect();
}
