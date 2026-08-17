---
id: SPEC-0105
title: Trim external services and dev infrastructure from CI
status: shipped
milestone: M-inhouse
depends: []
---

# SPEC-0105: Trim external services and dev infrastructure from CI

## Purpose

Beyond the product path, the repo leans on services and scheduled infrastructure a
cheap-to-run private fork should not carry: an OSSF Scorecard job that uploads a supply-chain
report to an external scorer, a Stryker mutation-testing job with its own CI cache, two
security binaries downloaded by `curl` on every hygiene run, a daily cron that fetches a
third-party price dataset and files issues, and a citation checker that makes live HTTP
requests from a gate. None of these touch the receipt. All of them cost time, tokens, or
availability.

This spec sorts them into cut / demote / keep, with the reasoning recorded so the next
person does not re-litigate it. It also records the two dependencies that were examined and
deliberately **kept**, so they are not cut by pattern-matching later.

## Requirements

- **R1** — `.github/workflows/scorecard.yml` is deleted. It runs `ossf/scorecard-action`,
  uploads SARIF to code-scanning, and exists to produce a public supply-chain badge for an
  open-source project seeking adopters. A private fork has no audience for the score, and
  the job grants `id-token: write` for nothing this fork needs.
- **R2** — `actionlint` and `gitleaks` stop being `curl`-downloaded at CI time
  (`.github/workflows/hygiene.yml:62,94,123,159` — four download sites across three jobs).
  Options, in order of preference: *(a)* pin them as GitHub Actions with SHA pins like every
  other action in the repo; *(b)* keep the download but verify the published checksum
  (`*_checksums.txt` is already fetched — confirm it is actually *verified*, not merely
  downloaded); *(c)* drop the jobs. **Recommended: (a) for `gitleaks`, and confirm-or-fix
  (b) for whichever remains.** Note: `.gitleaksignore` exists, so secret scanning is live
  and should not simply be dropped — the fork now has a *former* live credential in history
  (SPEC-0100), which makes scanning more useful, not less.
- **R3** — **DECIDED (maintainer, 2026-08-17): delete the workflow, keep the tool — on the
  condition that it stays quiet.** `.github/workflows/mutation.yml` is deleted.
  `stryker.config.json` and the two `@stryker-mutator/*` devDependencies stay so mutation
  testing on `src/pricing/**` runs on demand (`npx stryker run`). Rationale: the job
  maintains a CI cache, runs incremental and full variants, and is the slowest thing in the
  repo; the value is in the tool, not the schedule.
  **Quiet-condition (explicitly testable, per the maintainer's "as long as it does not
  clutter or create noise"):** after this spec, Stryker must produce (i) no CI job, (ii) no
  scheduled run, (iii) no committed report or `.stryker-tmp` artifact — confirm
  `.gitignore` covers its output and that `reports/` is not tracked, (iv) no Dependabot or
  `npm audit` advisories attributable to `@stryker-mutator/*`. **If any of the four cannot
  be satisfied, the fallback is to drop the devDependencies and `stryker.config.json` too**
  — the tool is not worth carrying noise for. Record which outcome held.
- **R4** — `scripts/cite-check.ts` stops making live HTTP requests from a gate
  (`:119` — a GET per cited source with a custom user-agent). The offline half of the check
  — that every price row carries a `sources[]` entry with a well-formed `https?://` url and
  the required quoted fields (`:88-94`) — is **kept and stays enforced**; only the liveness
  fetch is removed or moved behind an explicit `--check-liveness` flag run manually.
  Rationale: I3 ("every number traceable") needs a *citation*, not a *live* citation, and a
  vendor's marketing page 404ing should never block a commit.
- **R5** — **DECIDED (maintainer, 2026-08-17): the price tripwire is the ONE external
  dependency this fork keeps.** It is demoted, not cut: the daily `cron: "43 7 * * *"` is
  removed from `.github/workflows/price-scan.yml`, leaving `workflow_dispatch`.
  `scripts/price-tripwire.mjs` is untouched. Rationale — this is the only outbound call that
  serves the fork's actual grievance (stale prices): it *pulls* a third-party dataset
  (`raw.githubusercontent.com/BerriAI/litellm/…`, `:10`) to detect drift against
  `data/prices/**`, and sends nothing about the user or their sessions.
  Because it is the sole surviving external dependency, it is documented as such: SPEC-0106
  R6's README section names it explicitly, so "zero network" is stated accurately as "zero
  network in the product path; one manually-invoked maintenance fetch."
- **R5a** — The tripwire's dataset URL, and the fact that it is a third-party community
  dataset rather than a vendor source of truth, is called out in `data/prices/README.md`.
  Drift it reports is a *signal to go read the vendor's own page*, never a price to copy —
  I2 (never fabricate a dollar) and I3 (cited sources) still govern what lands in
  `data/prices/**`.
- **R6** — `.github/workflows/deps.yml` is reviewed against the trimmed dependency set and
  either kept (if it is a plain `npm audit`/update check) or removed if it depends on a
  service. Read it before deciding; it was not fully audited here.
- **R7** — **Explicitly kept, recorded so they are not cut later:**
  - `@resvg/resvg-js` (MPL-2.0) — open source, ships prebuilt native binaries via npm,
    needs no service and no account. It is the `--png` rasterizer and the *only* one; the
    PNG path renders the same SVG the text/SVG surfaces do (`src/receipt/png.ts:13-25`).
    A dependency is not infrastructure. **Keep.**
  - `zod` (MIT) — pure JS validation, no infra. **Keep.**
  - `vitest`, `tsup`, `typescript`, `eslint`, `fast-check` — standard local dev tooling.
    **Keep.**
- **R8** — After the cuts, CI wall-clock for a typical PR is measured and recorded in the
  build notes. The claim "this got cheaper" is verified, not asserted.
- **R9** — No requirement in this spec changes a byte of receipt output. Goldens pass
  untouched; if one moves, the change escaped scope.

## Build notes (landed 2026-08-17)

- **R2 needed no change — the audit's suspicion was wrong.** `.github/workflows/hygiene.yml`
  already pins `ACTIONLINT_VERSION`/`GITLEAKS_VERSION` and verifies each archive with
  `grep " ${archive}$" checksums.txt | sha256sum -c -` before executing it. That is option
  *(b)* already satisfied, not a gap. The residual weakness is TOFU — the checksums file
  comes from the same host as the archive — which SHA-pinned actions would not fix either.
  **No change made.** Recorded here so nobody "fixes" it twice.
- **R3 quiet-condition (iv) needed nuance.** Advisories attributable to `@stryker-mutator/*`
  are not zero: `brace-expansion` appears under `@stryker-mutator/core`. But it *also*
  appears under `@typescript-eslint/typescript-estree` and at the root, so removing Stryker
  would not clear the advisory. The condition's intent — "keeping this tool costs no noise"
  — holds. Conditions (i)–(iii) are clean: no job, no schedule, `.stryker-tmp/` and
  `reports/` already gitignored with nothing tracked. **Tool kept.**
- **R6 verdict: `deps.yml` stays.** It is a weekly `npm audit --audit-level=high` plus a
  non-failing `npm outdated`. No third-party service beyond the npm registry, no account,
  no infrastructure. It is exactly the kind of cheap signal this fork wants, and it is the
  thing that will surface the 5 open high-severity dev advisories.
- **AGENTS.md was corrected in the same commit as R3.** It listed mutation testing as the
  *gate* on `src/pricing/**`; deleting the workflow made that false. It now reads "on
  demand, no CI job". Landing a change that silently invalidates a constitution claim is the
  failure mode SPEC-0106 exists to prevent — better to fix it at the source.
- **R8 not satisfiable locally, and not faked.** CI wall-clock before/after cannot be
  measured from a working tree; it needs two real runs on the runner. What *is* measurable:
  two scheduled workflows deleted (mutation, scorecard), one cron removed (price-scan), and
  the cite-check network probe off the PR path. Record the real numbers after the next few
  CI runs rather than asserting an improvement now.

## Scenarios

- **Given** a push to `main`, **When** Actions runs, **Then** no SARIF is uploaded and no
  external scoring service is contacted.
- **Given** the hygiene workflow, **When** it runs, **Then** either no `curl` fetches a
  binary, or every fetched binary's checksum is verified before execution.
- **Given** a developer wants mutation coverage, **When** they run `npx stryker run`,
  **Then** it works from the retained config with no CI involvement.
- **Given** a price row whose cited vendor page has gone 404, **When** the pre-commit hook
  and CI run, **Then** the citation check passes on structure and nothing blocks — the
  liveness failure is only observable via the explicit manual run.
- **Given** a price row with a missing or malformed `sources[]`, **When** the check runs,
  **Then** it still fails, offline.
- **Given** 7:43 UTC on any day, **When** no one dispatches it, **Then** the price scan does
  not run and no issue is filed.
- **Given** `aireceipts --png`, **When** it renders, **Then** it works exactly as before —
  resvg is untouched.

## Non-goals

- **Removing security scanning outright.** R2 keeps gitleaks; the fork's history now
  contains a real (upstream-owned) Azure key, which is an argument for scanning, not
  against it. Rotation/revocation of that key is upstream's business, not this fork's.
- **Removing mutation testing as a practice.** R3 removes the schedule, not the capability.
- **Fixing stale prices.** The tripwire is preserved as the mechanism (R5), but actually
  refreshing `data/prices/**` is separate work with its own cited-source discipline, and is
  deliberately not specified here.
- **Auditing `npm audit` findings.** Dependency vulnerability triage is ongoing work, not a
  divestment item.
- **Cutting `@resvg/resvg-js`.** Explicitly rejected in R7 with the reason, so the question
  is settled rather than reopened.

## Test matrix

| Case | Input | Expected | Req |
|---|---|---|---|
| Scorecard gone | `ls .github/workflows/scorecard.yml` | ENOENT | R1 |
| No SARIF upload | grep workflows for `upload-sarif` | zero matches | R1 |
| Binary integrity | hygiene workflow | SHA-pinned action, or verified checksum before exec | R2 |
| Secret scanning alive | commit a fake AWS key on a branch | gitleaks job fails | R2 |
| Mutation workflow gone | `ls .github/workflows/mutation.yml` | ENOENT | R3 |
| Mutation still runnable | `npx stryker run --incremental` locally | runs against `src/pricing/**` | R3 |
| Stryker stays quiet | `git status` after a run; Dependabot/audit output | no tracked artifacts, no advisories | R3 |
| Citation structure enforced | price row with no `sources[]` | check fails offline | R4 |
| Citation liveness not gating | price row citing a 404 url | check passes; hook does not block | R4 |
| No price cron | `.github/workflows/price-scan.yml` | `workflow_dispatch` only | R5 |
| Tripwire still works | manual dispatch | drift report produced | R5 |
| Dataset provenance documented | `data/prices/README.md` | names the dataset; drift = signal, not a price | R5a |
| `deps.yml` decision | read + verdict recorded | kept or removed with reason | R6 |
| PNG unaffected | `aireceipts --png` on a fixture | renders at the fixed 1280px width | R7 |
| CI time measured | before/after PR run | recorded in build notes | R8 |
| Goldens unchanged | `node scripts/verify-goldens.mjs` | exit 0, zero regenerated | R9 |

## Success criteria

- [ ] No GitHub Actions workflow contacts a third-party service other than GitHub itself and
      (on manual dispatch only) the price dataset.
- [ ] Every binary executed in CI is either SHA-pinned or checksum-verified before running.
- [ ] Mutation testing and citation checking both remain *available*, neither remains
      *scheduled or network-gated*.
- [ ] The kept-dependency verdicts in R7 are recorded here with reasons.
- [ ] Measured CI wall-clock for a typical PR is recorded, before and after.
- [ ] `npx tsc --noEmit`, `npx eslint . --max-warnings 0`, `npx vitest run`,
      `node scripts/verify-goldens.mjs`, `node scripts/hygiene.mjs` all pass unmasked
      (`echo $?`).
