/**
 * Charts as static SVG, rendered at build time in every language (data-render="path-chart" / "numbers").
 * No inline styles anywhere (the CSP forbids them): colours come from classes, sizes from attributes.
 * Relative imports only: rendered from Node by vite-plugins/pages.ts. The browser never loads this file: what its
 * interactions need is rendered ahead (every range of the path chart) or embedded as JSON (PathData).
 */
import { CHECKPOINTS } from '../../data/profile.ts';
import type { ProjectEntry } from '../../data/projects.ts';
import { f1, jsonBlock } from '../../core/text.ts';
import { monthName, MONTHS, yearOf } from '../../core/time.ts';
import { domainName, scoped, type Lang } from '../../core/translate.ts';
import {
    distinctSkills,
    domainAxes,
    INFRA,
    languageBuckets,
    learnedSince,
    newSkillsPerPeriod,
    OTHER,
    periodsIn,
    phasesIn,
    RANGES,
    changeSince,
    EPITECH_START,
    rangeStart,
    skillSeries,
    spelling,
    timeTicks,
    topSkills,
    yTicks,
    type Point,
    type Range,
    type Series,
    type Tick
} from './data.ts';
import { lastValue, PATH, pathSamples, valueAt, yDomain, type PathData } from './series.ts';

const t = scoped('home');

// ── Path: a performance chart of the skill toolbox ─────────────────────────

/** Where the visitor was: "year 2 · 2025-26" / "2e année · 2025-26" (or just the year), and "Before Epitech" for 0. */
export function phaseLabel(lang: Lang, year: number, start: number, short = false): string {
    if (year === 0) return t(lang, 'path.beforeEpitech');
    const name = lang === 'fr' ? `${year === 1 ? '1re' : `${year}e`} année` : `year ${year}`;
    return short ? name : `${name} · ${start}-${String(start + 1).slice(2)}`;
}

/** The change over a range: `text` is what is shown (`▲ +21 (58 %)`), `over` names the range for screen readers (`past 12 months`). */
export function changeText(
    lang: Lang,
    range: Range,
    points: Series,
    t0: number
): { text: string; over: string; up: boolean } {
    const { delta, pct } = changeSince(points, t0);
    const over =
        range.months === null
            ? t(lang, 'path.since', { d: monthName(points[0].t + 2 / 12, lang) }) // the first step is two months in
            : range.months === 1
              ? t(lang, 'path.over1')
              : t(lang, 'path.over', { n: range.months });
    const percent = lang === 'fr' ? `${pct}\u00a0%` : `${pct}%`;
    const text = `${delta > 0 ? '▲ +' : ''}${delta}${pct === null ? '' : ` (${percent})`}`;
    return { text, over, up: delta > 0 };
}

/**
 * A month label under the plot. One at the very start reads from there and one at the very end reads up to half a
 * character before it (Charts.ts moves it), so neither runs past the card or into the values on the right.
 */
interface AxisLabel {
    tk: Tick;
    x: number;
    text: string;
    edge: 'first' | 'last' | '';
}

/**
 * How tall a month label is drawn, in chart units, on the narrowest screen of each layout that scales it up
 * (Charts.css, src/ui/svg-scale.ts): a phone at 320 px (the narrowest WCAG asks to reflow to) shows the plot about
 * 226 px wide and a tablet at 601 px about 506 px, so their 11 px labels are 53 and 24 units tall. A character of
 * Plex Mono is 0.6 of that. Measured in e2e/home-charts.spec.ts.
 */
const PHONE_EM = 53;
const TABLET_EM = 24;

/**
 * On a tablet the checkpoint names are drawn 11 px tall too (TABLET_EM units), twice what their rows are laid out for,
 * and a character of Schibsted Grotesk is at most 0.55 of that ("Bac + bootcamp C" is the widest); a school year's
 * name is 10 px, a Plex Mono character with its letter spacing 0.64 of that. Measured in e2e/home-charts.spec.ts.
 */
const TABLET_MARK_CHAR = 0.55 * TABLET_EM;
const TABLET_PHASE_CHAR = 0.64 * TABLET_EM * (10 / 11);

/** How far a label reaches left and right of its x, for labels `em` units tall. */
function reach(lb: AxisLabel, em: number): [number, number] {
    const w = lb.text.length * 0.6 * em;
    if (lb.edge === 'first') return [0, w];
    if (lb.edge === 'last') return [w + em / 2, -em / 2];
    return [w / 2, w / 2];
}

/**
 * The month labels a smaller screen keeps (CSS hides the others there): about `parts` of them, never closer than that
 * share of the range nor than a character apart, none reaching into the values on the right, and a January (it names
 * its year) wins over the first label when the two are close.
 */
function fewerTicks(labels: AxisLabel[], t0: number, now: number, em: number, parts: number): Set<AxisLabel> {
    const gap = (now - t0) / parts;
    const kept: AxisLabel[] = [];
    for (const lb of labels) {
        const [left, right] = reach(lb, em);
        if (lb.x + right > PATH.W - PATH.R) continue;
        const last = kept[kept.length - 1];
        if (!last || (lb.tk.t - last.tk.t >= gap - 1e-9 && lb.x - left - (last.x + reach(last, em)[1]) >= 0.6 * em))
            kept.push(lb);
        else if (lb.tk.month === 0 && last.tk.month !== 0 && kept.length === 1) kept[0] = lb;
    }
    return new Set(kept);
}

/** Where a checkpoint's name goes: its row (-1 when none has room) and how it reads ('' centred on its dot). */
interface Placed {
    row: number;
    anchor: '' | 'start' | 'end';
}

/**
 * The first row with room for a name `w` wide at `mx` (`ends`: where each row's last name ends, `gap` added). A name
 * at the very start or end of a range reads from that edge, so it stays inside the picture.
 */
function place(ends: number[], mx: number, w: number, gap: number): Placed {
    const anchor = mx - w / 2 < 0 ? 'start' : mx + w / 2 > PATH.W ? 'end' : '';
    const left = anchor === 'start' ? mx : anchor === 'end' ? mx - w : mx - w / 2;
    const row = ends.findIndex((end) => left > end);
    if (row >= 0) ends[row] = left + w + gap;
    return { row, anchor };
}

/** A name laid out on a tablet: its row, its extent and its dot's x (its rule runs from the name down to the dot). */
interface Taken {
    row: number;
    left: number;
    right: number;
    mx: number;
}

/**
 * A tablet's own layout of a name `w` wide at `mx`, the names already `taken` kept `gap` away: centred on its dot,
 * else reading from it to the right, then to the left, in the first of three rows where it touches no other name.
 * A place where no other checkpoint's rule runs through it (nor its own rule through a name below) comes first; wider
 * screens do not look for one. -1: no room, the checkpoint keeps its dot.
 */
function placeApart(taken: Taken[], mx: number, w: number, gap: number): Placed {
    for (const rules of [true, false])
        for (const anchor of ['', 'start', 'end'] as const) {
            const left = anchor === 'start' ? mx : anchor === 'end' ? mx - w : mx - w / 2,
                right = left + w;
            if (left < 0 || right > PATH.W) continue;
            const clear = (r: number) =>
                taken.every(
                    (o) =>
                        (o.row !== r || right + gap <= o.left || o.right + gap <= left) &&
                        (!rules || o.row >= r || o.mx < left - gap / 2 || o.mx > right + gap / 2) &&
                        (!rules || o.row <= r || mx < o.left - gap / 2 || mx > o.right + gap / 2)
                );
            const row = [0, 1, 2].find(clear);
            if (row === undefined) continue;
            taken.push({ row, left, right, mx });
            return { row, anchor };
        }
    return { row: -1, anchor: '' };
}

/** The plot itself, for a range starting at t0. */
export function pathSvg(lang: Lang, points: Point[], t0: number, now: number): string {
    const { W, H, L, R, T, B } = PATH;
    const total = lastValue(points);
    const domain = yDomain(points, t0);
    const x = (time: number) => L + ((time - t0) / (now - t0)) * (W - L - R);
    const y = (v: number) => H - B - ((v - domain.lo) / (domain.hi - domain.lo || 1)) * (H - T - B);
    const samples = pathSamples(points, t0, now, domain);
    const line = samples.map(([px, py], i) => `${i ? 'L' : 'M'}${f1(px)} ${f1(py)}`).join('');
    const ticks = yTicks(domain.lo, domain.hi);
    const axisLabel = (tk: Tick, text: string): AxisLabel => {
        const at = x(tk.t);
        return { tk, x: at, text, edge: at < L + 40 ? 'first' : at > W - R - 40 ? 'last' : '' };
    };
    const ticksOn = timeTicks(t0, now);
    const axis = ticksOn.map((tk, i) =>
        axisLabel(tk, `${MONTHS[lang][tk.month]}${tk.month === 0 || i === 0 ? ` ${tk.year}` : ''}`)
    );
    // On a range longer than about a year a phone names the years only, short enough for its width: the one the range
    // starts in, then each January (Charts.css shows .phone there only)
    const byYear =
        now - t0 > 13 / 12
            ? [
                  { t: t0, month: Math.round(t0 * 12) % 12, year: Math.floor(t0 + 1e-9) },
                  ...ticksOn.filter((tk) => tk.month === 0 && tk.t > t0 + 1e-6)
              ].map((tk) => axisLabel(tk, String(tk.year)))
            : [];
    const phone = byYear.length ? new Set<AxisLabel>() : fewerTicks(axis, t0, now, PHONE_EM, 3.2),
        tablet = fewerTicks(axis, t0, now, TABLET_EM, 6.4),
        years = fewerTicks(byYear, t0, now, PHONE_EM, Infinity); // only their width keeps them apart
    // The band of life along the bottom: before Epitech, then each school year (a name only where it fits: a tablet
    // draws it bigger, so it may keep the short one there, or none; Charts.css shows .tablet and hides .wider there)
    const phases = phasesIn(t0, now).map((ph, i) => {
        const x0 = x(ph.from),
            x1 = x(ph.to),
            room = x1 - x0,
            odd = i % 2 ? ' odd' : '';
        const long = phaseLabel(lang, ph.year, ph.start),
            short = phaseLabel(lang, ph.year, ph.start, true);
        const fitting = (perChar: number) =>
            room > long.length * perChar ? long : room > short.length * perChar ? short : '';
        const name = fitting(7.5),
            onTablet = fitting(TABLET_PHASE_CHAR);
        const mid = f1((x0 + x1) / 2);
        // The same name for every screen, or one for wider screens and one for a tablet
        const named = (
            name === onTablet
                ? [[name, '']]
                : [
                      [name, ' wider'],
                      [onTablet, ' tablet']
                  ]
        ).filter((n): n is [string, string] => !!n[0]);
        return {
            band: `<g class="phase${odd}"><rect x="${f1(x0)}" y="${H - B - 18}" width="${f1(room)}" height="18" /></g>`,
            // Where the curve stops across the band: the name's width in its own font size (0.64em a character with
            // the letter spacing) and half a character on each side, centred by Charts.css
            gap: named
                .map(
                    ([s, tier]) =>
                        `<rect class="phase-gap${tier}" x="${mid}" y="${H - B - 18}" width="${(s.length * 0.64 + 0.64).toFixed(2)}em" height="18" fill="black" />`
                )
                .join(''),
            label: named
                .map(([s, tier]) => `<text class="phase-label${odd}${tier}" x="${mid}" y="${H - B - 6}">${s}</text>`)
                .join('')
        };
    });
    // Checkpoint labels take the first free row; when none is free the checkpoint keeps a dot and a tooltip. A tablet
    // draws them twice the size these rows are laid out for, so it lays them out again, rows further apart (Charts.css
    // shows .tablet and hides .wider there), the latest first: where some must go, the oldest keep only their dot
    const rowsEnd = [-Infinity, -Infinity, -Infinity],
        tabletTaken: Taken[] = [];
    const shown = CHECKPOINTS.filter((c) => yearOf(c.date) >= t0 - 1e-9 && yearOf(c.date) <= now).map((c) => {
        const label = c.label[lang],
            mx = x(yearOf(c.date));
        return { c, label, mx, wide: place(rowsEnd, mx, label.length * 6.6 + 16, 0) };
    });
    const tabletPlaces = new Map(
        shown
            .filter(({ wide }) => wide.row >= 0)
            .toReversed()
            .map(({ c, label, mx }) => [c, placeApart(tabletTaken, mx, label.length * TABLET_MARK_CHAR, TABLET_EM / 2)])
    );
    const marks = shown
        .map(({ c, label, mx, wide }) => {
            const my = y(valueAt(points, yearOf(c.date)));
            if (wide.row < 0)
                return `<g class="mark" data-cp="${c.id}"><circle class="mark-hit" cx="${f1(mx)}" cy="${f1(my)}" r="16" /><circle class="mark-dot" cx="${f1(mx)}" cy="${f1(my)}" r="3.5"><title>${label}</title></circle></g>`;
            const big = tabletPlaces.get(c)!;
            // The rule from the name down to the dot, and the name: rows 22 units apart, 30 on a tablet
            const named = ({ row, anchor }: Placed, step: number, tier: string) =>
                `<line${tier ? ` class="${tier}"` : ''} x1="${f1(mx)}" x2="${f1(mx)}" y1="${18 + row * step}" y2="${f1(my)}" /><text class="${[anchor, tier].filter(Boolean).join(' ')}" x="${f1(mx)}" y="${12 + row * step}">${label}</text>`;
            const names =
                wide.row === 0 && big.row === 0 && wide.anchor === big.anchor
                    ? named(wide, 22, '') // the same place on every screen
                    : named(wide, 22, 'wider') + (big.row < 0 ? '' : named(big, 30, 'tablet'));
            return `<g class="mark" data-cp="${c.id}">${names}<circle class="mark-hit" cx="${f1(mx)}" cy="${f1(my)}" r="16" /><circle class="mark-dot" cx="${f1(mx)}" cy="${f1(my)}" r="3.5" /></g>`;
        })
        .join('');
    return `<svg class="path-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${t(lang, 'path.aria', { n: total })}">
<defs><linearGradient id="path-fill" x1="0" x2="0" y1="0" y2="1"><stop offset="0" class="stop-top" /><stop offset="1" class="stop-bottom" /></linearGradient><mask id="path-gaps"><rect width="${W}" height="${H}" fill="white" />${phases.map((ph) => ph.gap).join('')}</mask></defs>
<g class="grid">${ticks.map((v, i) => `<line x1="${L}" x2="${W - R}" y1="${f1(y(v))}" y2="${f1(y(v))}" /><text${ticks.length > 3 && i % 2 ? ' class="value-minor"' : ''} x="${W - R + 10}" y="${f1(y(v) + 4)}">${v}</text>`).join('')}</g>
<path class="area" d="${line}L${f1(x(now))} ${H - B}L${f1(x(t0))} ${H - B}Z" />
<g class="phases">${phases.map((ph) => ph.band).join('')}</g>
<path class="line" pathLength="1" d="${line}" mask="url(#path-gaps)" />
<circle class="now" cx="${f1(x(now))}" cy="${f1(y(total))}" r="4.5" />
<g class="cross" visibility="hidden"><line class="cross-x" y1="${T - 10}" y2="${H - B}" /><circle class="cross-dot" r="4.5" /></g>
<rect class="hit" x="${L}" y="0" width="${W - L - R}" height="${H}" />
<g class="marks">${marks}</g>
<g class="labels">${phases.map((ph) => ph.label).join('')}${axis.map((lb) => `<text class="tick${phone.has(lb) ? '' : ' wide'}${tablet.has(lb) ? '' : ' wider'}${lb.edge ? ` ${lb.edge}` : ''}" x="${f1(lb.x)}" y="${H - 8}">${lb.text}</text>`).join('')}${[...years].map((lb) => `<text class="tick phone${lb.edge ? ` ${lb.edge}` : ''}" x="${f1(lb.x)}" y="${H - 8}">${lb.text}</text>`).join('')}</g></svg>`;
}

/** What a step is, in words: a checkpoint's name, "<project> started", or nothing (the start and end points). */
function whatOf(lang: Lang, p: Point): string {
    if (p.m?.checkpoint) return p.m.checkpoint.label[lang];
    return p.m?.project ? t(lang, 'path.shipped', { p: p.m.project.title }) : '';
}

/**
 * The values the tooltip shows, as a table for screen readers: every step's month, count and name, oldest first.
 * Hidden by a wrapper: a table is never narrower than its content, so on itself .sr-only would widen a phone's page.
 */
function pathTable(lang: Lang, points: Point[]): string {
    const head = (['month', 'skills', 'step'] as const)
        .map((k) => `<th scope="col">${t(lang, `path.table.${k}`)}</th>`)
        .join('');
    const rows = points
        .filter((p) => p.m) // the start and end points name no step
        .map((p) => `<tr><th scope="row">${monthName(p.t, lang)}</th><td>${p.v}</td><td>${whatOf(lang, p)}</td></tr>`)
        .join('');
    return `<div class="sr-only"><table><caption>${t(lang, 'path.table.caption')}</caption><thead><tr>${head}</tr></thead><tbody>${rows}</tbody></table></div>`;
}

/**
 * The path chart. The full range is drawn in the page; the other ranges wait in <template>s (rendered here too, so
 * switching is a swap, not a redraw), and the series the crosshair reads is embedded as JSON (PathData).
 */
export function pathChart(lang: Lang, projects: ProjectEntry[], now: number): string {
    const points = skillSeries(projects, now);
    const total = lastValue(points);
    const ranges = RANGES.map((r) => {
        const t0 = rangeStart(r, points, now);
        return { r, t0, change: changeText(lang, r, points, t0) };
    });
    const opening = ranges.at(-1); // opens on everything, like a price chart's Max
    if (!opening) throw new Error('pathChart: RANGES is empty');
    const { r: first, change } = opening;
    const data: PathData = {
        now,
        epitech: EPITECH_START,
        months: MONTHS[lang],
        before: t(lang, 'path.beforeEpitech'),
        years: [1, 2, 3, 4, 5, 6].map((y) => phaseLabel(lang, y, 0, true)),
        skills: t(lang, 'path.skills'),
        points: points.map((p) => ({ t: p.t, v: p.v, what: whatOf(lang, p) })),
        ranges: Object.fromEntries(
            ranges.map(({ r, t0, change: c }) => [r.id, { t0, text: c.text, over: c.over, up: c.up }])
        )
    };
    const json = jsonBlock(data); // a data block, never executed: the CSP's script-src does not apply
    const later = ranges
        .filter(({ r }) => r !== first)
        .map(({ r, t0 }) => `<template data-plot="${r.id}">${pathSvg(lang, points, t0, now)}</template>`)
        .join('');
    return `<div class="path-chart surface reveal">
  <div class="path-ticker">
    <div><p class="path-symbol">${t(lang, 'path.symbol')}</p>
      <p class="path-total"><span class="count" data-to="${total}">${total}</span><span class="path-delta${change.up ? '' : ' flat'}" aria-live="polite">${change.text}<span class="sr-only"> ${change.over}</span></span></p></div>
    <div class="segmented path-range" role="group" aria-label="${t(lang, 'path.range')}">${RANGES.map((r) => `<button type="button" data-range="${r.id}" aria-pressed="${r === first}">${t(lang, `path.ranges.${r.id}`)}<span class="sr-only"> (${t(lang, `path.rangeNames.${r.id}`)})</span></button>`).join('')}</div>
  </div>
  <div class="path-plot">${pathSvg(lang, points, points[0].t, now)}<div class="path-tip" aria-hidden="true" hidden></div></div>
  ${pathTable(lang, points)}${later}<script type="application/json" class="path-data">${json}</script>
</div>`;
}

// ── Numbers: small charts ───────────────────────────────────────

/** A language's name, or the label of a group of them. */
const languageName = (lang: Lang, key: string) =>
    key === OTHER ? t(lang, 'numbers.other') : key === INFRA ? t(lang, 'numbers.infra') : key;
const domainShort = (lang: Lang, key: string) => t(lang, `domainsShort.${key}`);
const period = (lang: Lang, y: string) => {
    const [name = ''] = t(lang, `work.periods.${y}`).split(' · ');
    return name;
};

function radar(lang: Lang, projects: ProjectEntry[]): string {
    const { keys, counts } = domainAxes(projects);
    const max = Math.max(...counts),
        C = 130,
        Rr = 84;
    const at = (i: number, r: number): [number, number] => {
        const a = -Math.PI / 2 + (i / keys.length) * Math.PI * 2;
        return [C + Math.cos(a) * r, C + Math.sin(a) * r];
    };
    /** A polygon through every axis, at radius `radii[i]` on axis i. */
    const poly = (radii: number[]) =>
        radii
            .map((r, i) => at(i, r))
            .map(([px, py]) => `${f1(px)},${f1(py)}`)
            .join(' ');
    return `<svg class="radar" viewBox="-100 10 460 240" role="img" aria-label="${keys.map((k, i) => `${domainName(lang, k)} ${counts[i]}`).join(', ')}">
${[0.25, 0.5, 0.75, 1].map((k) => `<polygon class="ring" points="${poly(keys.map(() => Rr * k))}" />`).join('')}
${keys.map((_, i) => `<line class="spoke" x1="${C}" y1="${C}" x2="${f1(at(i, Rr)[0])}" y2="${f1(at(i, Rr)[1])}" />`).join('')}
<polygon class="shape" points="${poly(counts.map((n) => (Rr * n) / max))}" />
${keys
    .map((k, i) => {
        const [px, py] = at(i, (Rr * counts[i]!) / max); // one count per key (domainAxes)
        const [lx, ly] = at(i, Rr + 18);
        const anchor = lx < C - 10 ? 'end' : lx > C + 10 ? 'start' : 'middle';
        return `<circle class="pt" cx="${f1(px)}" cy="${f1(py)}" r="3" /><text x="${f1(lx)}" y="${f1(ly + 4)}" text-anchor="${anchor}">${domainShort(lang, k)} · ${counts[i]}</text>`;
    })
    .join('')}</svg>`;
}

function donut(lang: Lang, projects: ProjectEntry[]): string {
    const pers = periodsIn(projects);
    const counts = pers.map((y) => projects.filter((p) => p.year === y).length),
        total = counts.reduce((a, b) => a + b, 0);
    let acc = 0;
    const arcs = counts
        .map((n, k) => {
            const pct = (n / total) * 100;
            const arc = `<circle class="arc c${k}" cx="130" cy="110" r="74" pathLength="100" stroke-dasharray="${f1(Math.max(0, pct - 0.8))} ${f1(100 - pct + 0.8)}" stroke-dashoffset="${f1(-acc)}" />`;
            acc += pct;
            return arc;
        })
        .join('');
    return `<svg class="donut" viewBox="0 0 260 220" role="img" aria-label="${pers.map((y, k) => `${period(lang, y)} ${counts[k]}`).join(', ')}">
<g class="spin">${arcs}</g><text class="big" x="130" y="114">${total}</text><text x="130" y="134">${t(lang, 'numbers.projects')}</text></svg>
<ul class="key">${pers.map((y, k) => `<li><span class="c${k}"></span>${period(lang, y)} · ${counts[k]}</li>`).join('')}</ul>`;
}

/** A column's label under the bars; a long one ("1re année") breaks onto two lines so neighbours never touch. */
function columnLabel(text: string, x: number, H: number): string {
    const cut = text.lastIndexOf(' ');
    if (text.length <= 7 || cut < 0) return `<text x="${f1(x)}" y="${H - 8}">${text}</text>`;
    return `<text x="${f1(x)}" y="${H - 15}"><tspan x="${f1(x)}">${text.slice(0, cut)}</tspan><tspan x="${f1(x)}" dy="11">${text.slice(cut + 1)}</tspan></text>`;
}

function stackedLanguages(lang: Lang, projects: ProjectEntry[]): string {
    const pers = periodsIn(projects);
    const { keys, bucket } = languageBuckets(projects);
    // Per period, each key with its count
    const data = pers.map((y) => ({
        y,
        row: keys.map((l) => [l, projects.filter((p) => p.year === y && bucket(p) === l).length] as const)
    }));
    const max = Math.max(...data.map(({ row }) => row.reduce((a, [, n]) => a + n, 0)));
    const W = 300,
        H = 220,
        col = (W - 60) / pers.length,
        bw = Math.min(54, col - 20),
        base = H - 28;
    const name = (k: string) => languageName(lang, k);
    const bars = data
        .map(({ y, row }, i) => {
            let acc = 0;
            const bx = 30 + i * col + (col - bw) / 2;
            return `<g class="bar">${row
                .map(([l, n], k) => {
                    if (!n) return '';
                    const h = (n / max) * (H - 60),
                        y0 = base - acc - h;
                    acc += h;
                    return `<rect class="c${k}" x="${f1(bx)}" y="${f1(y0)}" width="${f1(bw)}" height="${f1(h - 2)}" rx="3"><title>${period(lang, y)}: ${n} · ${name(l)}</title></rect>`;
                })
                .join('')}${columnLabel(period(lang, y), bx + bw / 2, H)}</g>`;
        })
        .join('');
    const summary = data
        .map(
            ({ y, row }) => `${period(lang, y)}: ${row.flatMap(([l, n]) => (n ? [`${name(l)} ${n}`] : [])).join(', ')}`
        )
        .join('; ');
    return `<svg class="columns" viewBox="0 0 ${W} ${H}" role="img" aria-label="${t(lang, 'numbers.languagesTitle')}. ${summary}">${bars}</svg>
<ul class="key">${keys.map((k, i) => `<li><span class="c${i}"></span>${name(k)}</li>`).join('')}</ul>`;
}

function newSkillColumns(lang: Lang, projects: ProjectEntry[]): string {
    const pers = periodsIn(projects),
        counts = newSkillsPerPeriod(projects);
    const max = Math.max(...counts, 1),
        W = 300,
        H = 220,
        col = (W - 60) / pers.length;
    return `<svg class="columns" viewBox="0 0 ${W} ${H}" role="img" aria-label="${pers.map((y, k) => `${period(lang, y)} ${counts[k]}`).join(', ')}">
${pers
    .map((y, k) => {
        const h = (counts[k]! / max) * (H - 70), // one count per period (newSkillsPerPeriod)
            bx = 30 + k * col + col / 2 - 22;
        return `<g class="bar"><rect class="c0" x="${f1(bx)}" y="${f1(H - 28 - h)}" width="44" height="${f1(h)}" rx="4" /><text class="value" x="${f1(bx + 22)}" y="${f1(H - 36 - h)}">${counts[k]}</text>${columnLabel(period(lang, y), bx + 22, H)}</g>`;
    })
    .join('')}</svg>`;
}

/** Long skill names are cut so they never run into their bar. */
const short = (s: string) => (s.length > 16 ? `${s.slice(0, 15)}…` : s);

function topSkillBars(projects: ProjectEntry[]): string {
    const best = topSkills(projects),
        max = best[0]?.[1] ?? 1,
        name = spelling(projects);
    const W = 300,
        row = 26;
    return `<svg class="bars" viewBox="0 0 ${W} ${best.length * row}" role="img" aria-label="${best.map(([s, n]) => `${name(s)} ${n}`).join(', ')}">
${best
    .map(
        ([s, n], i) =>
            `<g class="bar-row"><text class="name" lang="en" x="0" y="${i * row + 15}">${short(name(s))}<title>${name(s)}</title></text><rect class="track" x="128" y="${i * row + 8}" width="140" height="6" rx="3" /><rect class="fill" x="128" y="${i * row + 8}" width="${f1((140 * n) / max)}" height="6" rx="3" /><text class="value" x="${W}" y="${i * row + 15}" text-anchor="end">${n}</text></g>`
    )
    .join('')}</svg>`;
}

function chips(projects: ProjectEntry[], now: number): string {
    const recent = learnedSince(projects, now),
        name = spelling(projects);
    return `<ul class="chips">${recent
        .slice(0, 18)
        .map((s) => `<li lang="en">${name(s)}</li>`)
        .join('')}${recent.length > 18 ? `<li class="more">+${recent.length - 18}</li>` : ''}</ul>`;
}

function heatmap(lang: Lang, projects: ProjectEntry[]): string {
    const pers = periodsIn(projects);
    const { keys } = domainAxes(projects);
    const inCell = (d: string, y: string) => projects.filter((p) => p.category === d && p.year === y).length;
    // Per domain, each period with its count
    const grid = keys.map((d) => ({ d, row: pers.map((y) => [y, inCell(d, y)] as const) }));
    const max = Math.max(...grid.flatMap(({ row }) => row.map(([, n]) => n)), 1);
    const W = 300,
        H = 220,
        left = 100,
        cw = (W - left - 4) / pers.length,
        ch = Math.min(30, (H - 44) / keys.length);
    const cells = grid
        .map(({ d, row }, r) => {
            const y0 = 6 + r * ch;
            const rects = row
                .map(([y, n], c) => {
                    const x0 = left + c * cw;
                    return `<rect class="cell${n ? '' : ' empty'}" x="${f1(x0 + 2)}" y="${f1(y0 + 2)}" width="${f1(cw - 4)}" height="${f1(ch - 4)}" rx="4"${n ? ` fill-opacity="${(0.18 + 0.42 * (n / max)).toFixed(2)}"` : ''}><title>${domainShort(lang, d)} · ${period(lang, y)}: ${n}</title></rect>${n ? `<text class="n" x="${f1(x0 + cw / 2)}" y="${f1(y0 + ch / 2 + 3.5)}">${n}</text>` : ''}`;
                })
                .join('');
            return `<g class="heat-row"><text class="row" x="${left - 8}" y="${f1(y0 + ch / 2 + 3.5)}" text-anchor="end">${domainShort(lang, d)}</text>${rects}</g>`;
        })
        .join('');
    const cols = pers.map((y, c) => columnLabel(period(lang, y), left + c * cw + cw / 2, H)).join('');
    const summary = grid
        .map(
            ({ d, row }) =>
                `${domainShort(lang, d)}: ${row.flatMap(([y, n]) => (n ? [`${period(lang, y)} ${n}`] : [])).join(', ')}`
        )
        .join('; ');
    return `<svg class="heat" viewBox="0 0 ${W} ${H}" role="img" aria-label="${t(lang, 'numbers.heatTitle')}. ${summary}">${cells}${cols}</svg>`;
}

const count = (n: number) => `<span class="count" data-to="${n}">${n}</span>`;

/** One chart of the deck: a small label, a one-line title, the chart. */
const chartCard = (k: string, v: string, body: string) =>
    `<article class="chart-card surface reveal"><p class="card-k">${k}</p><p class="card-v">${v}</p>${body}</article>`;

/**
 * The numbers: small charts computed from the projects, shown as a deck (see initNumbers; a plain grid without
 * JS). Adding a chart is one more `chartCard` below.
 */
export function numbers(lang: Lang, projects: ProjectEntry[], now: number): string {
    const domains = domainAxes(projects).keys.length,
        recent = learnedSince(projects, now).length,
        total = lastValue(skillSeries(projects, now));
    const n = (key: string, value: number) => t(lang, `numbers.${key}`, { n: count(value) });
    const cards = [
        chartCard(t(lang, 'numbers.coverage'), n('domains', domains), radar(lang, projects)),
        chartCard(t(lang, 'numbers.languages'), t(lang, 'numbers.languagesTitle'), stackedLanguages(lang, projects)),
        chartCard(
            t(lang, 'numbers.mostUsed'),
            // Projects alone, then with what jobs and certifications add: the path chart's headline number
            t(lang, 'numbers.distinct', { n: count(distinctSkills(projects)), t: count(total) }),
            topSkillBars(projects)
        ),
        chartCard(t(lang, 'numbers.heat'), t(lang, 'numbers.heatTitle'), heatmap(lang, projects)),
        chartCard(t(lang, 'numbers.periods'), n('byPeriod', projects.length), donut(lang, projects)),
        chartCard(t(lang, 'numbers.growth'), t(lang, 'numbers.growthTitle'), newSkillColumns(lang, projects)),
        chartCard(t(lang, 'numbers.thisYear'), n('newSkills', recent), chips(projects, now))
    ].join('\n');
    return `<div class="numbers" id="numbers">
<div class="numbers-head"><p class="numbers-sub">${t(lang, 'numbers.sub')}</p></div>
<div class="numbers-body"><div class="numbers-nav" hidden><button type="button" class="numbers-prev" aria-label="${t(lang, 'numbers.prev')}">‹</button><button type="button" class="numbers-next" aria-label="${t(lang, 'numbers.next')}">›</button></div>
<div class="numbers-index" role="group" aria-label="${t(lang, 'numbers.sub')}"></div>
<div class="numbers-stage"><div class="numbers-row">
${cards}
</div></div></div>
</div>`;
}
