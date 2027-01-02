# ADR 0016: Renovate merges non-major updates into `dev` itself

- Status: Accepted
- Date: 2026-12-02
- Links: [#147](https://github.com/Nexlein/Portfolio/pull/147)

## Context

- Each Renovate PR waited for a person to watch about 9 minutes of CI, then merge. On 2026-12-02 the first three took an evening, two of them held up by a lint rule a new Oxlint added.
- `dev` has no required checks. GitHub's own auto-merge would merge a PR there before CI finishes.
- A release PR into `main` runs every required check again, and a person merges it.

## Decision

- Minor, patch, pin and digest updates merge themselves into `dev` once every check on the PR is green (`automerge` in `renovate.json`). They wait 3 days after a release first (`security:minimumReleaseAgeNpm`, and the mise tools rule). Since 2027-01-02, GitHub Actions wait 7: a hijacked tag is usually caught by then.
- Renovate merges on its own next run (`platformAutomerge: false`), after reading the checks, not through GitHub's auto-merge.
- Majors (npm, GitHub Actions, the Node group) and the weekly lockfile refresh wait for a review. The refresh can pull a transitive release published the same day: Renovate cannot apply a release age to it ([docs](https://docs.renovatebot.com/key-concepts/minimum-release-age/)).

## Consequences

- Dependency PRs reach `dev` within one Renovate run (about 4 hours) of a green CI, with no one watching.
- A minor update that passes CI but breaks something untested lands in `dev`. The release PR into `main`, which a person merges, is where it gets caught.
- Every check on the PR counts, so a red one keeps the PR open, and the Dependency Dashboard shows it.
