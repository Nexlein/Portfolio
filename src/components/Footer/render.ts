/**
 * Site footer, rendered at build time (data-render="footer"). Relative imports only: rendered from Node.
 */
import { localizedPath, lookup, type Lang } from '../../core/translate.ts';
import { OWNER } from '../../core/site.ts';

/** `path` is the page being rendered, in the default language ('/', '/legal.html'): its own link says so. */
export function renderFooter(lang: Lang, path: string): string {
    const t = (key: string) => lookup(lang, `site.footer.${key}`);
    // aria-current="page", spelled out: a bare attribute would mean false to screen readers
    const page = (to: string, text: string) =>
        `<a href="${localizedPath(to, lang)}"${to === path ? ' aria-current="page"' : ''}>${text}</a>`;
    return `<footer class="footer">
  <span>${t('made')}</span>
  <nav aria-label="Contact">
    <a href="mailto:${OWNER.email}">${t('email')}</a>
    <a href="${OWNER.github}">GitHub</a>
    <a href="${OWNER.linkedin}">LinkedIn</a>
    ${page('/cv.html', 'CV')}
    ${page('/legal.html', t('legal'))}
    <a class="footer-source" href="${OWNER.source}">${t('source')} <span aria-hidden="true">›</span></a>
  </nav>
</footer>`;
}
