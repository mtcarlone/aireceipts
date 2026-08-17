---
id: SPEC-0107
title: User-invoked price refresh — aireceipts update-price <vendor|all>
status: draft
milestone: M-inhouse-later
depends: [SPEC-0105]
---

# SPEC-0107: User-invoked price refresh — `aireceipts update-price <vendor|all>`

> **Deferred — nice-to-have, not part of the divestment wave.** Captured now so the idea
> is not lost and so SPEC-0105 does not accidentally foreclose it. Do not build this until
> SPEC-0100–0106 have landed and the maintainer promotes it to `approved`.

## Purpose

Stale pricing is the reason this fork exists. Today price freshness is a *maintainer*
capability: `scripts/price-tripwire.mjs` runs in CI, compares `data/prices/**` against a
public dataset, and files an issue. A user who installed the CLI cannot refresh anything —
they wait for a release. SPEC-0105 keeps the tripwire (the one external dependency the fork
retains) but leaves it maintainer-only and manually dispatched.

This spec proposes turning that same mechanism into a user-facing command, so the person
who cares about a given vendor's rates can refresh those rates for the vendor they actually
use — `aireceipts update-price anthropic`, or `--all` — without waiting on this repo.

It must do so without breaking I2 (**never fabricate a dollar**) or I3 (**every number
traceable to a cited source**), which is the entire design difficulty: a community dataset
is a *drift signal*, not a citable vendor source of truth. A command that silently writes
scraped numbers into the price table would violate both invariants and is not what this
spec proposes.

## Requirements

- **R1** — A command `aireceipts update-price <vendor>` where `<vendor>` is one of the
  vendors present in `data/prices/` (today: `anthropic`, `openai`, `google`, `deepseek`), or
  `all`. Unknown vendor → the list of known vendors and a non-zero exit; never a silent
  no-op.
- **R2** — **Default mode is report-only.** The command fetches the dataset, diffs it against
  the installed `data/prices/<vendor>.json`, and prints what drifted: model, current table
  value with its `sources[]` citation and date, the dataset's value, and the delta. It
  writes nothing. This mode alone is enough to answer "am I looking at stale numbers?" and
  it cannot violate I2/I3 because it changes no number.
- **R3** — **Writing requires explicit opt-in and preserves provenance.** Any mode that
  mutates a price table (`--write`, or whatever the final flag is) must record, per changed
  row, that the value came from the community dataset rather than a vendor page — a distinct
  provenance value in `sources[]`, not a forged vendor citation. Receipts built from such a
  row must be visibly distinguishable from receipts built from a maintainer-cited row.
  **If that distinction cannot be rendered honestly, the write mode is not built and the
  command ships report-only.** I2 is not negotiable for a convenience feature.
- **R4** — Writes land in a user-scoped override location (e.g. `~/.aireceipts/prices/`)
  that layers over the packaged tables, **never** by mutating files inside the installed
  package. Package files must stay byte-identical to what was published, so a reinstall is a
  clean reset and two users on the same version can still reproduce each other's receipts
  from the packaged tables.
- **R5** — The command is the only network call in the CLI, it is never invoked implicitly,
  and no other command triggers it — not on first run, not on a stale-table heuristic, not
  as a background refresh. SPEC-0100's R9 source-scan guard is amended to allowlist exactly
  this one call site, by path, with a comment pointing at this spec. That amendment is the
  only permitted hole in the fence.
- **R6** — Offline behavior is a clean, non-fatal failure: an unreachable dataset prints a
  one-line explanation and exits non-zero, and every other command continues to work with
  zero network exactly as before.
- **R7** — `--json` output for R2's report, so the drift report is consumable by a script or
  an agent, matching the CLI's existing `--json` conventions.
- **R8** — Shared implementation with `scripts/price-tripwire.mjs`. The comparison logic
  lives in one place (`src/pricing/` or a shared module) and both the maintainer script and
  the user command call it — the repo does not grow a second, divergent notion of "drift"
  (AGENTS.md: no duplicated truths).

## Scenarios

- **Given** an installed CLI with a 3-month-old Anthropic table, **When** the user runs
  `aireceipts update-price anthropic`, **Then** they see each drifted model with the
  installed value, its citation and date, the dataset value, and the delta — and no file
  changes.
- **Given** `aireceipts update-price all`, **When** one vendor's dataset entry is missing,
  **Then** the other vendors still report and the missing one is named as unavailable — a
  partial dataset never aborts the whole run.
- **Given** an unknown vendor, **When** `aireceipts update-price acme` runs, **Then** it
  lists the known vendors and exits non-zero.
- **Given** no network, **When** the command runs, **Then** it fails with one clear line and
  a non-zero exit, and `aireceipts` (the receipt itself) still works.
- **Given** a user-written override under R3/R4, **When** a receipt renders from an
  overridden row, **Then** the provenance is visible on the receipt and the packaged table
  file is unmodified.
- **Given** the R5 guard test, **When** the suite runs, **Then** exactly one allowlisted
  network call site exists and any second one fails the build.

## Non-goals

- **Scraping vendor pricing pages.** Rejected: fragile, and it manufactures a citation the
  fork cannot stand behind. The dataset is a drift *signal*; a vendor's own page read by a
  human is the citation.
- **Automatic or background refresh.** Rejected permanently (R5). The whole milestone exists
  to remove implicit network calls; adding one back for convenience would undo it.
- **Shipping write mode in a first cut.** R2's report-only mode is the deliverable; R3/R4
  are gated on rendering provenance honestly and may be deferred again.
- **Replacing the maintainer price-update flow.** The `update-prices` skill and cited
  maintainer PRs remain the canonical path for what ships in `data/prices/**`.
- **Building any of this before SPEC-0100–0106 land.** Stated in the banner and in
  `depends:`.

## Test matrix

| Case | Input | Expected | Req |
|---|---|---|---|
| Known vendor | `update-price anthropic` | drift report, exit 0, no writes | R1, R2 |
| All vendors | `update-price all` | per-vendor sections; partial data tolerated | R1 |
| Unknown vendor | `update-price acme` | known-vendor list, non-zero exit | R1 |
| Report writes nothing | run twice, `git status` + package dir hash | unchanged | R2 |
| Provenance on write | `--write` then render a receipt | overridden row visibly distinguished | R3 |
| Package integrity | `--write` then hash installed package files | byte-identical | R4 |
| Single network site | source-scan guard | exactly one allowlisted call site | R5 |
| No implicit fetch | every other command under packet capture | zero requests | R5 |
| Offline | dataset unreachable | one-line error, non-zero exit; other commands fine | R6 |
| JSON report | `update-price anthropic --json` | schema-valid, matches text report | R7 |
| Shared logic | drift comparison module | one implementation, used by script + command | R8 |

## Success criteria

- [ ] A user can answer "are my prices stale, and by how much?" for their own vendor without
      this repo cutting a release.
- [ ] No number reaches a receipt without a citation that accurately states where it came
      from — verified by rendering a receipt from an overridden row.
- [ ] The CLI still makes zero network calls unless this command is typed.
- [ ] Drift logic exists in exactly one place.
- [ ] `npx tsc --noEmit`, `npx eslint . --max-warnings 0`, `npx vitest run`,
      `node scripts/verify-goldens.mjs` all pass unmasked (`echo $?`).
