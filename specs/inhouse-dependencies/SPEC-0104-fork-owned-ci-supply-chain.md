---
id: SPEC-0104
title: Take the CI supply chain in-house — no upstream package, no upstream repo
status: shipped
milestone: M-inhouse
depends: []
---

# SPEC-0104: Take the CI supply chain in-house — no upstream package, no upstream repo

## Purpose

This is the highest-value item in the audit and should land first.

`.github/workflows/pr-receipt-check.yml` runs on every pull request in this repo. Its
`render` job:

1. checks out **`repository: anandgupta42/receipts`, `ref: main`** (`:41-43`) — upstream's
   code, at whatever state upstream's `main` is in right now, and
2. runs **`npx -y aireceipts-cli@latest pr-render-ref …`** (`:54`) — whatever upstream
   published to npm most recently, downloaded and executed unpinned.

The workflow's own header calls the package "untrusted, mutable" and isolates it from the
write token — good design *for upstream*, whose package it is. For a fork whose entire
premise is "I control when features go out," it means upstream still ships code into this
repo's CI on every PR, and neither of those two inputs is pinned by digest or version.

The same `@latest` pattern is baked into the adopter recipes this CLI *prints for users*
(`src/setup/integrations.ts:34,58,80`), so the fork also tells every adopter to install
upstream's package instead of its own.

This spec makes the fork's CI and its printed recipes run the fork's own code.

## Requirements

- **R1** — `.github/workflows/pr-receipt-check.yml`'s `render` job no longer checks out any
  repository but this one. The `repository:`/`ref:` override at `:41-43` is deleted; the
  job checks out the PR's own repo at the tested commit.
- **R2** — The `render` job no longer runs `npx -y aireceipts-cli@latest`. It builds from
  the checked-out source (`npm ci && npm run build`) and invokes the local
  `dist/cli.js pr-render-ref`. No npm-registry package is executed anywhere in this repo's
  CI.
- **R3** — The trust boundary the original design bought with job separation is preserved by
  a *different* means and stated explicitly. Building from in-repo source removes the
  "mutable third-party package holds a token" risk, but the payload being rendered is still
  untrusted (it comes from a PR head repo, possibly a fork). Therefore: the two-job
  render/post split, the `contents: read` render job, the data-only artifact handoff, and
  the marker verification in `post` all **stay**. Only the code being executed changes.
- **R4** — The payload sanitizer (`src/pr/sanitize.ts`) and its tests are unchanged by this
  spec. If any test in `test/pr/sanitize.test.ts` fails after the switch, the change is
  wrong — the sanitizer is the actual security control here, not the package boundary.
- **R5** — `src/setup/integrations.ts` recipes stop advertising upstream. Specifically:
  - `:34` — the Claude Code `PreToolUse` hook command,
  - `:58` — `uses: anandgupta42/receipts/.github/workflows/pr-receipt-check.yml@latest`,
  - `:80` — the npm-native `npx -y aireceipts-cli@latest pr-check` caller,
  - `:47` — the docs link.

  **Recommended:** since this fork does not publish to npm, replace `npx aireceipts-cli`
  invocations with a documented local install path (`node <repo>/dist/cli.js`, or a
  `file:`/git-URL install), and replace the reusable-workflow `uses:` with the
  self-contained npm-native form pointed at the fork. If the fork *does* intend to publish
  under a new package name, that name is chosen here and used consistently.
- **R6** — The same substitutions are applied to the committed adopter kit under
  `docs/adopt/` (`claude-settings.json`, `codex-hooks.json`, `pr-check-caller.yml`,
  `pr-receipt-check-caller.yml`, `org-rollout.md`) and to `.claude/settings.json` in this
  repo if it carries the `@latest` hook command. These files are what people copy; a stale
  one reintroduces the dependency by hand.
- **R7** — `package.json`'s `name` and publishing posture are settled: either the fork keeps
  `aireceipts-cli` but sets `"private": true` (currently `false`) so an accidental
  `npm publish` cannot collide with or impersonate upstream's package, or it takes a new
  scoped name. **Recommended: `"private": true`** unless there is a concrete plan to
  publish. `prepublishOnly` and `release-publish.yml` are reviewed against that choice.
- **R8** — A guard test asserts the absence: no file under `.github/`, `docs/adopt/`,
  `.claude/`, or `src/setup/` contains `aireceipts-cli@latest` or
  `anandgupta42/receipts`. This is the fence that keeps an upstream merge from restoring it.
- **R9** — All third-party GitHub Actions remain SHA-pinned, as they already are
  (`actions/checkout@34e1148…`, etc.). This spec does not relax pinning anywhere; it extends
  the same discipline to the code the workflow runs.

## Scenarios

- **Given** a PR opened against this fork, **When** `pr-receipt-check` runs, **Then** no
  step contacts the npm registry for `aireceipts-cli` and no step checks out
  `anandgupta42/receipts` — verified in the job log.
- **Given** upstream publishes a new `aireceipts-cli` release, **When** a PR runs in this
  fork, **Then** nothing about the run changes.
- **Given** a PR from a fork of this repo carrying a hostile receipt-ref payload, **When**
  the render job runs, **Then** the payload is rejected or sanitized exactly as before, the
  render job holds no write token, and the post job refuses a body without the marker.
- **Given** a user runs `aireceipts integrations`, **When** the recipes print, **Then**
  every command and `uses:` line references this fork, and copy-pasting one produces a
  working setup with no upstream package involved.
- **Given** an accidental `npm publish`, **When** R7's `"private": true` is in effect,
  **Then** npm refuses.
- **Given** someone re-adds `@latest` to a workflow, **When** the suite runs, **Then** the
  R8 guard test fails and names the file.

## Non-goals

- **Publishing this fork to npm.** Deferred; R7 makes the fork safe by default and leaves
  publishing as a later, deliberate decision.
- **Rewriting the sanitizer or the trust model.** R3/R4 keep them exactly as designed. This
  spec changes *whose code runs*, not *what is trusted*.
- **Removing GitHub Actions.** The platform stays; only the foreign inputs go.
- **Unpinning or re-pinning third-party actions.** Already SHA-pinned and correct (R9).
- **Supporting adopters outside this org.** The recipes serve this fork's own use. Broad
  adopter ergonomics are upstream's problem now.

## Build notes (landed 2026-08-17)

Amendments discovered during the build, recorded because they change the spec's claims:

- **R1 undercounted.** The `post` job — the one holding the `pull-requests: write` token —
  also checked out `anandgupta42/receipts@main` (`:80-81`), not just `render` at `:41-43`.
  Both were fixed.
- **R1 refined to BASE sha, not the merge commit.** A plain checkout on a `pull_request`
  event yields the PR's merge commit, which contains the PR's own code — that would let a
  PR edit the renderer, the sanitizer, and `check-pr-receipt.mjs` (the script that decides
  whether it passes). Both jobs pin `github.event.pull_request.base.sha`. Code provenance
  and payload trust are now separate, explicitly documented properties.
- **`workflow_call` removed.** The reusable-workflow entrypoint cannot survive a workflow
  that checks out its own repo for source, so the reusable adopter path is gone and R5's
  self-contained caller is the only one.
- **R5/R6 were wider than the three cited call sites.** Also carrying `npx`-against-upstream
  forms: `src/hook/settings.ts` (written into the *user's* settings.json by `install-hook`),
  `src/setup/render.ts`, `src/cli/commands/pr-check.ts`, `.claude/hooks/auto-pr-receipt.sh`,
  `.github/CODEOWNERS`, `.claude/skills/add-issue/SKILL.md` (filed issues into upstream's
  tracker), and `scripts/rollout-dogfood.mts` (handed the upstream `uses:` caller to every
  repo in a fleet, and gated on `npm view aireceipts-cli` — asking npm whether *upstream*
  published; now checks the git install source it actually names).
- **R8 scoped to two tiers.** A flat "no upstream references under `.github/`" fence cannot
  go green until SPEC-0102/0103/0105/0106 land. `test/fork-supply-chain.test.ts` hard-fails
  on every executable surface and carries a `DEFERRED` allowlist of doc/render references,
  each tagged with its owning spec, plus a test that fails when an allowlist entry goes
  stale so the list can only shrink.
- **Deferred out, deliberately:** `INSTALL_FOOTER_TEXT` (`src/receipt/branding.ts`) and the
  details hint (`src/pr/body.ts`) still say `npx aireceipts-cli`. Both render into receipt
  output, so changing them moves goldens — SPEC-0103 R5 is where that regeneration is
  authorized.
- **Unrelated pre-existing failure fixed:** `npm pack --json` returns an array on npm ≤ 11
  and an object keyed by package name on npm ≥ 12; the tarball smoke test assumed the array
  and was already red locally.

- **Observed consequence of R1's base-sha pinning (2026-08-19, first real PR).** The ref
  payload stores structured data only, so the footer is rendered CI-side from the base
  branch's code. A PR that changes the renderer therefore gets a receipt showing the OLD
  output while the developer's local render shows the new one — exactly what happened on
  the divestment PR, whose receipt carried `github.com/anandgupta42/receipts` after
  SPEC-0103 had already changed it. Not a bug: it is the security property (a PR cannot
  edit its own judge) made visible, and it self-corrects on merge. Documented in
  `docs/pr-receipts.md` under "Why a receipt can look stale…", because it reads as a
  regression until you know the cause.

Verification at landing: `tsc --noEmit`, `eslint --max-warnings 0`, `vitest run`
(147 files / 2,228 tests), `verify-goldens.mjs`, `hygiene.mjs`, `spec-lint.mjs` — all exit 0.
Goldens unchanged, as required.

## Test matrix

| Case | Input | Expected | Req |
|---|---|---|---|
| No foreign checkout | `pr-receipt-check.yml` render job | checks out this repo only | R1 |
| No registry execution | grep workflows for `npx -y aireceipts-cli` | zero matches | R2 |
| Builds from source | render job log | `npm ci && npm run build`, runs `dist/cli.js` | R2 |
| Trust split preserved | workflow structure test | two jobs; render has `contents: read` only | R3 |
| Marker check preserved | post job with unmarked body | refuses to post | R3 |
| Sanitizer untouched | `npx vitest run test/pr/sanitize.test.ts` | green, no test edited | R4 |
| Recipes fork-owned | `aireceipts integrations` output | no `anandgupta42`, no `@latest` | R5 |
| Adopter kit updated | `grep -rn "@latest\|anandgupta42" docs/adopt/ .claude/` | zero matches | R6 |
| Publish guard | `npm publish --dry-run` | refused (`private: true`) | R7 |
| Regression fence | re-add `@latest` to a workflow | guard test fails, names file | R8 |
| Actions pinned | grep `uses:` lines | every one carries a 40-char SHA | R9 |

## Success criteria

- [ ] A full PR run's job logs show zero network fetches of `aireceipts-cli` and zero
      checkouts of `anandgupta42/receipts`.
- [ ] The PR-receipt check still posts a correct receipt comment on a real PR in this repo
      (end-to-end, not just unit-green).
- [ ] Hostile-payload tests in `test/pr/sanitize.test.ts` pass unmodified.
- [ ] `npm publish` cannot succeed by accident.
- [ ] The R8 guard test is committed and demonstrably fails on reintroduction.
- [ ] `npx tsc --noEmit`, `npx eslint . --max-warnings 0`, `npx vitest run`,
      `node scripts/verify-goldens.mjs` all pass unmasked (`echo $?`).
