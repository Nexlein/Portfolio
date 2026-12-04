/**
 * Vercel Web Analytics: cookie-free page views, enabled in the Vercel dashboard (Project → Analytics).
 *
 * The script is served by Vercel from our own origin, so the CSP's script-src 'self' allows it.
 * It only exists on Vercel deployments: IS_VERCEL_BUILD is true only for builds made on Vercel,
 * so local and CI builds never request it.
 */
export const ANALYTICS_SCRIPT = '/_vercel/insights/script.js';

/** localStorage key set (to '1') when the visitor objects to the measurement on the legal page; removed when they withdraw. */
export const OPT_OUT_KEY = 'analytics-opt-out';

/**
 * The visitor objected to the measurement in this browser. Blocked storage counts as an objection: a choice made
 * there could be neither kept nor read, so nothing is measured.
 */
export function analyticsOff(): boolean {
    try {
        return localStorage.getItem(OPT_OUT_KEY) !== null;
    } catch {
        return true;
    }
}

/** Record the objection (`true`) or withdraw it (`false`). Pages read it on their next load. */
export function setAnalyticsOff(off: boolean): void {
    try {
        if (off) localStorage.setItem(OPT_OUT_KEY, '1');
        else localStorage.removeItem(OPT_OUT_KEY);
    } catch {
        // Storage blocked: analyticsOff() already reads true, nothing is measured
    }
}

export function initAnalytics(enabled: boolean = IS_VERCEL_BUILD): void {
    if (!enabled || analyticsOff()) return;
    if (document.querySelector(`script[src="${ANALYTICS_SCRIPT}"]`)) return;

    const script = document.createElement('script');
    script.src = ANALYTICS_SCRIPT;
    script.defer = true;
    document.head.appendChild(script);
}
