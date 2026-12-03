/**
 * The project map's board, rendered at build time in every language: the cards and "Now" wait in a <template> until
 * the map is drawn (wide windows only), and the layout's inputs (graph.ts) ride along as JSON. The browser never
 * downloads the project data; NeuralMap.ts only lays the cards out and moves them.
 * Relative imports only: rendered from Node.
 */
import { NOW } from '../../data/profile.ts';
import { projectPath, type ProjectEntry } from '../../data/projects.ts';
import { localizedPath, scoped, type Lang } from '../../core/translate.ts';
import { attr, firstSentence, jsonBlock } from '../../core/text.ts';
import { domainIcon } from '../../ui/icons.ts';
import { stillAttrs } from '../../ui/video.ts';
import { MAP_MAX, pickShown, type MapNode } from './graph.ts';

const t = scoped('home');

/** One element per tag, the separator in front of the next: the closed card shows only the tags that fit whole. */
const tagsHtml = (tags: string[]) => tags.map((tag, i) => `<span>${i ? ' · ' : ''}${tag}</span>`).join('');

/** A card link is named by its project's title alone; its sentence, period and skills describe it. */
function cardHtml(p: ProjectEntry, lang: Lang): string {
    const id = `nm-${p.id}`;
    return `<a class="nm-card" href="${localizedPath(projectPath(p.id), lang)}" data-id="${p.id}" data-domain="${p.category}" aria-labelledby="${id}-title" aria-describedby="${id}-desc ${id}-meta">
<span class="nm-head"><span class="nm-ico">${domainIcon(p.category)}</span>
<span class="nm-txt"><strong id="${id}-title">${p.title}</strong><span class="mono nm-tags">${tagsHtml(p.tags.slice(0, 2))}</span></span></span>
<span class="nm-more"><span class="nm-inner">
  <span class="nm-media"><img ${stillAttrs(p, '164px')} alt="" loading="lazy" /></span>
  <span class="nm-desc" id="${id}-desc">${firstSentence(p.description[lang])}</span>
  <span class="mono nm-skills" id="${id}-meta">${t(lang, `work.periods.${p.year}`)} · ${p.tags.slice(0, 4).join(' · ')}</span>
  <span class="nm-go">${t(lang, 'work.open')} <span aria-hidden="true">→</span></span>
</span></span></a>`;
}

function nowHtml(lang: Lang): string {
    return `<div class="nm-now">
<span class="mono nm-now-eyebrow"><span class="nm-live" aria-hidden="true"></span>${t(lang, 'work.now')}</span>
<strong>${NOW.role[lang]}</strong><span class="nm-now-focus">${NOW.focus[lang]}</span><span class="mono">${NOW.detail[lang]}</span>
</div>`;
}

/** The board for the projects the map shows (pickShown), and what the layout needs of each, in the same order. */
export function mapBoard(lang: Lang, projects: ProjectEntry[]): string {
    const shown = pickShown(projects, MAP_MAX);
    const nodes: MapNode[] = shown.map(({ id, tags, category, year }) => ({ id, tags, category, year }));
    return `<template class="nm-board"><div class="nm" role="group" aria-label="${attr(t(lang, 'work.mapLabel'))}">
<svg aria-hidden="true"><g class="nm-layers"></g><g class="nm-wires"></g><g class="nm-neurons"></g><g class="nm-syns"></g><g class="nm-signals"></g><g class="nm-attn"></g><g class="nm-labels"></g></svg>
${nowHtml(lang)}
${shown.map((p) => cardHtml(p, lang)).join('')}</div></template><script type="application/json" class="nm-data">${jsonBlock(nodes)}</script>`;
}
