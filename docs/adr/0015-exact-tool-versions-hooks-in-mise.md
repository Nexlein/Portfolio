# ADR 0015: Exact tool versions, and the Git hooks run inside mise

- Status: Accepted
- Date: 2026-12-02
- Links: [#141](https://github.com/Nexlein/Portfolio/pull/141)

## Context

- [ADR 0011](0011-mise-for-tools.md) pinned the hook tools by major (`gitleaks = "8"`): Renovate needed a rule to read them as ranges, and two machines could run different patch versions.
- Git runs hooks outside the user's shell. On Windows, mise's shims had to go on the user `Path` by hand. Without them, the secret scan fell back to a short regex list and actionlint was skipped with a note.
- The owner's newer projects (lilpet, Area-Flow, LM-GEO, the Issanka site) pin exact versions, run their hooks inside mise and run `npm run check` before each push.

## Decision

- `mise.toml` pins each tool to an exact version and sets `min_version` for mise itself. Node stays on its major, like `engines.node`. Renovate bumps the tools like any dependency.
- The pre-commit and pre-push hooks source `.husky/in-mise.sh`, which runs them again under `mise exec`. A missing tool stops the hook instead of skipping a check.
- `.husky/pre-push` runs `npm run check` ([ADR 0014](0014-npm-run-check.md)).
- `mise run setup` prepares a clone or worktree: the tools, the npm packages and hooks, Playwright's Chromium.

## Consequences

- A machine needs `mise` on its `PATH`, nothing more, Windows included.
- A push waits for `npm run check` (about 20 s) and needs the network (`npm audit`).
- CI still installs Node with `jdx/mise-action`, and the other tools in the job that needs them.
