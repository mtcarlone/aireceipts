---
id: SPEC-0101
title: Remove the benchmark client and its consent flow
status: shipped
milestone: M-inhouse
depends: []
---

# SPEC-0101: Remove the benchmark client and its consent flow

## Purpose

`aireceipts benchmark` builds an anonymized cohort payload from the user's session, asks
"Send anonymous benchmark data for this session?", and then — because no server exists —
prints the payload and the string `benchmark service not yet available`
(`src/cli/commands/benchmark.ts:36-41`, `src/benchmark/send.ts`). It is 638 LOC of
client-side scaffolding, a schema, and a consent prompt for an outbound feature this fork
will never operate. Worse, it trains users to answer *yes* to a send prompt that today
sends nothing and tomorrow — on any upstream merge that lands a server URL — would. Remove
the whole surface.

Serves the fork's amended I4 (zero network in the product path) and the "don't carry
scaffolding for infrastructure you won't run" principle behind this milestone.

## Requirements

- **R1** — `src/benchmark/**` is deleted in full: `index.ts`, `payload.ts`, `prompt.ts`,
  `response.ts`, `schemas.ts`, `send.ts` and their five colocated `*.test.ts` files
  (638 LOC of source, ~800 including tests).
- **R2** — The `benchmark` command is removed: `src/cli/commands/benchmark.ts`, its entry in
  the command registry (`src/cli/registry.ts`, priority 130), and its two `help.lines`
  entries. `aireceipts help` no longer lists it.
- **R3** — `aireceipts benchmark` exits as an unrecognized command with the standard
  unknown-command message and exit code, not a bespoke "removed" message. The fork does not
  owe a deprecation window to a feature that never worked.
- **R4** — `confirmPrompt` (`src/benchmark/prompt.ts`) is deleted with the module. If any
  other command imports it, that import is the one thing that survives — relocate it to
  `src/cli/common/` and note the move. Audit before deleting; do not assume it is unused.
- **R5** — No orphan references remain: `grep -rni "benchmark" src/ test/ docs/ README.md`
  returns only unrelated prose (e.g. performance benchmarking of the parser, if any), never
  the command or the cohort feature.
- **R6** — Receipt output is unaffected and goldens are unchanged. This command was
  read-only over the receipt model; deleting it cannot move a byte of rendered output.

## Scenarios

- **Given** the CLI after this spec, **When** the user runs `aireceipts benchmark`,
  **Then** it fails as an unknown command with the standard message and non-zero exit.
- **Given** `aireceipts help`, **When** the help text renders, **Then** no benchmark line
  appears and the surrounding help ordering is unbroken (no gap, no misnumbered block).
- **Given** the source tree, **When** the suite runs, **Then** no test imports
  `src/benchmark/**` and `npx tsc --noEmit` reports no unresolved import.
- **Given** the golden corpus, **When** `verify-goldens` runs, **Then** it passes with no
  regenerated files.

## Non-goals

- **Preserving the cohort payload schema for later.** Deferred permanently; it is
  recoverable from git history if a fork-owned benchmark is ever wanted, and reviving it
  would need a new spec naming a real endpoint anyway.
- **Replacing it with a local-only comparison feature.** `aireceipts compare` and
  `aireceipts week` already answer "how does this session compare" without a cohort. Out of
  scope here.
- **Touching `src/telemetry/**`.** SPEC-0100 owns that; the two share a design lineage but
  no code.

## Build notes (landed 2026-08-17)

- **R2 needed no registry edit.** `src/cli/registry.ts` auto-discovers command modules from
  the directory, so deleting the file deregisters the command. The spec's "its entry in the
  command registry" was wrong — there is no list.
- **R6 was too absolute.** Receipt goldens are unchanged as claimed, but `goldens/cli/help.txt`
  is a golden too, and it had to be regenerated: a clean two-line deletion with nothing else
  moved. Read as "no *receipt* golden moves."
- **R4 audit result:** `confirmPrompt` had no consumer outside the module. Deleted, not
  relocated.
- **R5 turned up three residuals** the grep in the spec would have caught only after the
  fact: `options.dryRun` in `src/cli/options.ts` (its only consumer was this command, so the
  flag went too), the `"benchmark"` entry in the telemetry `COMMAND_VALUES` enum, and a stale
  comment in `src/cli/common/session.ts`.

Verification at landing: `tsc`, `eslint`, `vitest` (139 files / 2,101 tests),
`verify-goldens`, `hygiene` — all exit 0.

## Test matrix

| Case | Input | Expected | Req |
|---|---|---|---|
| Module deleted | `ls src/benchmark` | ENOENT | R1 |
| Command deregistered | registry snapshot test | no `benchmark` entry | R2 |
| Unknown command | `aireceipts benchmark` | standard unknown-command error, non-zero exit | R3 |
| Help surface | `aireceipts help` | no benchmark lines, ordering intact | R2 |
| `confirmPrompt` audit | `grep -rn "confirmPrompt" src/` | zero hits, or one relocated definition + its callers | R4 |
| No orphans | `grep -rni "benchmark" src/ test/` | no cohort/command references | R5 |
| Goldens | `node scripts/verify-goldens.mjs` | exit 0, zero regenerated | R6 |

## Success criteria

- [ ] `src/benchmark/` and `src/cli/commands/benchmark.ts` no longer exist.
- [ ] No consent prompt of any kind remains in the CLI (`grep -rn "Send anonymous"` is
      empty).
- [ ] Net LOC removed ≥ 700 including tests.
- [ ] `npx tsc --noEmit`, `npx eslint . --max-warnings 0`, `npx vitest run`,
      `node scripts/verify-goldens.mjs` all pass unmasked (`echo $?`).
