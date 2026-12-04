// Visual tests (e2e/visual.spec.ts) in Playwright's official Docker image, the one made for the installed
// @playwright/test: the same browser, fonts and system on every machine and in CI, so a shot differs only when the page
// does. A Node script rather than a shell line in package.json: npm runs scripts in cmd.exe on Windows.
// Usage, after a build (npm run test:visual builds first):
//   node scripts/visual.ts                             compare the pages with the baselines
//   node scripts/visual.ts --update-snapshots=changed  rewrite the baselines that differ (npm run test:visual:update)
// Any other argument goes to Playwright, e.g. --grep cv. Needs Docker; the first run downloads the image.
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';

const { version } = createRequire(import.meta.url)('@playwright/test/package.json') as { version: string };
const image = `mcr.microsoft.com/playwright:v${version}-noble`;
// What the container writes (results, baselines) must belong to whoever runs it, not to root. Windows has no uid:
// Docker Desktop gives the files to the user already
const user = process.getuid && process.getgid ? ['--user', `${process.getuid()}:${process.getgid()}`] : [];

const run = spawnSync(
    'docker',
    [
        'run',
        '--rm',
        '--init', // Playwright's Docker docs: a process other than Chromium as PID 1, so Ctrl+C and exits work
        '--ipc=host', // the same docs: Chromium can run out of shared memory without it
        '--network=none', // the spec answers every request from dist/: a page that reaches out fails
        ...user,
        '--env',
        'HOME=/tmp', // a uid with no account has no home, and Chromium writes there
        '--env',
        'VISUAL_TESTS=1', // playwright.config.ts: the visual project only
        '--env',
        'CI', // passed on when set: the CI reporters and forbidOnly
        '--volume',
        `${process.cwd()}:/work`,
        '--workdir',
        '/work',
        image,
        // The repository's own Playwright (the image's has the same version): its pure JavaScript runs on any host's
        // node_modules, Windows included, where a native module such as Vite's would not
        'node',
        'node_modules/@playwright/test/cli.js',
        'test',
        ...process.argv.slice(2)
    ],
    { stdio: 'inherit' }
);
if (run.error) throw new Error(`Could not start Docker (${run.error.message}): install it, or start its daemon.`);
process.exitCode = run.status ?? 1;
