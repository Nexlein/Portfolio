/**
 * Top navigation, rendered at build time in every language (data-render="nav"), so links, the language switch,
 * the theme menu and the pause button are real HTML before any script runs. Nav.ts adds the behaviour.
 * Relative imports only: vite-plugins/pages.ts renders this from Node.
 */
import { LANGS, localizedPath, lookup, type Lang } from '../../core/translate.ts';
import { THEMES } from './themes.ts';

const SECTIONS = ['work', 'path', 'contact'] as const;

/** `path` is the page being rendered, in the default language ('/', '/cv.html', '/projects/zappy.html'). */
export function renderNav(lang: Lang, path: string): string {
    const t = (key: string) => lookup(lang, `site.nav.${key}`);
    const home = localizedPath('/', lang);
    const onHome = path === '/';
    const anchor = (id: string) => (onHome ? `#${id}` : `${home}#${id}`);
    const languages = LANGS.map(
        (l) =>
            `<a href="${localizedPath(path, l)}" hreflang="${l}" lang="${l}" data-lang="${l}"${l === lang ? ' aria-current="true"' : ''}>${l.toUpperCase()}</a>`
    ).join('');
    // The script makes the checked theme the menu's one Tab stop (roving tabindex): until then, none is
    const themes = THEMES.map(
        (id) =>
            `<button type="button" role="menuitemradio" aria-checked="false" tabindex="-1" data-theme-id="${id}"><span class="swatch" data-theme="${id}" aria-hidden="true"></span>${lookup(lang, `site.themes.${id}`)}</button>`
    ).join('');

    // The section links sit in the bar on wide screens; at 768px and below a button folds them into a menu (Nav.css)
    return `<a class="skip" href="#main">${t('skip')}</a>
<header class="nav" id="nav">
  <a class="nav-name" href="${onHome ? '#top' : home}">Nielsen<span class="nav-last"> COMBE--BRACCIALE</span></a>
  <nav aria-label="${t('label')}">
    <span class="nav-pill" aria-hidden="true"></span>
    <button type="button" class="nav-menu-btn press" aria-expanded="false" aria-controls="nav-sections" aria-label="${t('sections')}"><span class="nav-menu-icon" aria-hidden="true"></span></button>
    <div class="nav-sections" id="nav-sections">
      ${SECTIONS.map((id) => `<a class="nav-link" href="${anchor(id)}" data-section="${id}">${t(id)}</a>`).join('')}
    </div>
    <span class="nav-lang" role="group" aria-label="${t('language')}">${languages}</span>
    <div class="nav-themes">
      <button type="button" class="nav-theme-btn press" id="nav-theme-btn" aria-haspopup="menu" aria-expanded="false" aria-label="${t('theme')}"><span class="swatch" aria-hidden="true"></span></button>
      <div class="nav-theme-menu" role="menu" aria-labelledby="nav-theme-btn">${themes}</div>
    </div>
    <button type="button" class="nav-pause press" aria-pressed="false" aria-label="${t('pause')}" title="${t('pause')}"></button>
    <a class="nav-cv press" href="${localizedPath('/cv.html', lang)}"${path === '/cv.html' ? ' aria-current="page"' : ''}>${t('cv')}</a>
  </nav>
  <span class="nav-progress" aria-hidden="true"></span>
</header>`;
}
