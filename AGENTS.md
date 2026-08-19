# AGENTS.md — aireceipts constitution

*This file is the operating manual (design rationale: `docs/internal/harness.md`). Reading order when documents disagree: AGENTS.md (process + invariants) → specs/SPEC-0000 (product) → the active spec → the matching skill. ≤150 lines,
enforced by CI — if you're adding to it, cut something first.*

## Mission

aireceipts is a local, deterministic CLI that reads AI coding-agent transcripts off disk
(Claude Code, Codex, and other agents) and prints a **cost receipt** for the session: a
per-tool cost/time breakdown, waste lines (loops, downgrades, redundant work), a
an honest cheaper-model story (price-delta arithmetic + routable-spend estimate —
never "model X would have done it" predictions; `compare` measures that), and a compact
handoff block the user can paste into a PR or chat. No servers, no accounts, no dashboards.

## Stack

Node >=20, TypeScript strict, `tsup` (ESM build), `vitest` (tests), `fast-check`
(property tests on pricing/parsing), Stryker (mutation testing on `src/pricing/**`; on demand, no CI job).

## Verification block (identical to CI — run this before you claim done)

```sh
npx tsc --noEmit;                    echo $?
npx eslint . --max-warnings 0;       echo $?
npx vitest run;                      echo $?
node scripts/verify-goldens.mjs;     echo $?
node scripts/determinism-check.mjs --runs=10 -- node scripts/verify-goldens.mjs; echo $?
node scripts/spec-lint.mjs;          echo $?
node scripts/hygiene.mjs;            echo $?
```

**Never pipe these through `tail`/`grep`/`head`.** A pipeline's exit status is the last
command's — piping hides a real failure behind a green-looking summary. Always check `$?`
directly, unmasked. This is the single most common way agents ship broken work undetected.

## File ownership

| Path | Owns | Gate |
|---|---|---|
| `src/parse/` | Vendor transcript adapters (Claude Code, Codex, …) | goldens |
| `src/pricing/` | Pure price-lookup + cost calc functions | **mutation-tested** (on demand), fast-check |
| `src/receipt/` | The receipt renderer (text/JSON output) | **golden-gated** (byte-equal) |
| `src/cli/` | Argument parsing, command surface | vitest |
| `data/prices/` | Cited price tables (per vendor JSON) | hook-enforced citations |

No duplicated truths: one renderer, one price schema, one numbering scheme for specs.

## Invariants (I1–I6 — restate in every spec and skill; never violate)

- **I1 — Deterministic; zero model calls.** Same transcript → byte-identical receipt, on
  any machine, at any time. (Network locality is I4's; I1 is only about determinism.)
- **I2 — Never fabricate a dollar.** `$` renders only when a dated price-table row
  matches the session's model and date; otherwise render tokens. No silent fallback
  prices.
- **I3 — Every number traceable.** Price rows carry cited `sources:`; the attribution
  methodology is one flag away (`--methodology`) and ships in `--json`; cheaper-model
  lines are labeled (arithmetic vs ≈ estimate), and no line ever claims another model
  would have completed the task.
- **I4 — Local-first, always. Zero network in the product path.** The CLI reads transcripts
  off disk and writes to stdout, files, and — only when explicitly invoked — `git`/`gh` for
  PR receipts. There is no telemetry, no analytics, no phone-home, and no kill switch,
  because there is nothing to kill. The one outbound call in the product is the GitHub
  comment upsert behind `pr --post` (`src/pr/commentApi.ts`), which publishes a receipt the
  user asked to publish. The one outbound call in the repo is the manually-dispatched price
  tripwire, which pulls a public dataset and sends nothing. Both are fenced by
  `test/no-telemetry.test.ts`. (SPEC-0100; supersedes SPEC-0002/SPEC-0043.)

- **I5 — The receipt is a byte-stable contract.** Goldens gate all output changes.
- **I6 — Facts, not rankings.** Report what a session cost; never rank models or agents
  as better/worse.

## The maintainer's four buttons

1. Approve/reject spec proposals (drafts never self-approve).
2. One-click cited price-table PRs.
3. Curate the skill surface (agents cannot add or modify skills).
4. Cut release tags (npm publish never happens without the maintainer).

## Current-state inventory

*Updated only by the `release` skill. Keep this section, and only this section, current
after each release — don't hand-edit it elsewhere.*

- **Shipped (git-installed fork, `npm i -g github:mtcarlone/aireceipts`, v0.11.0):** the
  receipt engine and its whole surface — parse adapters (Claude Code, Codex, Cursor,
  Gemini, opencode), cited price tables, per-tool attribution, waste lines (stuck-loop,
  trivial-spans, context-thrash incl. Codex compactions), price-delta + routable-spend,
  `compare`, `week`, `--handoff` (resume packet + standing rules + savings slip), local
  budget line, quota context, statusline v2 + `--cwd` terminal surfaces, subagent rollups
  on every surface, `--details`, `backfill`, `--demo`, `setup` + `integrations`, per-agent
  docs pages, SVG/PNG export, receipt templates, a local `stats` counter, and **PR
  receipts** — multi-session, SHA-anchored, `store=ref` producer + pre-push auto-attach
  hook, with CI rendering and posting from the ref behind a hardened sanitizer and a
  two-job trust boundary (opt-in same-repo enforcement, release-branch exempt globs).
  Lower-bound receipts throughout: every dollar is an explicit `≥ $X` Standard-API floor.
- **Removed in this fork** (`specs/inhouse-dependencies/`): outbound telemetry and the
  Azure pipe (SPEC-0100), the benchmark client (SPEC-0101), the website and its generator
  (SPEC-0102), the PR artifact page + share intents + samosa tip and per-commit tables
  (SPEC-0103), upstream package/repo execution in CI (SPEC-0104), and the external
  scorer + scheduled mutation job (SPEC-0105).
- **Building:** SPEC-0065 R5 (local `--list`/`week`/`stats` reads of `refs/receipts` +
  prune) is not wired. SPEC-0066 R5 (agent-built vs hand-written enforcement
  discrimination) is not built — opt-in enforcement stays coarse, same-repo vs fork only.
- **Draft:** SPEC-0039 (human-authored PRs); SPEC-0107 (`update-price`, deferred).

## Working here

- Every non-trivial change starts from a spec under `specs/`. See `specs/TEMPLATE.md` and
  `specs/SPEC-0000-product.md`.
- One skill per task type, under `.claude/skills/`. Agents pick the matching skill; they
  do not improvise a workflow.
- Hooks are law: a hook exit code of 2 blocks the action. Don't work around a hook —
  fix what it's rejecting.
