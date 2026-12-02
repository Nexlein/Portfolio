/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { sharedHead } from './vite-plugins/shared-head.ts';
import { NOT_FOUND, PAGES, sitePages } from './vite-plugins/pages.ts';

// Serve `vite preview` with the same security headers as production, so CSP issues show up locally and in e2e tests
const vercel = JSON.parse(readFileSync(resolve(import.meta.dirname, 'vercel.json'), 'utf8'));
const securityHeaders: Record<string, string> = Object.fromEntries(
    vercel.headers
        .find((rule: { source: string }) => rule.source === '/(.*)')
        .headers.map((h: { key: string; value: string }) => [h.key, h.value])
);
// WebKit applies upgrade-insecure-requests to http://localhost, so every asset would fail locally (it matters on https only)
const csp = securityHeaders['Content-Security-Policy'];
if (!csp) throw new Error('vercel.json: no Content-Security-Policy header for /(.*)');
securityHeaders['Content-Security-Policy'] = csp.replace('; upgrade-insecure-requests', '');
// Playwright's WebKit stalls on the process swap a COOP page triggers: the navigation is answered but never commits, or
// the page URL reads "" after a redirect. Its e2e server runs without COOP (playwright.config.ts); the other engines keep it
if (process.env.PREVIEW_WITHOUT_COOP) delete securityHeaders['Cross-Origin-Opener-Policy'];

// The build inputs: every template a page is rendered from (project.html, unpublished, serves every project page)
const templates = [...new Set([...PAGES, NOT_FOUND].map((page) => page.template))];

export default defineConfig({
    // Like Vercel, answer a missing file with 404, not with the home page (Vite's SPA fallback would hide broken links)
    appType: 'mpa',
    plugins: [sharedHead(), sitePages()],
    // Vercel sets VERCEL=1 during its builds: only those deployments serve the analytics script
    define: { IS_VERCEL_BUILD: JSON.stringify(process.env.VERCEL === '1') },
    preview: { headers: securityHeaders },
    test: {
        include: ['src/**/*.test.ts'], // e2e/ holds Playwright browser tests
        // Pages parsed in tests link to files that no server serves: skip them, and do not report that as an error
        environmentOptions: {
            happyDOM: {
                settings: {
                    disableCSSFileLoading: true,
                    disableJavaScriptFileLoading: true,
                    handleDisabledFileLoadingAsSuccess: true
                }
            }
        }
    },
    resolve: {
        alias: { '@': resolve(import.meta.dirname, 'src') }
    },
    build: {
        rolldownOptions: {
            input: Object.fromEntries(
                templates.map((file) => [file.replace(/\.html$/, ''), resolve(import.meta.dirname, file)])
            )
        }
    }
});
