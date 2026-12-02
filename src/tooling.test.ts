// npm run lint:tooling names the shell files it checks one by one (npm runs scripts with cmd.exe on Windows, which
// expands no glob): this keeps that list equal to the tracked Git hooks and shell scripts.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = resolve(import.meta.dirname, '..');

describe('lint:tooling', () => {
    it('shellchecks every tracked hook and shell script', () => {
        const tracked = execFileSync('git', ['ls-files', '.husky', 'scripts'], { cwd: ROOT, encoding: 'utf8' })
            .split('\n')
            .filter((f) => /^\.husky\/[^/.][^/]*$|\.sh$/.test(f));
        const script: string = JSON.parse(readFileSync(resolve(ROOT, 'package.json'), 'utf8')).scripts['lint:tooling'];
        const listed = script.split('shellcheck -x ')[1]?.split(' ') ?? [];
        expect(listed.toSorted()).toEqual(tracked.toSorted());
    });
});
