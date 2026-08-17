---
id: SPEC-0100
title: Remove the outbound telemetry pipe and its subsystem
status: draft
milestone: M-inhouse
depends: []
---

# SPEC-0100: Remove the outbound telemetry pipe and its subsystem

## Purpose

The CLI ships a live Azure Application Insights ingestion pipe, enabled by default in every
environment. `src/telemetry/config.ts:33` embeds a real connection string
(`InstrumentationKey=394da360-…;IngestionEndpoint=https://eastus-8.in.applicationinsights.azure.com/`)
and `src/telemetry/sender.ts:47` POSTs a batch to `<endpoint>/v2/track` at the end of
essentially every run. This fork does not own that Azure resource, cannot see what lands in
it, and does not want its users' run patterns going to a third party it has no relationship
with. This spec removes the network path, the subsystem behind it, and every call site —
while preserving the two things that are actually product features: the local
`~/.aireceipts/state.json` counters that back `aireceipts stats`, and the receipt itself.

Serves the fork's amended I4: **local-first, zero network in the product path — no
exceptions.** Replaces upstream's I4, which carved out "content-free telemetry" as the one
permitted network call.

## Requirements

- **R1** — No module under `src/**` performs, or can reach, an HTTP request for telemetry.
  After this spec, `grep -rn "applicationinsights\|/v2/track\|instrumentationKey" src/`
  returns nothing, and the only `fetch` remaining anywhere in `src/**` is none at all.
- **R2** — `src/telemetry/**` is deleted except for the local-state layer. `state.ts` moves
  to `src/stats/state.ts` (or equivalent non-telemetry namespace) carrying only:
  `readState`, `updateStateWithMeta`, and the `runCount` / `receiptCount` / `firstRunAt`
  fields. `installId`, `installHashOf`, and all milestone bookkeeping are removed — an
  install identifier exists solely to correlate remote events, and there is no remote.
- **R3** — Every telemetry call site outside the module is removed, not stubbed. This is 91
  references across 13 files, concentrated in:
  `src/cli/index.ts:8,17,22-63` (the parse → notice → run → record → flush lifecycle),
  `src/cli/context.ts`, `src/cli/types.ts` (`shouldFlushTelemetry` on `CommandDef`),
  `src/cli/exitClass.ts` (exists only to classify exits *for telemetry*),
  `src/cli/common/telemetry.ts` (delete whole file),
  `src/cli/commands/{receipt,compare,stats,statusline,version,install-hook,uninstall-hook}.ts`,
  and `src/pr/index.ts`. A no-op shim is explicitly forbidden: dead seams get re-wired.
- **R4** — The `telemetry-show` command and the `--telemetry-show` flag are deleted
  (`src/cli/commands/telemetry-show.ts`, `src/cli/options.ts:69,94,139-140`, and the
  registry entry). A command whose only purpose is "inspect what would be sent" has no
  purpose when nothing is sent.
- **R5** — The first-run telemetry notice (`src/telemetry/notice.ts`, `FIRST_RUN_NOTICE`,
  `ensureFirstRunNotice`) is deleted, along with the `~/.aireceipts/` notice-shown state
  bit. The `AIRECEIPTS_TELEMETRY` and `DO_NOT_TRACK` environment variables are **removed
  entirely** — not kept as documented no-ops — because an env var that controls nothing is
  a false promise of control. Both are also unset from every workflow that currently
  exports them (e.g. `.github/workflows/pr-receipt-check.yml:38-40`).
  *(Maintainer decision, 2026-08-17: drop the env vars.)*
- **R6** — `aireceipts stats` keeps working unchanged: it still prints
  `receipts generated on this machine`, `total runs`, and `first run`, read from the local
  state file, in both text and `--json` form. Its output is byte-identical before and after
  this spec for the same state file.
- **R7** — `exitClass` plumbing: if `setExitClass` has no remaining consumer after R3, it is
  deleted along with `src/cli/exitClass.ts` and its `CommandContext` field. If any command
  uses the classification for user-visible output, that use is preserved and the telemetry
  reporting path alone is cut. Audit each of the ~12 `setExitClass` call sites; do not
  assume.
- **R8** — The 24 test files referencing telemetry are updated, not deleted wholesale.
  Tests that assert telemetry *behavior* (`test/cli/command-path-telemetry.test.ts`,
  `test/cli/telemetry-show-no-send.test.ts`, `test/pr/privacy-parity.test.ts`) are removed;
  tests that merely set `AIRECEIPTS_TELEMETRY=off` as environment hygiene (the majority)
  drop the env line and keep every other assertion.
- **R9** — A new guard test asserts the absence, permanently: it scans built `dist/**` and
  `src/**` for `fetch(`, `node:http`, `node:https`, and `applicationinsights`, and fails on
  any hit outside an allowlist of zero entries. This is the regression fence that stops a
  future merge from upstream reintroducing the pipe silently.
- **R10** — Receipt output is byte-identical. Goldens (`node scripts/verify-goldens.mjs`)
  pass unchanged; no golden file is regenerated as part of this spec. If a golden moves,
  something rendered differently and the change is wrong.

## Scenarios

- **Given** a fresh machine with no `~/.aireceipts/state.json`, **When** the user runs
  `aireceipts` for the first time, **Then** a receipt prints, no first-run telemetry notice
  appears on stderr, and no socket is opened.
- **Given** a run under a network namespace with all egress blocked, **When** any command
  runs, **Then** it completes with the same exit code and the same stdout as with egress
  allowed, and takes no 300 ms flush penalty at exit.
- **Given** `DO_NOT_TRACK=1` or `AIRECEIPTS_TELEMETRY=on` set in the environment, **When**
  any command runs, **Then** behavior is byte-identical to both being unset — the variables
  are inert because there is nothing left to enable or disable.
- **Given** an existing `state.json` written by v0.11.0 that contains `installId` and
  `milestones`, **When** `aireceipts stats` runs, **Then** the counters read correctly, the
  now-unknown fields are ignored without error, and the file is not corrupted on rewrite.
- **Given** a session transcript in `test/fixtures/`, **When** the receipt renders,
  **Then** the bytes match the committed golden exactly.
- **Given** a source tree where someone re-adds a `fetch()` to `src/`, **When** the suite
  runs, **Then** the R9 guard test fails with the offending file and line.

## Non-goals

- **Keeping a self-hosted telemetry sink.** Out of scope permanently. The fork's position
  is not "send it somewhere else"; it is "do not send."
- **Removing the local counters.** `stats` is a user-facing feature and stays (R6).
- **Removing `src/benchmark/**`.** Adjacent and also outbound-shaped, but it has its own
  command surface and consent flow — SPEC-0101 handles it.
- **Rewriting `docs/telemetry.md`, README, and AGENTS.md I4.** SPEC-0106 does the
  documentation truth-up in one pass, after the code specs land.
- **Preserving upstream mergeability of `src/telemetry/**`.** Accepted cost: future
  upstream merges will conflict in this area. That is the point of the fork.

## Test matrix

| Case | Input | Expected | Req |
|---|---|---|---|
| No network symbols in source | `grep` over `src/**` for `applicationinsights`, `/v2/track` | zero matches | R1 |
| Telemetry module gone | `ls src/telemetry` | ENOENT (state layer relocated) | R2 |
| Call sites removed | `grep -rn "recordCliRun\|flushTelemetry\|noteRunStart" src/` | zero matches | R3 |
| `--telemetry-show` gone | `aireceipts --telemetry-show` | unknown-flag error, exit 2 | R4 |
| No first-run notice | fresh `$HOME`, run `aireceipts --demo` | stderr has no notice text | R5 |
| Env vars inert | `AIRECEIPTS_TELEMETRY=on DO_NOT_TRACK=1 aireceipts stats` | byte-identical to unset | R5 |
| Env vars unset in CI | grep workflows for `AIRECEIPTS_TELEMETRY`/`DO_NOT_TRACK` | zero matches | R5 |
| `stats` preserved | state file with `runCount:5, receiptCount:3` | same text + `--json` as v0.11.0 | R6 |
| exit classification | each `setExitClass` site audited | no orphan seam; suite green | R7 |
| Test suite updated | `npx vitest run` | green, no skipped telemetry specs | R8 |
| Regression fence | inject `fetch("http://x")` into `src/cli/index.ts` | guard test fails, names the file | R9 |
| Goldens unchanged | `node scripts/verify-goldens.mjs` | exit 0, zero regenerated files | R10 |
| Offline parity | egress-blocked run vs. normal run | identical stdout + exit code | R1, R10 |

## Success criteria

- [ ] Zero outbound requests observable from a full CLI exercise under packet capture
      (`receipt`, `week`, `compare`, `stats`, `pr --dry-run`, `statusline`).
- [ ] `src/telemetry/` no longer exists; local state lives under a non-telemetry namespace.
- [ ] The hardcoded Azure connection string appears nowhere in the repo, including tests,
      docs, and git-tracked fixtures. (It stays in history; note that in SPEC-0106 rather
      than rewriting history.)
- [ ] `aireceipts stats` output is byte-identical to v0.11.0 for the same state file.
- [ ] The R9 guard test is committed and demonstrably fails when a `fetch` is reintroduced.
- [ ] Net LOC removed ≥ 2,400 (subsystem 2,600 minus the retained state layer).
- [ ] `npx tsc --noEmit`, `npx eslint . --max-warnings 0`, `npx vitest run`,
      `node scripts/verify-goldens.mjs` all pass unmasked (`echo $?`).
