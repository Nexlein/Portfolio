/**
 * Home page blocks, rendered at build time in every language (src/pages/content/render.ts calls them for the
 * matching data-render names). Everything a visitor reads is in the HTML; scripts only add motion and interaction.
 * Relative imports only: rendered from Node.
 */
import { CHECKPOINTS, EDUCATION, EXPERIENCES, NOW, type Checkpoint } from '../../data/profile.ts';
import { PROJECTS, projectPath, type ProjectEntry } from '../../data/projects.ts';
import { OWNER } from '../../core/site.ts';
import { domainName, localizedPath, scoped, type Lang } from '../../core/translate.ts';
import { domainIcon } from '../../ui/icons.ts';
import { stillAttrs } from '../../ui/video.ts';
import { domainAxes } from '../../components/Charts/data.ts';
import { numbers, pathChart } from '../../components/Charts/render.ts';
import { monthName, thisMonth, yearOf } from '../../core/time.ts';
import { attr, firstSentence, typeset } from '../../core/text.ts';
import { MAP_MAX, pickShown } from '../../components/NeuralMap/graph.ts';
import { mapBoard } from '../../components/NeuralMap/render.ts';

const t = scoped('home');

/** First sentence of the description. */
const oneLiner = (p: ProjectEntry, lang: Lang) => firstSentence(p.description[lang]);

export function availability(lang: Lang): string {
    return NOW.availability[lang];
}

export function featured(lang: Lang): string {
    return PROJECTS.filter((p) => p.featured)
        .map(
            (p) => `<a class="feature surface reveal" href="${localizedPath(projectPath(p.id), lang)}">
<span class="feature-media"><img ${stillAttrs(p, '104px')} alt="" loading="lazy" width="640" height="400" /></span>
<span class="feature-body"><span class="eyebrow">${domainName(lang, p.category)}</span><strong>${p.title}</strong></span></a>`
        )
        .join('');
}

/**
 * Every wording of the hero title's second line (it changes: rotateTitle in src/components/Hero/Hero.ts), stacked out
 * of sight, so the line keeps the room of the longest one at any width and the text below never moves. The wordings
 * sit in attributes that CSS draws (`content: attr(data-room)`): they take room but are not text of the h1, so the
 * heading's text, for crawlers and without CSS, stays the one wording shown. Spaced like the page (typeset).
 */
export function heroTitleRoom(lang: Lang): string {
    return ['title2', 'title2b', 'title2c']
        .map((k) => `<span data-room="${attr(typeset(lang, t(lang, `hero.${k}`)))}"></span>`)
        .join('');
}

/** "17 projects. / One network." as two masked lines. */
export function workTitle(lang: Lang): string {
    return `<span class="line"><span>${t(lang, 'work.title1', { n: PROJECTS.length })}</span></span><span class="line"><span class="recede">${t(lang, 'work.title2')}</span></span>`;
}

/** One button per domain present in the data, in a stable order. */
export function domainQuery(lang: Lang): string {
    const { keys } = domainAxes(PROJECTS);
    return keys.map((d) => `<button type="button" data-domain="${d}">${domainName(lang, d)}</button>`).join('');
}

/** Every project, as a plain list: phones, no JavaScript, search engines, and the List view on large screens. */
export function projectList(lang: Lang): string {
    return PROJECTS.map(
        (
            p
        ) => `<li><a href="${localizedPath(projectPath(p.id), lang)}" data-id="${p.id}" data-domain="${p.category}"><span class="list-ico">${domainIcon(p.category)}</span>
<span class="list-txt"><strong>${p.title}</strong><span>${oneLiner(p, lang)}</span></span><span class="list-chev" aria-hidden="true">›</span></a></li>`
    ).join('');
}

/** The map's cards and "Now", waiting for the map script (wide windows): see src/components/NeuralMap/render.ts. */
export const mapBlock = (lang: Lang) => mapBoard(lang, PROJECTS);

/** "Showing 24 of 40." — only when the map cannot hold everything. */
export function mapMore(lang: Lang): string {
    const shown = pickShown(PROJECTS, MAP_MAX);
    if (shown.length === PROJECTS.length) return '';
    return `${t(lang, 'work.more', { shown: shown.length, n: PROJECTS.length })} <button type="button" class="see-all">${t(lang, 'work.seeAll')}</button>`;
}

/**
 * The story under the path chart: one panel per checkpoint, oldest first like the chart. The page script
 * (initPathStory) shows one at a time and turns it with the chart; without JS they read as a plain list.
 */
export function experience(lang: Lang): string {
    const panel = (c: Checkpoint) => {
        const job = EXPERIENCES.find((x) => x.id === c.id);
        const e = job ?? EDUCATION.find((x) => x.id === c.id)!;
        const org = job?.org ? ` · ${job.org}` : '';
        const when = job ? job.period[lang] : monthName(yearOf(c.date), lang);
        const text = job ? job.summary[lang] : firstSentence(e.summary[lang]);
        return `<article class="exp" data-cp="${c.id}"><p class="exp-when">${when}</p><div class="exp-what"><strong>${e.title[lang]}${org}</strong>
<span>${text}</span></div></article>`;
    };
    return `<div class="exp-card surface"><div class="exp-stage">${CHECKPOINTS.map(panel).join('')}</div>
<div class="exp-nav" hidden><span class="exp-count"></span><button type="button" class="exp-prev" aria-label="${t(lang, 'path.prevStep')}">‹</button><button type="button" class="exp-next" aria-label="${t(lang, 'path.nextStep')}">›</button></div>
<span class="exp-progress"></span></div>`;
}

export const pathBlock = (lang: Lang) => pathChart(lang, PROJECTS, thisMonth());

export const numbersBlock = (lang: Lang) => numbers(lang, PROJECTS, thisMonth());

/** How I work: three practices in a thin strip; the link to the source of this site is the proof. */
export function method(lang: Lang): string {
    return (['test', 'agents', 'compound'] as const)
        .map(
            (id, i) => `<div class="method-item reveal">
<span class="method-n mono">0${i + 1}</span><h3>${t(lang, `method.${id}.title`)}</h3><p class="method-text">${t(lang, `method.${id}.body`)}</p>
</div>`
        )
        .join('');
}

/** Link to the repository, under the cards. */
export const methodSource = (lang: Lang) =>
    `<a class="link" href="${OWNER.source}">${t(lang, 'method.source')} <span aria-hidden="true">›</span></a>`;

/** Copy email, LinkedIn, CV. */
export function contact(lang: Lang): string {
    return `<button type="button" class="btn copy-email" data-email="${OWNER.email}">${t(lang, 'contact.copy')}</button>
<a class="link" href="${OWNER.linkedin}">LinkedIn <span aria-hidden="true">›</span></a>
<a class="link" href="${localizedPath('/cv.html', lang)}">CV <span aria-hidden="true">›</span></a>`;
}

export const email = () => OWNER.email;
