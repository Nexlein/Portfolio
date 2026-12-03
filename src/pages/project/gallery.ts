import { reflow } from '@/ui/motion';

/** How far a finger must travel sideways, in CSS pixels, before a swipe turns the gallery. */
const SWIPE = 40;

/**
 * A sideways swipe on the picture calls `turn` with +1 (to the next) or -1. The picture lets the browser keep vertical
 * scrolling and pinch zoom (`touch-action` in project.css), so an upward swipe still scrolls the page. A mouse is left
 * out: it drags the picture as before. The swipe adds no motion of its own: the change is the gallery's fade, which
 * reduced motion already turns off.
 */
function onSwipe(frame: HTMLElement, turn: (step: number) => void): void {
    let start: { id: number; x: number; y: number } | null = null;
    frame.addEventListener('pointerdown', (e) => {
        start = e.pointerType === 'mouse' ? null : { id: e.pointerId, x: e.clientX, y: e.clientY };
    });
    frame.addEventListener('pointercancel', () => (start = null));
    frame.addEventListener('pointerup', (e) => {
        if (!start || e.pointerId !== start.id) return;
        const dx = e.clientX - start.x;
        const dy = e.clientY - start.y;
        start = null;
        if (Math.abs(dx) >= SWIPE && Math.abs(dx) > Math.abs(dy)) turn(dx < 0 ? 1 : -1);
    });
}

/** Gallery on a project page: arrows, dots, arrow keys, a swipe and a "2 / 4" counter. One image shows at a time. */
export function initGallery(gallery: HTMLElement): void {
    const images = [...gallery.querySelectorAll<HTMLImageElement>('img')];
    const dots = [...gallery.querySelectorAll<HTMLButtonElement>('.gallery-dots button')];
    const count = gallery.querySelector<HTMLElement>('.gallery-count')!;
    let current = 0;

    const show = (i: number) => {
        current = (i + images.length) % images.length;
        // Pictures start hidden and unfetched (lazy + hidden): the one shown and its two neighbours are let in, so the
        // next click is instant and the others cost nothing
        for (const k of [current, current - 1, current + 1])
            images[(k + images.length) % images.length]!.hidden = false;
        reflow(gallery); // render the unhidden one at opacity 0 first, so it fades in
        images.forEach((img, k) => {
            img.classList.toggle('active', k === current);
            img.setAttribute('aria-hidden', String(k !== current)); // a screen reader reads the one shown, not all of them
        });
        dots.forEach((d, k) =>
            k === current ? d.setAttribute('aria-current', 'true') : d.removeAttribute('aria-current')
        );
        count.textContent = `${current + 1} / ${images.length}`;
    };

    show(0); // lets the neighbours of the first picture in

    gallery.querySelector('.prev')!.addEventListener('click', () => show(current - 1));
    gallery.querySelector('.next')!.addEventListener('click', () => show(current + 1));
    dots.forEach((d, k) => d.addEventListener('click', () => show(k)));
    gallery.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowLeft') show(current - 1);
        if (e.key === 'ArrowRight') show(current + 1);
    });
    onSwipe(gallery.querySelector<HTMLElement>('.gallery-frame')!, (step) => show(current + step));
}
