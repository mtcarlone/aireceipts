---
id: SPEC-0103
title: Sever upstream-hosted links, share intents, and funding
status: shipped
milestone: M-inhouse
depends: []
---

# SPEC-0103: Sever upstream-hosted links, share intents, and funding

## Purpose

Several product surfaces emit URLs the fork does not control. The PR artifact flow links
every receipt through `https://anandgupta42.github.io/receipts/view.html`
(`src/pr/publish.ts:19,26`); the samosa tip link points at the same origin
(`src/pr/publish.ts:22`); `package.json`'s `funding` field solicits tips for upstream; and
`--share` builds X and LinkedIn intent URLs (`src/pr/share.ts:15,18`) that push a link out
to social platforms. These are dead-man's switches: when upstream's Pages site goes away or
the repo moves, every artifact link this fork ever posted breaks, silently and
retroactively.

This spec removes the fork's dependence on any origin it does not own, and removes the
outbound-sharing affordances entirely. The PR **comment** — full receipt, rendered markdown,
posted by this repo's own workflow — is the deliverable, and it depends on nothing external.

Serves the fork's amended I4 (no third-party origins in the product path) and I3 (every
number traceable — including to a link that still resolves).

## Requirements

- **R1** — No string matching `anandgupta42.github.io` or any non-fork-owned host remains in
  `src/**`, `data/**`, or shipped `dist/**`. Enumerated today: `src/pr/publish.ts:19,22,26`,
  `src/receipt/branding.ts:2` (repository URL), `src/setup/integrations.ts:47,58`,
  `package.json` (`funding`, `homepage`, `repository`, `bugs`).
- **R2** — **DECIDED (maintainer, 2026-08-17): option (a) — drop the artifact flow
  entirely.** Delete `src/pr/publish.ts`, `artifactViewUrl`, `VIEWER_URL`, `ARTIFACT_BRANCH`,
  the `--artifact` flag (`src/cli/options.ts:41,113,171`), the `aireceipts/artifacts` branch
  push, `src/pr/html.ts` if it has no remaining consumer, and `test/pr/artifact.test.ts`.
  Rationale: the PR comment already carries the whole receipt in markdown, and the artifact
  exists only because a raw GitHub blob renders as source — a problem created by the hosted
  viewer, not solved by it.
  **Rejected:** *(b)* keep the push and link the raw URL — retains a flow whose output
  renders as unreadable source, for no gain over the comment. *(c)* self-host `view.html` —
  contradicts SPEC-0102 and reintroduces the deploy target that spec exists to remove.
  With (a) chosen, SPEC-0102 R2's ordering dependency is discharged: `site/view.html` is
  deleted unconditionally.
- **R3** — `--share` and `src/pr/share.ts` are deleted, along with `SHARE_TEXT`,
  `buildShareTargets`, `buildShareLines`, the flag (`src/cli/options.ts:45,115,175`), the
  stderr share block in `src/pr/index.ts`, and `test/cli/share-flag.test.ts`. A private
  fork does not need a one-keystroke path to publish its cost data to X.
- **R4** — The samosa surface is removed: `SAMOSA_URL` (`src/pr/publish.ts:22`), the
  `--samosa` flag (`src/cli/options.ts:84,128,259`), `src/receipt/samosa-glyph.ts`, the tip
  block in `src/receipt/blocks.ts`, `src/pr/body.ts` / `src/pr/html.ts` tip rendering, the
  `funding` field in `package.json`, **and `.github/FUNDING.yml`** — the repo-level sponsor
  button, which renders a "Sponsor" link on this fork pointing at upstream's tip page. The
  glyph and its payload fields come out of `src/pr/payloadTypes.ts` and `src/pr/sanitize.ts`
  with them.
- **R5** — Because R4 and R6 touch the receipt renderer, goldens **will** move. Measured
  blast radius: **74 golden files** currently embed `npx aireceipts-cli` (the install
  footer) or `anandgupta42` (the branding URL) — the `.txt` receipts, the `svg/` renders,
  and `html/pr-artifact.html`. All are regenerated in one commit, and the diff is reviewed
  to confirm the only changes are the tip line, the footer text, and the branding URL — no
  spacing, ordering, or numeric drift. Review the *categories* of change across the 74, not
  each file individually; a per-file read at that volume is theatre, and a diff filtered to
  `^[-+].*\$` (dollar lines) plus a count of changed lines per file is the real check.
  This is the one spec in this milestone permitted to change rendered bytes.
- **R6** — `src/receipt/branding.ts` is made fork-accurate in both of its exported strings:
  - `:2` `REPOSITORY_URL` points at this fork's remote (or the branding line is dropped) —
    a receipt that credits a repository must credit one whose issues the reader can file;
  - `:4` `INSTALL_FOOTER_TEXT` is currently `"npx aireceipts-cli"`, the install call-to-action
    printed on every receipt. It resolves to **upstream's** npm package, so every receipt
    this fork prints is an advertisement to install someone else's build. It becomes the
    fork's install form (`aireceipts`, per SPEC-0104's `INSTALL_COMMAND`), or the footer is
    dropped if a private fork has no one to onboard.

  The same substitution applies to the `details: npx aireceipts-cli --session <id>` hint in
  `src/pr/body.ts:397`. Both were deferred out of SPEC-0104 precisely because they land here,
  where golden regeneration is authorized (R5).
- **R7** — `package.json` metadata is fork-accurate: `repository`, `bugs`, `homepage` point
  at this fork; `funding` is absent; `author` reflects fork maintenance while preserving
  upstream attribution required by the Apache-2.0 `NOTICE` file. **`NOTICE` and `LICENSE`
  are not modified** — upstream attribution is a license obligation, not a link problem.
- **R8** — The PR-comment sanitizer's URL allowlist (`src/pr/sanitize.ts:365-381`) is
  reviewed after the removals: any allowlist entry that existed only to permit the viewer,
  samosa, or share hosts is removed, so the allowlist does not silently keep a hole open.

## Scenarios

- **Given** a PR receipt posted after this spec, **When** a reader opens the comment,
  **Then** every link in it resolves to this fork's repository or to GitHub's own PR/commit
  URLs — no third-party origin appears.
- **Given** `aireceipts pr --post --share`, **When** it runs, **Then** `--share` is an
  unknown flag and exits non-zero; no intent URL is ever printed.
- **Given** `aireceipts pr --post --samosa`, **When** it runs, **Then** `--samosa` is an
  unknown flag; the rendered comment contains no tip line and no samosa glyph.
- **Given** R2 option *(a)*, **When** `aireceipts pr --post --artifact` runs, **Then**
  `--artifact` is an unknown flag and no `aireceipts/artifacts` branch is created or pushed.
- **Given** the golden corpus, **When** goldens are regenerated for R5, **Then** the diff
  contains only tip-line removals — every dollar figure, tool row, and waste line is
  byte-identical to before.
- **Given** a malicious payload that embeds `https://anandgupta42.github.io/...`, **When**
  the sanitizer runs, **Then** it is not auto-allowlisted by a leftover entry (R8).

## Non-goals

- **Removing GitHub itself as a dependency.** `git`, `gh`, and the GitHub API
  (`src/pr/commentApi.ts:57-65`) are how PR receipts get posted. GitHub is the fork's
  existing platform, not new infrastructure. Out of scope.
- **Removing the `aireceipts/artifacts` push mechanism from history.** Repos that already
  have the branch keep it; this spec stops writing to it (under option *a*), it does not
  clean up.
- **Changing `LICENSE` or `NOTICE`.** Apache-2.0 attribution is preserved verbatim (R7).
- **Redesigning the PR comment.** Only the tip line is removed; layout, ordering, and
  content are otherwise untouched (R5).

## Build notes (landed 2026-08-19)

- **R5's 74-file prediction was exact.** 49 `.txt` goldens changed exactly 2 lines each
  (both footer); 24 `.svg` goldens changed only two text tokens with `width`/`height`/
  `viewBox` byte-identical, so the longer install string did not reflow the card; and
  `goldens/html/pr-artifact.html` was deleted with the page. **Zero dollar figures moved**
  anywhere in the diff — verified by grepping the diff for `$`, which is the check that
  actually matters.
- **This unblocked a deferral flagged three sessions earlier.** The 7 sample receipts in
  `README.md` and `docs/guide/**` are pinned byte-identical to goldens by a guard, so they
  could not be corrected until the goldens moved. They now show what the tool prints.
- **R2 cost more than the artifact.** `--artifact` was the ONLY consumer of
  `src/pr/perCommit.ts` — per-commit cost tables (SPEC-0031) rendered on the artifact page
  and nowhere else, so option (a) takes them with it. `buildHandoffSlip` survived because
  the PR comment uses it too. **This is a real feature loss, not just link plumbing**, and
  it is recoverable from git if the tables should be surfaced in the comment instead —
  that is comment redesign, an explicit non-goal here.
- **R8 held, and found the hole it was written for.** `safeArtifactUrl` — the https
  allowlist — existed solely to vet the artifact link target. It is gone with the field,
  so no allowlist sits there quietly permitting a host nothing renders any more.
- **Ref-payload compatibility:** payloads carrying `extras.artifactLink` or
  `extras.samosa` are now rejected by the strict schema. A stale ref re-renders as
  no-receipt until the next push regenerates it — acceptable, and the workflow already
  treats "no ref" as a normal state.
- **R7:** `LICENSE` and `NOTICE` verified byte-identical after the change.

Verification: `tsc`, `eslint`, `vitest` (125 files / 1,863 tests), `verify-goldens`,
`hygiene` — all exit 0.

## Test matrix

| Case | Input | Expected | Req |
|---|---|---|---|
| No foreign origins | `grep -rn "anandgupta42\|github.io" src/ data/ package.json` | zero matches | R1 |
| Artifact flow (option a) | `aireceipts pr --post --artifact` | unknown flag, non-zero exit, no branch push | R2 |
| Share removed | `aireceipts pr --post --share` | unknown flag, non-zero exit | R3 |
| No intent builders | `grep -rn "twitter.com/intent\|linkedin.com/sharing" src/` | zero matches | R3 |
| Samosa removed | `aireceipts pr --post --samosa` | unknown flag; comment has no tip line | R4 |
| Goldens regenerated cleanly | golden diff review | only tip-line deletions | R5 |
| Branding URL | rendered receipt footer | fork repo URL, or line absent | R6 |
| Package metadata | `package.json` | fork `repository`/`bugs`/`homepage`; no `funding` | R7 |
| License untouched | `git diff LICENSE NOTICE` | empty | R7 |
| Sanitizer allowlist | payload embedding the old viewer host | not auto-allowlisted | R8 |

## Success criteria

- [ ] Every URL any surface can emit points at GitHub or at this fork. Verified by running
      each emitting command and collecting its output URLs.
- [ ] No PR receipt this fork posts can break because a third party took a page down.
- [ ] Goldens regenerated in exactly one reviewed commit, tip-line removals only.
- [ ] `LICENSE` and `NOTICE` are byte-identical to before.
- [ ] The R2 decision is recorded in this file with the two rejected options and reasons.
- [ ] `npx tsc --noEmit`, `npx eslint . --max-warnings 0`, `npx vitest run`,
      `node scripts/verify-goldens.mjs` all pass unmasked (`echo $?`).
