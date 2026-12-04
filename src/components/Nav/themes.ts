/**
 * Themes offered in the nav picker. Each one is a block of eight values in src/styles/tokens.css keyed on
 * [data-theme="<id>"]; the menu swatch paints itself from that block. themes.test.ts checks that every id here
 * has its block and its names. The head script accepts any lowercase id, so adding a theme never touches the
 * CSP hash.
 */
export const THEMES = ['midnight', 'daylight'] as const;

export type Theme = (typeof THEMES)[number];

/**
 * The colour of the browser bar for each theme: the theme's --bg (themes.test.ts checks it). The head's two
 * theme-color metas use these for the system scheme; the nav paints the bar from them once a theme is chosen.
 */
export const THEME_COLORS: Record<Theme, string> = { midnight: '#0a0e14', daylight: '#fafaf9' };

/** Colour the browser bar for a chosen theme, in every theme-color meta; a name that is no theme changes nothing. */
export function paintBar(theme: string | null, doc: Document = document): void {
    if (!theme || !Object.hasOwn(THEME_COLORS, theme)) return;
    doc.querySelectorAll('meta[name="theme-color"]').forEach((meta) =>
        meta.setAttribute('content', THEME_COLORS[theme as Theme])
    );
}
