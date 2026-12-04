// @vitest-environment happy-dom
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { ANALYTICS_SCRIPT, analyticsOff, initAnalytics, OPT_OUT_KEY, setAnalyticsOff } from './analytics';

const scripts = () => document.querySelectorAll(`script[src="${ANALYTICS_SCRIPT}"]`);
/** What a browser that blocks storage does on any localStorage call. */
const denied = () => {
    throw new DOMException('denied', 'SecurityError');
};

describe('initAnalytics', () => {
    beforeAll(() => {
        // happy-dom doesn't fetch scripts; treat that as a successful load instead of logging an error
        (
            window as unknown as { happyDOM: { settings: { handleDisabledFileLoadingAsSuccess: boolean } } }
        ).happyDOM.settings.handleDisabledFileLoadingAsSuccess = true;
    });

    afterEach(() => {
        vi.unstubAllGlobals();
        document.head.innerHTML = '';
        localStorage.clear();
        vi.restoreAllMocks();
    });

    it('is off outside Vercel builds (tests, local and CI builds)', () => {
        initAnalytics(false);
        expect(scripts()).toHaveLength(0);
    });

    it('adds the deferred same-origin script once when enabled', () => {
        initAnalytics(true);
        initAnalytics(true);
        expect(scripts()).toHaveLength(1);
        expect((scripts()[0] as HTMLScriptElement).defer).toBe(true);
    });

    it('loads nothing once the visitor objected, and loads again once they withdraw', () => {
        setAnalyticsOff(true);
        expect(localStorage.getItem(OPT_OUT_KEY)).toBe('1');
        initAnalytics(true);
        expect(scripts()).toHaveLength(0);

        setAnalyticsOff(false);
        expect(localStorage.getItem(OPT_OUT_KEY)).toBeNull();
        initAnalytics(true);
        expect(scripts()).toHaveLength(1);
    });

    it('loads nothing when storage is blocked: an objection could not be read', () => {
        vi.stubGlobal('localStorage', { getItem: denied, setItem: denied, removeItem: denied });
        expect(analyticsOff()).toBe(true);
        expect(() => setAnalyticsOff(true)).not.toThrow();
        initAnalytics(true);
        expect(scripts()).toHaveLength(0);
    });
});

describe('the analytics script', () => {
    // Every template and script, so the opt-out (read by initAnalytics) covers every page that loads analytics
    const sources = {
        ...import.meta.glob<string>('../../*.html', { query: '?raw', import: 'default', eager: true }),
        ...import.meta.glob<string>(['../**/*.ts', '!../**/*.test.ts'], {
            query: '?raw',
            import: 'default',
            eager: true
        })
    };

    it('is loaded by initAnalytics only', () => {
        expect(Object.keys(sources).length).toBeGreaterThan(20);
        const loaders = Object.entries(sources)
            .filter(([, source]) => source.includes('/_vercel/insights'))
            .map(([file]) => file);
        expect(loaders).toEqual(['./analytics.ts']);
    });
});
