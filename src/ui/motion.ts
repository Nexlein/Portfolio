/** Built on first use, then kept (its `matches` follows the setting): Node-run modules import this file too. */
let reduce: MediaQueryList | undefined;

/** True when the visitor asked for less motion: nothing moves by itself, and pictures are drawn once. */
export function prefersReducedMotion(): boolean {
    reduce ??= window.matchMedia('(prefers-reduced-motion: reduce)');
    return reduce.matches;
}

/** Makes the browser apply pending styles now, so a class removed and added again restarts its animation or transition. */
export function reflow(el: HTMLElement): void {
    el.getBoundingClientRect();
}
