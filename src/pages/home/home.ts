/**
 * Home page. Everything is in the HTML already (rendered at build time in every language); this adds the motion
 * and the interactions: nav, hero simulation, the project map on large screens, chart interactions, reveals.
 *
 * To add a project, add a ProjectEntry in src/data/projects.ts: the list, the map, the charts and the counts follow.
 */
import { initAnalytics } from '@/core/analytics';
import { i18n } from '@/core/i18n';
import { initGlide } from '@/ui/glide';
import { prefersReducedMotion } from '@/ui/motion';
import { initNav } from '@/components/Nav/Nav';
import { initHero } from '@/components/Hero/Hero';
import { initNumbers, initPathChart, initPathStory } from '@/components/Charts/Charts';
import { boot } from '@/ui/boot';
import { initReveals } from '@/ui/reveal';

/** The map needs room: below this width the plain list is the better view. */
const MAP_MIN_WIDTH = 900;
/** Rows of the list shown at first, and added by each "Show more". */
const LIST_PAGE = 6;
const VIEW_KEY = 'work-view';

/** Runs `fn` once the page has loaded and the browser is idle (or after a moment, where it cannot tell). */
function whenIdle(fn: () => void): void {
    const idle = () =>
        'requestIdleCallback' in window ? requestIdleCallback(fn, { timeout: 3000 }) : setTimeout(fn, 1000);
    if (document.readyState === 'complete') idle();
    else addEventListener('load', idle, { once: true });
}

const savedView = () => {
    try {
        return localStorage.getItem(VIEW_KEY);
    } catch {
        return null;
    }
};

/**
 * The work section: a map (wide windows) or a list (phones, or by choice), a domain filter for both, and a list
 * that shows a few rows and then "Show more". Without JS every row is in the HTML, nothing is hidden and the filter,
 * which could not work, stays out of sight.
 */
function initWork(): void {
    const section = document.querySelector<HTMLElement>('.work');
    const host = section?.querySelector<HTMLElement>('.map-host');
    if (!section || !host) return;
    const list = section.querySelector<HTMLElement>('.project-list')!;
    const rows = [...list.querySelectorAll<HTMLElement>('li')];
    const more = section.querySelector<HTMLElement>('.list-more')!;
    const moreBtn = more.querySelector<HTMLButtonElement>('.more-btn')!;
    const switcher = section.querySelector<HTMLElement>('.work-view')!;
    const chips = [...section.querySelectorAll<HTMLButtonElement>('.query button')];
    const wide = matchMedia(`(width > ${MAP_MIN_WIDTH}px)`); // the exact opposite of home.css's (width <= 900px)

    let domain: string | null = null,
        shown = LIST_PAGE,
        view: 'map' | 'list' = 'list',
        map: { query(d: string | null): void } | undefined,
        mounting: Promise<void> | undefined;

    // ── List: filtered by the domain chip, a page at a time
    const rowsOfDomain = () => rows.filter((li) => !domain || li.querySelector('a')!.dataset.domain === domain);
    const renderList = (reveal = false) => {
        const rowsIn = rowsOfDomain();
        rows.forEach((li) => {
            const i = rowsIn.indexOf(li);
            const open = i >= 0 && i < shown;
            if (reveal && open && li.hidden) {
                li.style.setProperty('--i', String(i - (shown - LIST_PAGE)));
                li.classList.add('row-in');
            }
            li.hidden = !open;
        });
        const left = rowsIn.length - shown;
        more.hidden = rowsIn.length <= LIST_PAGE;
        moreBtn.textContent =
            left > 0 ? i18n.t('home.work.showMore', { n: Math.min(LIST_PAGE, left) }) : i18n.t('home.work.showLess');
    };
    moreBtn.addEventListener('click', () => {
        if (rowsOfDomain().length > shown) {
            list.getAnimations().forEach((a) => a.cancel()); // a running one would pin the height being measured
            const from = list.offsetHeight;
            shown += LIST_PAGE;
            renderList(true);
            // The block grows with its rows instead of jumping (the page below follows smoothly)
            if (!prefersReducedMotion())
                list.animate(
                    [
                        { height: `${from}px`, overflow: 'clip' },
                        { height: `${list.offsetHeight}px`, overflow: 'clip' }
                    ],
                    {
                        duration: 420,
                        easing: 'cubic-bezier(0.23, 1, 0.32, 1)'
                    }
                );
        } else {
            shown = LIST_PAGE;
            renderList();
            list.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'start' });
        }
    });
    list.addEventListener('animationend', (e) => (e.target as HTMLElement).classList.remove('row-in'));

    // ── Map: loaded the first time it is shown (phones never download the map code)
    // Past its limit the map may have no card of a domain: dimming everything says nothing, the list has them all
    const noCardOnMap = () => !!map && !!domain && !host.querySelector(`.nm-card[data-domain="${domain}"]`);
    const askMap = () => {
        map?.query(domain);
        if (view === 'map') show('map');
    };
    const mountMap = (): Promise<void> => {
        mounting ??= import('@/components/NeuralMap/NeuralMap').then(({ mountNeuralMap }) => {
            map = mountNeuralMap(host);
            askMap();
        });
        return mounting;
    };

    const show = (wanted: 'map' | 'list') => {
        const next = wanted === 'map' && noCardOnMap() ? 'list' : wanted;
        view = next;
        section.dataset.view = next;
        switcher
            .querySelectorAll('button')
            .forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === next)));
        if (next === 'map') {
            // The code could not load (a stale page after a deploy): the list stays usable, and the next try starts afresh
            mountMap().catch(() => {
                mounting = undefined;
                show('list');
            });
        }
    };

    // ── Which view: the map on wide windows unless the visitor chose the list; the list everywhere else
    const sync = () => {
        const canMap = wide.matches;
        if (canMap) section.dataset.wide = '';
        else delete section.dataset.wide;
        switcher.hidden = !canMap;
        if (!canMap) return show('list');
        if (savedView() === 'list') return show('list');
        // The default map is drawn when its section is about to come into view, not at load: it is hundreds of
        // animated elements and the visitor starts on the hero
        if (map || mounting || view === 'map') return show('map');
        section.dataset.view = 'map';
        const io = new IntersectionObserver(
            ([entry]) => {
                if (!entry?.isIntersecting) return;
                io.disconnect();
                if (wide.matches && savedView() !== 'list') show('map');
            },
            { rootMargin: '300px 0px' }
        );
        io.observe(section);
        // Meanwhile it is prepared in idle time, a slice at a time (it holds still until it is in view): drawn all at
        // once as it came into view, it blocked the page for over 0.2 s on a slow computer
        whenIdle(() => {
            if (wide.matches && savedView() !== 'list') mountMap().catch(() => (mounting = undefined));
        });
    };
    wide.addEventListener('change', sync);
    switcher.querySelectorAll<HTMLButtonElement>('button').forEach((b) =>
        b.addEventListener('click', () => {
            try {
                localStorage.setItem(VIEW_KEY, b.dataset.view!);
            } catch {
                /* private mode: the choice just lasts until the page is closed */
            }
            show(b.dataset.view as 'map' | 'list');
        })
    );
    section.querySelector<HTMLButtonElement>('.see-all')?.addEventListener('click', () => show('list'));

    // ── A domain chip toggles a filter: on the map its projects stay lit and the others dim, on the list only they
    // remain; the same chip again clears it
    chips.forEach((chip) => {
        chip.setAttribute('aria-pressed', 'false');
        chip.addEventListener('click', () => {
            const on = chip.getAttribute('aria-pressed') !== 'true';
            chips.forEach((c) => c.setAttribute('aria-pressed', String(on && c === chip)));
            domain = on ? chip.dataset.domain! : null;
            shown = LIST_PAGE;
            askMap();
            renderList();
            if (on && view === 'map')
                host.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'center' });
        });
    });

    renderList();
    sync();
    // The chips filter the list on every screen, and the map too where there is one; without JS they would do nothing
    section.querySelector<HTMLElement>('.work-tools')!.hidden = false;
}

/** Copy the email address, and say so; if the clipboard is blocked, show the address instead. */
function initCopyEmail(): void {
    const toast = document.querySelector<HTMLElement>('.toast')!;
    let timer = 0;
    document.querySelectorAll<HTMLButtonElement>('.copy-email').forEach((b) =>
        b.addEventListener('click', async () => {
            let message = i18n.t('home.contact.copied');
            try {
                await navigator.clipboard.writeText(b.dataset.email!);
            } catch {
                message = b.dataset.email!;
            }
            toast.textContent = message;
            toast.classList.add('on');
            clearTimeout(timer);
            timer = window.setTimeout(() => toast.classList.remove('on'), 1800);
        })
    );
}

/** A soft light follows the cursor across cards. */
function initSpotlight(): void {
    if (!matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    document.querySelectorAll<HTMLElement>('.feature, .chart-card').forEach((card) => {
        card.classList.add('spot');
        card.addEventListener('pointermove', (e) => {
            const r = card.getBoundingClientRect();
            card.style.setProperty('--mx', `${e.clientX - r.left}px`);
            card.style.setProperty('--my', `${e.clientY - r.top}px`);
        });
    });
}

/**
 * A #hash link makes the browser scroll as soon as the HTML is parsed, before the script above trims the project list
 * (all rows -> a page) and swaps in the map: the sections below move up and the visitor lands past their target.
 * Scroll to it again once the layout has settled, unless the visitor already moved the page.
 */
function settleHash(): void {
    let id = '';
    try {
        id = decodeURIComponent(location.hash.slice(1));
    } catch {
        return; // a malformed link (#%): nothing to scroll to
    }
    // #hire: links from before that section became Contact
    const target = id ? document.getElementById(id === 'hire' ? 'contact' : id) : null;
    if (!target) return;
    let moved = false;
    for (const type of ['wheel', 'touchstart', 'keydown', 'pointerdown'])
        addEventListener(type, () => (moved = true), { once: true, passive: true });
    const again = () => moved || target.scrollIntoView();
    again();
    addEventListener('load', again, { once: true }); // images and fonts can still move things
}

function bootstrap(): void {
    // Old links (/?project=<id>) opened a modal; projects now have their own page, which the list links to
    const id = new URLSearchParams(location.search).get('project');
    const linked = [...document.querySelectorAll<HTMLAnchorElement>('.project-list a[data-id]')].find(
        (a) => a.dataset.id === id
    );
    if (linked) return location.replace(linked.href);

    boot(
        initAnalytics,
        initNav,
        initGlide,
        initHero,
        initWork,
        initPathChart,
        initPathStory,
        initNumbers,
        initReveals,
        initCopyEmail,
        initSpotlight,
        settleHash
    );
}

bootstrap();
