import { motionPaused, onStillChange, pauseMotion, storedPause } from '@/ui/motion';
import { paintBar, THEMES, type Theme } from './themes';

const stored = (key: string) => {
    try {
        return localStorage.getItem(key);
    } catch {
        return null;
    }
};

const store = (key: string, value: string) => {
    try {
        localStorage.setItem(key, value);
    } catch {
        // Storage blocked: the choice still applies to this page, it just isn't remembered
    }
};

/**
 * Behaviour of the build-time nav: a pill that slides to the hovered link and rests on the section in view, the
 * section menu of narrow screens, the theme menu, the pause button, and the language switch: it remembers a language
 * picked by hand (the head script goes by it before the browser's) and opens the other language where the visitor is.
 */
export function initNav(): void {
    const nav = document.querySelector<HTMLElement>('#nav nav');
    if (!nav) return;
    initPill(nav);
    initSections(nav);
    initThemes(nav);
    initPause(nav);
    initProgress();
    nav.querySelectorAll<HTMLAnchorElement>('[data-lang]').forEach((a) =>
        a.addEventListener('click', () => {
            store('lang', a.dataset.lang!);
            a.hash = placeHash();
        })
    );
}

/**
 * Where the visitor is, as a #hash the same page in another language understands (both share their ids): the section
 * across the middle of the screen, else the address's own #target. The first section (the hero) is the top of the
 * page and needs none.
 */
export function placeHash(doc: Document = document): string {
    const middle = innerHeight / 2;
    const sections = [...doc.querySelectorAll<HTMLElement>('main section[id]')];
    const here = sections.find((s) => {
        const { top, bottom } = s.getBoundingClientRect();
        return top <= middle && bottom > middle;
    });
    if (!here) return doc.location.hash;
    return here === sections[0] ? '' : `#${here.id}`;
}

/**
 * At 768px and below the section links fold into a drop-down under a button (Nav.css): a disclosure, so the links stay
 * links and Tab walks them. Escape or a press outside closes it and gives the focus back to the button; following a
 * link closes it too. Wider screens never show the button, and without JavaScript the links stay in the bar.
 */
function initSections(nav: HTMLElement): void {
    const button = nav.querySelector<HTMLButtonElement>('.nav-menu-btn');
    const panel = nav.querySelector<HTMLElement>('.nav-sections');
    if (!button || !panel) return;
    const inside = (node: EventTarget | null) =>
        node instanceof Node && (button.contains(node) || panel.contains(node));
    const isOpen = () => button.getAttribute('aria-expanded') === 'true';
    const setOpen = (open: boolean) => {
        button.setAttribute('aria-expanded', String(open));
        panel.classList.toggle('open', open);
    };

    button.addEventListener('click', () => setOpen(!isOpen()));
    panel.addEventListener('click', (e) => {
        if ((e.target as Element).closest('a')) setOpen(false); // the glide (or the next page) takes it from here
    });
    document.addEventListener('keydown', (e) => {
        if (e.key !== 'Escape' || !isOpen()) return;
        setOpen(false);
        button.focus();
    });
    // A press outside closes the menu. If the focus was in it and the press put it nowhere (on text, say), it goes
    // back to the button rather than to the top of the page; a press on a link or a button keeps its own focus
    let refocus = false;
    document.addEventListener('pointerdown', (e) => {
        refocus = false;
        if (!isOpen() || inside(e.target)) return;
        refocus = inside(document.activeElement);
        setOpen(false);
    });
    document.addEventListener('click', () => {
        if (refocus && (!document.activeElement || document.activeElement === document.body)) button.focus();
        refocus = false;
    });
    // Tab past the last link, or Shift+Tab before the button: the menu has nothing left to offer
    nav.addEventListener('focusout', (e) => {
        if (isOpen() && e.relatedTarget && !inside(e.relatedTarget)) setOpen(false);
    });
    // Widened past 768px, the links are back in the bar: nothing stays open behind a hidden button
    matchMedia('(width > 768px)').addEventListener('change', (e) => e.matches && setOpen(false));
    window.addEventListener('pageshow', (e) => e.persisted && setOpen(false));
}

/**
 * The pause button: holds every animation on the site still, on this page and the next ones (src/ui/motion.ts). Its
 * name stays; aria-pressed tells whether the pause is on. The hero's own button switches the same pause.
 */
function initPause(nav: HTMLElement): void {
    const button = nav.querySelector<HTMLButtonElement>('.nav-pause');
    if (!button) return;
    const sync = () => button.setAttribute('aria-pressed', String(motionPaused()));
    button.addEventListener('click', () => pauseMotion(!motionPaused()));
    onStillChange(sync);
    // The back button can restore a page as it was left: it missed a pause switched on another page
    window.addEventListener('pageshow', (e) => {
        if (e.persisted && storedPause() !== motionPaused()) pauseMotion(storedPause());
    });
    sync();
}

/** A thin line under the bar: how far down the page the visitor is. */
function initProgress(): void {
    const bar = document.querySelector<HTMLElement>('.nav-progress');
    if (!bar) return;
    let ticking = false;
    const update = () => {
        const max = document.documentElement.scrollHeight - innerHeight;
        bar.style.transform = `scaleX(${max > 0 ? Math.min(1, scrollY / max) : 0})`;
        ticking = false;
    };
    window.addEventListener(
        'scroll',
        () => {
            if (ticking) return;
            ticking = true;
            requestAnimationFrame(update);
        },
        { passive: true }
    );
    window.addEventListener('resize', update);
    update();
}

function initPill(nav: HTMLElement): void {
    const pill = nav.querySelector<HTMLElement>('.nav-pill')!;
    const links = [...nav.querySelectorAll<HTMLAnchorElement>('.nav-link')];
    let active: HTMLAnchorElement | null = null;
    // A tap leaves :hover stuck on a touch screen: only a real pointer holds the pill
    const hovering = () => matchMedia('(hover: hover)').matches && nav.matches(':hover');
    const moveTo = (a: HTMLAnchorElement | null) => {
        pill.classList.toggle('on', !!a && a.offsetWidth > 0);
        if (!a || !a.offsetWidth) return;
        pill.style.width = `${a.offsetWidth + 24}px`;
        pill.style.transform = `translateX(${a.offsetLeft - 12}px)`;
    };
    links.forEach((a) => a.addEventListener('pointerenter', () => moveTo(a)));
    nav.addEventListener('pointerleave', () => moveTo(active));

    const sections = links.map((a) => document.getElementById(a.dataset.section!)).filter((s): s is HTMLElement => !!s);
    // The section under the middle of the screen is the current one; between sections (the hero, the footer) none is
    const inView = new Set<string>();
    const spy = new IntersectionObserver(
        (entries) => {
            entries.forEach((e) => (e.isIntersecting ? inView.add(e.target.id) : inView.delete(e.target.id)));
            active = links.find((a) => inView.has(a.dataset.section!)) ?? null;
            // aria-current="" means false to screen readers: the value has to be spelled out
            links.forEach((a) =>
                a === active ? a.setAttribute('aria-current', 'location') : a.removeAttribute('aria-current')
            );
            if (!hovering()) moveTo(active);
        },
        { rootMargin: '-45% 0px -50% 0px' }
    );
    sections.forEach((s) => spy.observe(s));

    // The pill is measured in pixels: measure again once the web font is in and when the window changes
    const rest = () => hovering() || moveTo(active);
    window.addEventListener('resize', rest);
    void document.fonts?.ready.then(rest);
}

const currentTheme = () => document.documentElement.dataset.theme as Theme;

function initThemes(nav: HTMLElement): void {
    const wrap = nav.querySelector<HTMLElement>('.nav-themes')!,
        button = wrap.querySelector<HTMLButtonElement>('.nav-theme-btn')!,
        items = [...wrap.querySelectorAll<HTMLButtonElement>('[data-theme-id]')];
    // Roving tabindex: the checked theme is the menu's one Tab stop, the arrows reach the others
    const sync = () =>
        items.forEach((b) => {
            const checked = b.dataset.themeId === currentTheme();
            b.setAttribute('aria-checked', String(checked));
            b.tabIndex = checked ? 0 : -1;
        });
    const setOpen = (open: boolean) => {
        wrap.classList.toggle('open', open);
        button.setAttribute('aria-expanded', String(open));
        if (open) (items.find((b) => b.getAttribute('aria-checked') === 'true') ?? items[0])?.focus(); // none in an empty menu
    };

    const apply = (theme: Theme) => {
        document.documentElement.dataset.theme = theme;
        paintBar(theme);
        window.dispatchEvent(new CustomEvent('themechange', { detail: theme }));
        sync();
    };

    button.addEventListener('click', () => setOpen(!wrap.classList.contains('open')));
    items.forEach((b, i) => {
        b.addEventListener('click', () => {
            const theme = b.dataset.themeId as Theme;
            if (!THEMES.includes(theme)) return;
            store('theme', theme);
            apply(theme);
            setOpen(false);
            button.focus();
        });
        // Arrow keys move inside the menu, Home and End jump to its ends, as in any menu
        b.addEventListener('keydown', (e) => {
            const to =
                e.key === 'ArrowDown'
                    ? (i + 1) % items.length
                    : e.key === 'ArrowUp'
                      ? (i - 1 + items.length) % items.length
                      : e.key === 'Home'
                        ? 0
                        : e.key === 'End'
                          ? items.length - 1
                          : -1;
            if (to < 0) return;
            e.preventDefault();
            items[to]!.focus(); // a neighbour of this item, or an end of the menu
        });
    });
    document.addEventListener('pointerdown', (e) => {
        if (!wrap.contains(e.target as Node)) setOpen(false);
    });
    wrap.addEventListener('focusout', (e) => {
        // No target: focus left the window, or a click on a button moved none (Safari). Clicks outside are pointerdown
        const to = e.relatedTarget as Node | null;
        if (to ? !wrap.contains(to) : !document.hasFocus()) setOpen(false);
    });
    wrap.addEventListener('keydown', (e) => {
        if (e.key !== 'Escape') return;
        setOpen(false);
        button.focus();
    });
    // A stored choice already shaped the page (head script): the browser bar follows it too. Without one, the
    // metas keep following the system scheme
    paintBar(stored('theme'));
    // The back button can restore a page as it was left: it missed a theme picked on another page
    window.addEventListener('pageshow', (e) => {
        if (!e.persisted) return;
        setOpen(false);
        const theme = stored('theme') as Theme | null;
        if (theme && THEMES.includes(theme) && theme !== currentTheme()) apply(theme);
    });
    sync();
}
