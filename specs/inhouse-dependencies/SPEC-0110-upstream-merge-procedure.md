---
id: SPEC-0110
title: A repeatable procedure for merging upstream without undoing the carve-out
status: draft
milestone: M-inhouse-later
depends: [SPEC-0100, SPEC-0102, SPEC-0103, SPEC-0104, SPEC-0105, SPEC-0106]
---

# SPEC-0110: A repeatable procedure for merging upstream without undoing the carve-out

## Purpose

This fork removed ~23,000 lines that upstream still maintains. Upstream keeps shipping —
new price tables, new adapters, parser fixes — and some of that is worth having. But a
naive `git merge upstream/main` reintroduces, by construction:

- `src/telemetry/**` and its Azure connection string (deleted, SPEC-0100)
- `site/**` and the docs-site freshness gate (deleted, SPEC-0102)
- `--artifact` / `--share` / `--samosa` and the upstream-hosted viewer (deleted, SPEC-0103)
- `npx aireceipts-cli@latest` in workflows, recipes, and hook strings (SPEC-0104)
- the Scorecard job and the scheduled mutation job (SPEC-0105)
- every telemetry claim in the docs (SPEC-0106)

Two fences catch most of that — `test/no-telemetry.test.ts` and
`test/fork-supply-chain.test.ts` — and they are the reason a bad merge fails loudly rather
than landing quietly. But a fence tells you *that* something is wrong, not *what to do*.
Right now the knowledge of which deletions are deliberate lives in eight spec documents and
one long conversation. That is not a procedure, and it will not survive a six-month gap or a
different person.

This spec writes the procedure down and makes the "what is deliberately absent" list
machine-readable.

## Requirements

- **R1** — A committed manifest of deliberate absences: path or pattern → the spec that
  removed it → one line of why. Machine-readable (JSON or a typed module), because R4 reads
  it. It is the single answer to "was this deleted on purpose?" and replaces grepping eight
  specs. Seed it from the shipped specs, not from memory.
- **R2** — A documented merge procedure in `docs/internal/` covering, in order:
  1. add/refresh the `upstream` remote and fetch (never a tracking branch on `main`);
  2. **review upstream's diff before merging** — `git log --oneline main..upstream/main` and
     `git diff --stat main..upstream/main` — deciding what is wanted rather than taking all;
  3. merge or cherry-pick on a branch, never onto `main` directly;
  4. run the fences FIRST, before the rest of the suite, because they fail fastest and
     most informatively;
  5. resolve conflicts using R1's manifest as the authority on deletions;
  6. the full verification block;
  7. what to do when upstream changed a file this fork rewrote (see R5).
- **R3** — The procedure states the **default resolution rule** explicitly: *in a conflict
  touching a path in the absence manifest, this fork's deletion wins.* Re-adding requires a
  spec amendment, not a merge decision made at 11pm. Say it in the imperative so it can be
  followed without re-deriving the reasoning.
- **R4** — A check — script or test — that reads R1's manifest and fails if any listed path
  has reappeared. This is distinct from the existing fences: those match *content patterns*
  (`npx aireceipts-cli`, `anandgupta42`, `fetch(`), so they would miss, say, `site/`
  returning with no upstream string in it, or `--artifact` coming back under a new name.
  Path-level absence and content-level absence are different properties and need different
  checks.
- **R5** — The procedure names the files where this fork's version and upstream's will
  *always* conflict, so the resolver expects them: `src/receipt/branding.ts`,
  `src/cli/index.ts`, `src/cli/types.ts`, `src/cli/context.ts`, `src/cli/options.ts`,
  `src/pr/index.ts`, `src/pr/body.ts`, `src/pr/sanitize.ts`, `AGENTS.md`, `README.md`,
  `package.json`, and every workflow. For each, one line on what this fork's version does
  differently, so a resolver is not reverse-engineering intent from a conflict marker.
- **R6** — The procedure covers the **goldens** case specifically. Upstream's goldens carry
  its own footer (`npx aireceipts-cli`, `github.com/anandgupta42/receipts`); this fork's
  carry the git-install footer. Every golden will conflict on those lines. The rule: take
  this fork's footer, then **regenerate rather than hand-merge** —
  `node scripts/verify-goldens.mjs --update` — and review by category as SPEC-0103 R5 did.
  Hand-merging 74 golden files is how a wrong dollar figure lands.
- **R7** — The procedure states what is genuinely *worth* merging, so this does not become
  "never merge upstream": `data/prices/**` (cited price rows — the main reason to bother),
  `src/parse/**` (adapter fixes and new agents), `src/pricing/**` (cost-math corrections).
  And what is not: anything under the absence manifest, plus `site/`, `src/telemetry/`, and
  the workflows.
- **R8** — Record the merge-base each time. Without it, the next merge either re-litigates
  resolved conflicts or silently skips upstream commits. A note in
  `docs/internal/upstream-merges.md` (date, upstream sha, what was taken, what was refused)
  is enough — it is the fork's own audit trail, and R1's manifest is only trustworthy if
  someone can see when it was last checked against reality.
- **R9** — Prove the procedure on a real merge before marking this spec shipped. A procedure
  nobody has executed is a guess. Use whatever upstream has actually shipped since the fork
  point; if that is nothing, say so and mark the spec `approved` rather than `shipped`.

## Scenarios

- **Given** upstream has shipped new Anthropic price rows, **When** the maintainer follows
  the procedure, **Then** the price rows land, no telemetry module returns, and both fences
  plus the path-absence check pass.
- **Given** a merge that reintroduces `src/telemetry/config.ts`, **When** the suite runs,
  **Then** `test/no-telemetry.test.ts` fails naming the file, and the path-absence check
  fails naming the spec that removed it.
- **Given** a merge that reintroduces `site/` with no upstream strings in it, **When** the
  suite runs, **Then** the content fences pass but R4's path check fails — which is the case
  R4 exists for.
- **Given** a conflict in `src/receipt/branding.ts`, **When** the resolver consults R5,
  **Then** the guidance says which side wins and why, without reading a spec.
- **Given** 74 conflicted goldens, **When** the resolver follows R6, **Then** they
  regenerate from source and the review is by category, not by file.
- **Given** a merge completed, **When** the next one starts, **Then** R8's log gives the
  previous upstream sha so the diff is scoped to what is genuinely new.

## Non-goals

- **Automating the merge.** Explicitly rejected. Deciding what upstream work is wanted is a
  judgment call; this spec makes the judgment *cheap and safe*, not absent.
- **Tracking upstream continuously.** No scheduled job, no bot, no `upstream` tracking
  branch on `main`. Merging is a deliberate act on a branch — the whole point of the fork is
  controlling when things arrive.
- **Contributing back.** Sending the fork's changes upstream is a separate question with its
  own etiquette; nothing here presumes an answer.
- **Preserving mergeability by softening the carve-out.** Accepted cost, stated in
  SPEC-0100's non-goals: future merges conflict in the removed areas. The fences make that
  loud instead of silent, which is the desired trade.

## Test matrix

| Case | Input | Expected | Req |
|---|---|---|---|
| Manifest exists + machine-readable | the committed file | parses; every entry names a spec | R1 |
| Procedure is ordered | `docs/internal/` doc | seven numbered steps, fences before the suite | R2 |
| Default rule is stated | same doc | "this fork's deletion wins" in the imperative | R3 |
| Path-absence check fails on return | restore `site/` (empty, no upstream strings) | check fails naming the spec | R4 |
| Content fences still complement it | restore `src/telemetry/config.ts` | no-telemetry fence fails too | R4 |
| Always-conflict list is complete | merge a real upstream commit | every conflicted file appears in R5's list, or R5 is amended | R5 |
| Goldens regenerate, not hand-merge | conflicted goldens | `--update` + category review; no `$` drift | R6 |
| Worth-merging list is honest | `data/prices/**` upstream change | procedure says take it | R7 |
| Merge log written | after a merge | date, sha, taken, refused | R8 |
| Procedure executed once | a real merge | spec `shipped`; otherwise `approved` | R9 |

## Success criteria

- [ ] A person who has never read this conversation can merge an upstream price-table change
      safely, following one document.
- [ ] "Was this deleted on purpose?" is answered by a file, not by archaeology across eight
      specs.
- [ ] A merge that reintroduces a removed surface fails the build — whether or not it
      carries an upstream string.
- [ ] The always-conflict list matches what a real merge actually conflicts on.
- [ ] `npx tsc --noEmit`, `npx eslint . --max-warnings 0`, `npx vitest run`,
      `node scripts/verify-goldens.mjs`, `node scripts/hygiene.mjs` all pass unmasked
      (`echo $?`).
