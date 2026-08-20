---
id: SPEC-0108
title: Detect and remove legacy upstream hook entries on install
status: draft
milestone: M-inhouse-later
depends: [SPEC-0104]
---

# SPEC-0108: Detect and remove legacy upstream hook entries on install

## Purpose

`install-hook` and `uninstall-hook` identify a hook by its **exact command string**
(`src/hook/settings.ts:114` for detection, `:211` for removal). SPEC-0104 R5 changed those
strings, because the old ones invoked upstream's npm package:

| | command written into the user's settings |
|---|---|
| upstream | `npx aireceipts-cli --mini`, `npx -y aireceipts-cli@latest hook pre-push` |
| this fork | `aireceipts --mini`, `aireceipts hook pre-push` |

Anyone who ran `install-hook` under upstream and then installed this fork keeps an orphaned
entry in `~/.claude/settings.json` that this fork's `uninstall-hook` will never match. Left
in place it runs `npx aireceipts-cli` at the end of every session, silently fetching
upstream's package from npm each time.

That is the single supply-chain coupling SPEC-0104 removed, returning through a stale user
config — and **no test in this repo can see it**, because it lives in the user's home
directory, not the tree. `docs/guide/02-install.md` documents a manual fix; this spec makes
the tool handle it.

Serves I4 (local-first, zero unrequested network) at the one boundary the fences cannot
reach.

## Requirements

- **R1** — A `LEGACY_HOOK_COMMANDS` list names every historical command string this project
  has ever written into a user's settings. Seed it from git history, not memory:
  `git log -p --all -- src/hook/settings.ts | grep -E '^\+export const (HOOK|PRE_PUSH_HOOK)_COMMAND'`.
  At minimum: `npx aireceipts-cli --mini`, `npx -y aireceipts-cli@latest hook pre-push`,
  and any `npx aireceipts-cli hook pre-push` variant that shipped.
- **R2** — Detection is a pure, exported function over an already-parsed settings object —
  no I/O — so it is unit-testable with fixture settings, matching the existing
  `hasHookCommand`/`withoutHookCommand` seam. It returns the located legacy entries with
  their event and matcher, never a boolean, so the caller can report *what* it found.
- **R3** — `install-hook` reports legacy entries before writing anything, naming the file
  and the exact command it found, and offers to remove them in the same consent-gated diff
  it already prints for its own write. Declining leaves them untouched and still installs
  the current hook. One prompt, not two.
- **R4** — `uninstall-hook` removes legacy entries in addition to the current ones. This is
  the flow a user reaches for when they want the hook *gone*; leaving a stale entry behind
  because its string changed is the bug this spec exists to fix.
- **R5** — A new subcommand or flag surfaces detection alone, without installing —
  `install-hook --check` or equivalent. An agent or a CI step must be able to ask "is this
  machine carrying a legacy hook?" and get a non-zero exit and a machine-readable line
  without mutating settings. Decide the exact surface during build; state it here when
  chosen.
- **R6** — Every settings mutation stays atomic and backed up, exactly as
  `src/hook/install.ts` already does it. A migration that corrupts a user's Claude Code
  settings is far worse than the stale entry it removes. Reuse the existing write path; do
  not add a second one.
- **R7** — Idempotent: running the migration twice removes nothing the second time and exits
  zero. Running it on a machine that never had upstream installed is a silent no-op.
- **R8** — Scope is `~/.claude/settings.json` and a repo-local `.claude/settings.json` if
  present. `.codex/hooks.json` carries the same stale strings for Codex users — either
  handle it under the same detection (preferred, same list) or state explicitly that it is
  out of scope and why, and keep it in `docs/guide/02-install.md` as a manual step.
- **R9** — Tests cover: a settings file with only legacy entries, only current entries,
  both, neither, a legacy entry under an unexpected matcher, and a malformed settings file
  (must refuse rather than rewrite). Fixture-driven, no real `$HOME` writes.

## Scenarios

- **Given** a `~/.claude/settings.json` containing `npx aireceipts-cli --mini`, **When**
  the user runs `install-hook`, **Then** the output names that entry and its file, the
  prompt offers to remove it, and accepting leaves exactly one hook — the current one.
- **Given** the same file, **When** the user declines the removal, **Then** the legacy entry
  survives, the current hook installs, and the exit code is 0.
- **Given** a settings file with no aireceipts hooks, **When** `install-hook --check` runs,
  **Then** it exits 0 and reports nothing found.
- **Given** a settings file with a legacy entry, **When** `install-hook --check` runs,
  **Then** it exits non-zero, prints the entry, and the file is byte-identical afterwards.
- **Given** a user who wants the hook gone, **When** they run `uninstall-hook`, **Then**
  both legacy and current entries are removed.
- **Given** a settings file that is not valid JSON, **When** any of these run, **Then** the
  file is not written and the error names the file and the parse problem.
- **Given** the migration has already run, **When** it runs again, **Then** nothing changes
  and the exit code is 0.

## Non-goals

- **Scanning for stale workflow files in the user's other repos.** Out of scope: the CLI has
  no license to walk a filesystem looking for `.github/workflows/*.yml`.
  `docs/guide/02-install.md` tells the user to grep. A future `doctor` command could, with
  its own spec.
- **Migrating anything other than hook command strings.** `~/.aireceipts/state.json` already
  degrades gracefully (SPEC-0100 R6) and `telemetry.json` is inert.
- **Auto-removing without consent.** Hook installation has always been consent-gated and
  prints its diff; removal follows the same rule. A tool that edits a user's editor config
  unprompted has earned distrust, whatever the justification.
- **Guessing at strings upstream might ship in future.** R1's list is historical fact from
  this repo's git history, not a pattern match on `npx.*aireceipts`. A regex would risk
  eating a hook a user wrote deliberately.

## Test matrix

| Case | Input | Expected | Req |
|---|---|---|---|
| Legacy list is historical | `git log -p -- src/hook/settings.ts` | every past constant present in `LEGACY_HOOK_COMMANDS` | R1 |
| Detection is pure | call with fixture object | returns located entries; no fs access | R2 |
| Install reports + offers | settings with legacy entry | names file + command; one prompt | R3 |
| Decline is safe | decline the prompt | legacy kept, current installed, exit 0 | R3 |
| Uninstall is thorough | legacy + current present | both removed | R4 |
| Check-only mutates nothing | `install-hook --check` | non-zero on hit, file byte-identical | R5 |
| Atomic write | simulated write failure | original settings intact | R6 |
| Idempotent | run twice | second run no-ops, exit 0 | R7 |
| Codex scope | `.codex/hooks.json` with legacy string | handled, or documented out-of-scope | R8 |
| Malformed settings | invalid JSON | refuses, names file, no write | R9 |

## Success criteria

- [ ] A machine that had upstream's hook installed can reach a clean state with one command
      and one prompt.
- [ ] `uninstall-hook` leaves no aireceipts hook of any vintage behind.
- [ ] Detection is available without mutation, with a non-zero exit an agent can branch on.
- [ ] No settings file is ever written non-atomically or without a backup.
- [ ] `docs/guide/02-install.md`'s manual instructions are updated to point at the command,
      keeping the manual grep only as the fallback for other repos' workflow files.
- [ ] `npx tsc --noEmit`, `npx eslint . --max-warnings 0`, `npx vitest run`,
      `node scripts/verify-goldens.mjs` all pass unmasked (`echo $?`).
