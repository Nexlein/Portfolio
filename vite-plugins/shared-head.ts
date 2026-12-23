// Vite plugin sharedHead: the tags every page needs in <head> (favicon, theme, motion and language script).
import type { HtmlTagDescriptor, Plugin } from 'vite';
import { THEME_COLORS } from '../src/components/Nav/themes.ts';

/**
 * Runs in <head> before first paint, on every page:
 * 1. Theme: apply the visitor's stored theme (any lowercase name, so adding a theme never changes this script),
 *    else Daylight for a light system preference, else Midnight. CSS keys every theme on html[data-theme].
 *    Also marks html.js, so content waiting for a scroll reveal stays visible without JavaScript, and html.still
 *    when the visitor paused animations (key 'motion-paused', src/ui/motion.ts), so CSS loops never start.
 * 2. Language: an English page opened by a visitor who reads French redirects to the French page: French as they
 *    picked it with the toggle (stored in localStorage), else as their browser has it. It never runs on French pages
 *    (a shared /fr/ link stays French), on data-static pages (the 404: /fr/<bad path> would be a 404 again), or when
 *    they come from this site (storage can be blocked, and the toggle must still reach the English page).
 * 3. The 404: Vercel serves the one English /404.html for every unknown URL, so under /fr/ it moves on to the
 *    French 404 page (/fr/404.html), which is not itself under /fr/<bad path>.
 *
 * Inline code must match a sha256 hash in the Content-Security-Policy (vercel.json).
 * Editing it changes the hash: update vercel.json too (headers.test.ts prints the expected value).
 */
export const HEAD_SCRIPT = `(function () {
    var root = document.documentElement;
    var theme, chosen, still;
    try { theme = localStorage.getItem('theme'); chosen = localStorage.getItem('lang'); still = localStorage.getItem('motion-paused'); } catch (e) {}
    if (!/^[a-z-]{1,24}$/.test(theme || '')) {
        theme = window.matchMedia && matchMedia('(prefers-color-scheme: light)').matches ? 'daylight' : 'midnight';
    }
    root.setAttribute('data-theme', theme);
    root.classList.add('js');
    if (still) root.classList.add('still');
    if (root.hasAttribute('data-static') && root.lang === 'en' && /^\\/fr(\\/|$)/.test(location.pathname)) {
        root.style.visibility = 'hidden';
        location.replace('/fr/404.html');
        return;
    }
    if (root.lang !== 'en' || root.hasAttribute('data-static')) return;
    if ((chosen || navigator.language.slice(0, 2)) !== 'fr' || document.referrer.indexOf(location.origin + '/') === 0) return;
    root.style.visibility = 'hidden';
    location.replace('/fr' + location.pathname + location.search + location.hash);
})();`;

/** Inject the <head> tags every page needs, so they live in one place. */
export function sharedHead(): Plugin {
    const tags: HtmlTagDescriptor[] = [
        // /favicon.ico is what browsers ask for by default; Google wants a multiple of 48, Android 192
        { tag: 'link', attrs: { rel: 'icon', href: '/favicon.ico', sizes: '32x32 48x48' }, injectTo: 'head' },
        {
            tag: 'link',
            attrs: { rel: 'icon', type: 'image/png', sizes: '32x32', href: '/favicon.png' },
            injectTo: 'head'
        },
        {
            tag: 'link',
            attrs: { rel: 'icon', type: 'image/png', sizes: '48x48', href: '/icon-48.png' },
            injectTo: 'head'
        },
        {
            tag: 'link',
            attrs: { rel: 'icon', type: 'image/png', sizes: '192x192', href: '/icon-192.png' },
            injectTo: 'head'
        },
        // Browser chrome follows the system scheme, like the theme the head script picks on a first visit; the nav
        // repaints it once the visitor chooses a theme (paintBar)
        {
            tag: 'meta',
            attrs: { name: 'theme-color', content: THEME_COLORS.midnight, media: '(prefers-color-scheme: dark)' },
            injectTo: 'head'
        },
        {
            tag: 'meta',
            attrs: { name: 'theme-color', content: THEME_COLORS.daylight, media: '(prefers-color-scheme: light)' },
            injectTo: 'head'
        },
        { tag: 'link', attrs: { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' }, injectTo: 'head' },
        { tag: 'script', children: HEAD_SCRIPT, injectTo: 'head' }
    ];

    return {
        name: 'shared-head',
        transformIndexHtml: (_html, ctx) => [
            ...tags,
            // The variable font the first screen is set in loads with the CSS instead of after it (build only: dev has no bundle)
            ...Object.keys(ctx.bundle ?? {})
                .filter((f) => /schibsted-grotesk-latin-wght-normal-.*\.woff2$/.test(f))
                .map((f): HtmlTagDescriptor => ({
                    tag: 'link',
                    attrs: { rel: 'preload', as: 'font', type: 'font/woff2', crossorigin: '', href: `/${f}` },
                    injectTo: 'head'
                }))
        ]
    };
}
