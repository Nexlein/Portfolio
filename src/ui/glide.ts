/**
 * In-page links glide to their section instead of jumping (about 0.7 s, eased). With reduced motion they jump
 * there at once. Either way the address bar gets the #hash in place of the current entry (Back leaves the page, it
 * does not step through sections), and the section takes focus for keyboard and screen reader users.
 */
import { prefersReducedMotion } from './motion';

const DURATION = 700;
const TAKEOVER = ['wheel', 'touchstart', 'keydown'];

/** Ends the glide under way, if any: a second link clicked mid-glide starts from where the first one stopped. */
let stopGlide: (() => void) | undefined;

/** Ease in and out (cubic): gentle start, gentle landing. */
export function ease(t: number): number {
    return t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;
}

/** The section takes the focus where it lies: the next Tab, and a screen reader, go on from there. */
function land(target: HTMLElement): void {
    target.tabIndex = -1;
    target.focus({ preventScroll: true });
}

function glideTo(target: HTMLElement): void {
    const margin = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
    const from = scrollY;
    const to = Math.max(0, target.getBoundingClientRect().top + scrollY - margin);
    const start = performance.now();
    stopGlide?.();
    if (prefersReducedMotion()) {
        scrollTo(0, to);
        land(target);
        return;
    }
    // The visitor takes over: a wheel, a touch or a key ends the glide where it is (it would fight them otherwise)
    let cancelled = false;
    const cancel = () => {
        cancelled = true;
        for (const type of TAKEOVER) removeEventListener(type, cancel);
        if (stopGlide === cancel) stopGlide = undefined;
    };
    stopGlide = cancel;
    for (const type of TAKEOVER) addEventListener(type, cancel, { once: true, passive: true });
    const step = (now: number) => {
        if (cancelled) return;
        const t = Math.min(1, (now - start) / DURATION);
        scrollTo(0, from + (to - from) * ease(t));
        if (t < 1) requestAnimationFrame(step);
        else {
            cancel(); // done: the same clean-up as a takeover
            land(target);
        }
    };
    requestAnimationFrame(step);
}

/** Make every in-page link inside `root` (the hero, the nav) glide. */
export function initGlide(root: ParentNode = document): void {
    root.addEventListener('click', (e) => {
        const link = (e.target as Element).closest<HTMLAnchorElement>('a[href^="#"]');
        const id = link?.getAttribute('href')?.slice(1);
        const target = id ? document.getElementById(id) : null;
        if (!link || !target || e.defaultPrevented) return;
        e.preventDefault();
        history.replaceState(null, '', `#${id}`);
        glideTo(target);
    });
}
