# ADR 0017: CodeQL as a workflow, tests left out

- Status: Accepted
- Date: 2026-12-03
- Links: [#157](https://github.com/Nexlein/Portfolio/pull/157)

## Context

- CodeQL ran as GitHub's default setup since 2026-11-25 ([#136](https://github.com/Nexlein/Portfolio/pull/136)). The default setup cannot leave files out.
- Tests build HTML from the repo's own strings on purpose (`innerHTML` on dictionary text). Their `js/xss-through-dom` alerts were dismissed as "used in tests", then came back as new alerts each time the lines moved (5 then 7). The same happened in app code (3 then 6, fixed in [#156](https://github.com/Nexlein/Portfolio/pull/156)).
- Only the owner can dismiss an alert, so each came back as a red check and a manual step.

## Decision

- `.github/workflows/codeql.yml` runs CodeQL (advanced setup): JavaScript/TypeScript and GitHub Actions, the default query suite, on every PR, every push to `main` and weekly.
- `.github/codeql/codeql-config.yml` leaves out `**/*.test.ts` and `e2e/`.
- The categories stay `/language:<language>`, as under the default setup, so the alerts already dismissed keep their status.
- The default setup is off. GitHub refuses the workflow's results while it is on.

## Consequences

- The settings live in the repo and are reviewed like code. PRs into `dev` are analysed too.
- Renovate keeps `github/codeql-action` current with the other actions, and zizmor and actionlint check the workflow.
- An alert in a test file no longer shows up. A real problem in test-only code would go unseen, which this repo accepts.
- If the default setup is turned on again, the workflow fails ([troubleshooting.md](../troubleshooting.md)).
