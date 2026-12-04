import { i18n } from '@/core/i18n';
import { holdStill, motionPaused, onStillChange, pauseMotion, prefersReducedMotion } from '@/ui/motion';
import { runSim, SIMS } from './sims';

/**
 * Hero: a live simulation behind the words (a random one per visit, a dot per simulation to switch), a pause button
 * for everything that moves on its own (WCAG 2.2.2: the site-wide pause in src/ui/motion.ts), and a gentle exit as
 * the page scrolls (the field recedes, the words lift away).
 */
export function initHero(): void {
    const hero = document.querySelector<HTMLElement>('.hero');
    if (!hero) return;
    const hint = hero.querySelector<HTMLElement>('.hero-hint')!,
        pager = hero.querySelector<HTMLElement>('.hero-pager')!,
        copy = hero.querySelector<HTMLElement>('.hero-copy')!;
    let current = Math.floor(Math.random() * SIMS.length);
    let stop: (() => void) | undefined;
    // Scroll progress is a layout read: measure it once, and again when the window changes
    let height = hero.offsetHeight;
    let field = hero.querySelector('canvas')!;

    // One dot per simulation: the lit one is running, the others switch to it
    const dots = SIMS.map((sim, index) => {
        const dot = document.createElement('button');
        const label = i18n.t(`home.hero.sims.${sim.id}.name`);
        dot.type = 'button';
        dot.className = 'hero-dot';
        dot.title = label;
        dot.setAttribute('aria-label', label);
        dot.addEventListener('click', () => index !== current && show((current = index), true));
        pager.append(dot);
        return dot;
    });

    const show = (index: number, swap: boolean) => {
        const sim = SIMS[index];
        if (!sim) return; // index is a dot's, or the random pick: always one of SIMS
        const old = field;
        const canvas = swap ? document.createElement('canvas') : old;
        canvas.className = 'hero-field';
        canvas.dataset.sim = sim.id;
        if (swap) {
            canvas.classList.add('incoming');
            canvas.setAttribute('aria-hidden', 'true');
            canvas.style.transform = old.style.transform;
            old.replaceWith(canvas);
            requestAnimationFrame(() => canvas.classList.remove('incoming'));
        }
        stop?.();
        stop = runSim(sim, canvas);
        field = canvas;
        dots.forEach((dot, k) => dot.setAttribute('aria-pressed', String(k === index)));
        hint.textContent = i18n.t(`home.hero.sims.${sim.id}.hint`);
    };
    initCue(hero);
    show(current, false);
    // Screen readers hear the hint when the visitor switches, not when the page loads: it turns live once it holds the
    // first text, so it is a live region already when a switch changes it (one made live and changed at once often
    // goes unheard)
    hint.setAttribute('aria-live', 'polite');
    pager.hidden = false;

    const pause = document.createElement('button');
    pause.type = 'button';
    pause.className = 'hero-pause';
    pause.title = i18n.t('home.hero.pause');
    pause.setAttribute('aria-label', i18n.t('home.hero.pause'));
    // The pause is site-wide: switched from another button, this one follows
    const sync = () => pause.setAttribute('aria-pressed', String(motionPaused()));
    pause.addEventListener('click', () => pauseMotion(!motionPaused()));
    onStillChange(sync);
    sync();
    pager.append(pause);
    rotateTitle(hero);
    let ticking = false;
    let progress = 0;
    window.addEventListener('resize', () => (height = hero.offsetHeight), { passive: true });
    window.addEventListener(
        'scroll',
        () => {
            if (ticking) return;
            // Asked for when the page loaded or during the visit: reduced motion puts the words and the field back at
            // rest, and holds them there
            if (prefersReducedMotion()) {
                if (progress) {
                    progress = 0;
                    field.style.transform = '';
                    copy.style.transform = '';
                    copy.style.opacity = '';
                }
                return;
            }
            ticking = true;
            requestAnimationFrame(() => {
                const p = Math.min(1, scrollY / height);
                ticking = false;
                if (p === 1 && progress === 1) return; // already scrolled away: nothing left to move
                progress = p;
                field.style.transform = `translateY(${p * 90}px) scale(${1 + p * 0.06})`;
                copy.style.transform = `translateY(${p * -50}px)`;
                copy.style.opacity = String(1 - p * 1.15);
            });
        },
        { passive: true }
    );
}

/**
 * The title's second line cycles through a few ways to finish the sentence (not while paused or with reduced motion,
 * the tab is hidden or the hero is scrolled away). Screen readers keep the first wording: a heading that changes under
 * them is confusing.
 */
function rotateTitle(hero: HTMLElement): void {
    const line = hero.querySelector<HTMLElement>('[data-i18n="home.hero.title2"]');
    if (!line) return;
    const spoken = document.createElement('span');
    spoken.className = 'sr-only';
    spoken.textContent = line.textContent;
    line.after(spoken);
    line.setAttribute('aria-hidden', 'true');
    const keys = ['title2', 'title2b', 'title2c'];
    let index = 0;
    window.setInterval(() => {
        if (holdStill() || document.hidden || scrollY > hero.offsetHeight / 2) return;
        line.classList.add('cycling', 'out');
        window.setTimeout(() => {
            index = (index + 1) % keys.length;
            line.textContent = i18n.t(`home.hero.${keys[index]}`);
            line.classList.remove('out');
        }, 450);
    }, 4200);
}

/** The scroll cue fades out as the visitor starts to scroll. */
function initCue(hero: HTMLElement): void {
    const cue = hero.querySelector<HTMLElement>('.scroll-cue');
    if (!cue) return;
    window.addEventListener(
        'scroll',
        () => {
            const left = Math.max(0, 1 - scrollY / 120);
            cue.style.opacity = String(left);
            cue.style.visibility = left ? '' : 'hidden'; // gone from sight, gone from the Tab order
        },
        { passive: true }
    );
}
