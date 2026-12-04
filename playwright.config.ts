import { defineConfig, devices } from '@playwright/test';
import type { VideoOptions } from './e2e/fixtures';

const PORT = 4173;
const WEBKIT_PORT = 4174; // same build and headers, minus COOP (see vite.config.ts)
const CI = !!process.env.CI;
// Set by scripts/visual.ts (npm run test:visual) in the Playwright Docker image: pixels differ between machines, so the
// visual tests run there only, and alone
const VISUAL = !!process.env.VISUAL_TESTS;

/**
 * Browser tests against the production build (`dist/`), served by `vite preview`
 * with the same security headers as Vercel (see vite.config.ts).
 * Run locally with `npm run test:e2e` (builds first).
 */
export default defineConfig<VideoOptions>({
    testDir: 'e2e',
    testIgnore: 'visual.spec.ts',
    fullyParallel: true,
    forbidOnly: CI,
    retries: 0, // a test that needs a second try is a bug to fix, not noise to hide
    reporter: CI ? [['github'], ['html', { open: 'never' }]] : 'list',
    use: {
        baseURL: `http://localhost:${PORT}`,
        trace: 'retain-on-failure'
    },
    webServer: [
        {
            command: `npx vite preview --port ${PORT} --strictPort`,
            url: `http://localhost:${PORT}`,
            reuseExistingServer: !CI
        },
        ...(CI
            ? [
                  {
                      // --bypass-lock: Vite (8.4+) refuses a second preview of the same project, and this one
                      // differs from the first only by its headers
                      command: `npx vite preview --port ${WEBKIT_PORT} --strictPort --bypass-lock`,
                      url: `http://localhost:${WEBKIT_PORT}`,
                      env: { PREVIEW_WITHOUT_COOP: '1' },
                      reuseExistingServer: false
                  }
              ]
            : [])
    ],
    projects: [
        { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
        { name: 'mobile', use: { ...devices['Pixel 7'] } },
        // The other engines run in CI only (locally: npx playwright install firefox webkit, then CI=1 npx playwright test)
        ...(CI
            ? [
                  { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
                  {
                      name: 'webkit',
                      // Linux WebKit (GStreamer) can freeze a page for seconds while a video plays: only the test
                      // that checks playback plays one
                      use: {
                          ...devices['Desktop Safari'],
                          baseURL: `http://localhost:${WEBKIT_PORT}`,
                          playVideos: false
                      }
                  }
              ]
            : [])
    ],
    // The visual tests: their project only, one browser at a time, and no server (the spec serves dist/ itself)
    ...(VISUAL
        ? {
              testIgnore: [],
              workers: 1,
              webServer: [],
              projects: [
                  {
                      name: 'visual',
                      testMatch: 'visual.spec.ts',
                      // e2e/visual.spec.ts-snapshots/<shot>.png: no platform suffix, the Docker image is the only one
                      snapshotPathTemplate: '{testDir}/{testFilePath}-snapshots/{arg}{ext}',
                      use: { ...devices['Desktop Chrome'] }
                  }
              ]
          }
        : {})
});
