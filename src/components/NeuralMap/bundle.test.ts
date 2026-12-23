// @vitest-environment node
import { resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import { build } from 'vite';
import { describe, expect, it } from 'vitest';
import { NOW } from '@/data/profile';
import { PROJECTS } from '@/data/projects';

const ROOT = resolve(import.meta.dirname, '../../..');

/**
 * Most the map's code may weigh, gzipped (bytes). The build renders the cards into the page (render.ts): when the
 * code imported the project data, it weighed about 17 kB and grew with every project. Raise it only for map code.
 */
const BUDGET = 8_000;

/** The map's browser code, minified as the build ships it, with the small modules it shares with the page. */
async function mapCode(): Promise<string> {
    const out = await build({
        configFile: false,
        logLevel: 'silent',
        root: ROOT,
        publicDir: false,
        resolve: { alias: { '@': resolve(ROOT, 'src') } },
        build: {
            write: false,
            emptyOutDir: false,
            rolldownOptions: {
                input: resolve(import.meta.dirname, 'NeuralMap.ts'),
                preserveEntrySignatures: 'exports-only'
            }
        }
    });
    const outputs = (Array.isArray(out) ? out : [out]).flatMap((o) => ('output' in o ? o.output : []));
    return outputs.map((o) => (o.type === 'chunk' ? o.code : '')).join('\n');
}

describe('the map code the browser downloads', async () => {
    const code = await mapCode();

    it(`stays under ${BUDGET} bytes gzipped`, () => {
        expect(code.length).toBeGreaterThan(5_000); // the build found the map
        expect(gzipSync(code).length).toBeLessThan(BUDGET);
    });

    it('carries no project or "Now" text: the page has it', () => {
        const texts = [
            ...PROJECTS.flatMap((p) => [p.description.en, p.description.fr, p.github, p.site ?? ''].filter(Boolean)),
            ...Object.values(NOW).flatMap((t) => [t.en, t.fr])
        ];
        expect(texts.filter((t) => code.includes(t.slice(0, 40)))).toEqual([]);
    });
});
