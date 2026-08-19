---
id: SPEC-0106
title: Truth up the constitution, README, and docs after divestment
status: shipped
milestone: M-inhouse
depends: [SPEC-0100, SPEC-0101, SPEC-0102, SPEC-0103, SPEC-0104, SPEC-0105]
---

# SPEC-0106: Truth up the constitution, README, and docs after divestment

## Purpose

SPEC-0100 through SPEC-0105 change what the tool *does*. This spec changes what the repo
*claims*, so the two match. That matters more than usual here, because the single worst
finding in the audit was a documentation/code mismatch: `src/telemetry/config.ts:20-28`
states in prose that "No real Azure Application Insights resource is wired up yet. This is
deliberately empty" — twelve lines above a live connection string. A repo that lies to
itself in a comment will lie to a user in a README.

The largest single edit is invariant **I4**. Upstream's I4 (`AGENTS.md`) reads
"Local-first; diagnostics + adoption telemetry, disclosed and escapable… The only network
call is content-free telemetry (Azure App Insights)…". After SPEC-0100 that sentence is
false in the fork's favor, and the fork should say the stronger, simpler thing.

This spec lands **last**, in one pass, after the code has stopped moving.

## Requirements

- **R1** — `AGENTS.md` I4 is rewritten to the fork's actual posture:
  **"I4 — Local-first, always. Zero network in the product path. The CLI reads transcripts
  off disk and writes to stdout, files, and (only when explicitly invoked) `git`/`gh` for PR
  receipts. There is no telemetry, no analytics, no phone-home, and no kill switch, because
  there is nothing to kill. The single external fetch in this repo is the
  manually-dispatched price tripwire (SPEC-0105 R5), which pulls a public price dataset and
  sends nothing — it is maintenance tooling, not the product path."** I1's "zero network in the product path" and the new I4 must
  not contradict each other; if they now say the same thing, merge them and renumber, or
  scope I1 to determinism and I4 to locality — state which, don't leave both ambiguous.
- **R2** — `AGENTS.md` is re-checked against its own ≤150-line CI limit after the edit, and
  the "Current-state inventory" section is rewritten to describe *this fork's* shipped
  surface. Today it advertises telemetry, the landing + docs sites, share/artifact links,
  and npm publication — all of which SPEC-0100/0102/0103/0104 remove.
- **R3** — `docs/telemetry.md` is deleted, not edited. There is no telemetry to document.
  `docs/trust.md` is rewritten around the stronger claim (nothing leaves the machine) rather
  than the weaker disclosed-telemetry claim.
- **R4** — Every remaining docs reference to telemetry is removed or corrected. Inventory
  from the audit: `README.md`, `docs/faq.md`, `docs/guide/01-getting-started.md`,
  `docs/guide/12-troubleshooting.md`, `docs/agents/{claude-code,codex,gemini}.md`,
  `docs/pr-receipts.md`. Historical documents — `docs/releases/*-verdict.md`,
  `docs/CHANGELOG.md`, `docs/internal/**`, `docs/spikes/**` — are **not** rewritten: they
  are dated records of what was true then. Add a one-line banner to `docs/internal/` and
  `docs/releases/` noting they predate the fork's divestment.
- **R5** — Docs-guarding tests are updated to assert the new truth rather than deleted:
  `test/readme-guard.test.ts`, `test/faq-doc.test.ts`, `test/trust-doc.test.ts` should, after
  this spec, fail if a telemetry claim reappears in user-facing docs. Turn the guards
  around; do not remove them.
- **R6** — The README states the fork's provenance plainly and early: that this is a fork of
  `anandgupta42/receipts`, what was removed and why (telemetry, website, external
  dependencies), and that prices in `data/prices/**` are maintained on this fork's own
  cadence. Apache-2.0 attribution in `NOTICE` is preserved untouched (SPEC-0103 R7).
- **R7** — **Azure key disclosure (maintainer decision, 2026-08-17: disclose, don't rewrite).**
  The instrumentation key removed by SPEC-0100 **remains in git history**; this fork does not
  rewrite history. `SECURITY.md` records the facts plainly and without editorializing:
  - the connection string was committed by the upstream project (`anandgupta42/receipts`)
    and published by upstream in a public repository — it did not originate in this fork;
  - it is an Application Insights **ingestion** key, a write-only address, not a credential
    that can read data out;
  - the resource it addresses belongs to upstream, so rotation and revocation are upstream's
    to perform — this fork cannot and does not attempt it;
  - this fork's remediation is to remove the send path entirely (SPEC-0100), which it has.

  Keep it factual and short. State who committed it and who owns the resource, because a
  reader needs that to judge the risk — not to assign fault. No speculation about intent.
- **R8** — The skill surface under `.claude/skills/` is reconciled with reality. Skills that
  drive removed surfaces need review: `update-prices` (still valid, price tables stay),
  `use-aireceipts` (references removed flags?), `release` / `release-manager` (npm publish
  posture changed by SPEC-0104 R7), `review-docs` (site gone). Each skill is either updated
  or removed; none is left referencing a deleted command or path.
- **R9** — `scripts/hygiene.mjs`, `scripts/preflight-release.mjs`, and `scripts/ship-check.mjs`
  are re-read end to end and any check referencing a removed surface is removed with it.
  These scripts encode a lot of upstream's shipping assumptions and will quietly fail or
  quietly pass-through otherwise.
- **R10** — The specs in `specs/inhouse-dependencies/` are moved to `status: shipped` as each
  lands, and the README's decision log records the maintainer's answers to the four open
  decisions.
- **R11** — **The `npx aireceipts-cli` instruction sweep.** Found during the SPEC-0104 build
  and owned by no spec until now: roughly 20 documentation and template files tell a human or
  an agent to run `npx aireceipts-cli`, which installs and executes **upstream's** package.
  SPEC-0104 fixed every *executable* surface; these are the *instruction* surfaces, and they
  produce the identical outcome the moment someone follows them. Inventory:
  - `README.md` (6 occurrences), `CONTRIBUTING.md`, `docs/pr-receipts.md` (11),
  - `docs/guide/*.md` (7 files), `docs/agents/*.md` (5 files),
  - `.github/pull_request_template.md` — every contributor is told this on every PR,
  - `.claude/skills/build-spec/SKILL.md` — an *agent* instruction, so it self-executes,
  - `docs/internal/launch-kit.md`, `docs/internal/releasing.md`.

  All become the fork's install form (SPEC-0104's `INSTALL_COMMAND` / `aireceipts`, or
  `node dist/cli.js` for in-repo contributor steps). Historical records under
  `docs/releases/**`, `docs/spikes/**`, `docs/internal/research/**`, and `CHANGELOG.md` are
  exempt per R4 — they are dated records, and get the same banner.
- **R12** — **Security and support reports are routed to this fork, not upstream.**
  `SECURITY.md:5` sends vulnerability reports to upstream's GitHub Security Advisories form,
  and `.github/ISSUE_TEMPLATE/config.yml:4,7` points the issue chooser at upstream's site and
  advisory form. A vulnerability in *this fork's* code would be disclosed to a maintainer who
  cannot patch it and to a project that no longer contains the code. Both are retargeted at
  this fork; `.github/SUPPORT.md` and `.github/CODE_OF_CONDUCT.md` get the same treatment.
  R12 has **no dependency on any other spec in this milestone** — it is a live misroute, not
  a consequence of divestment, and may land ahead of the rest of this spec.

## Scenarios

- **Given** a new reader opening `AGENTS.md`, **When** they read I1–I6, **Then** no
  invariant permits a network call in the product path and no two invariants contradict.
- **Given** a search for "telemetry" across `README.md` and `docs/{guide,agents}/**`,
  **When** run after this spec, **Then** there are zero hits.
- **Given** the same search across `docs/releases/**`, **Then** hits remain, each under a
  banner marking the document as pre-divestment history.
- **Given** someone re-adds a telemetry claim to the README, **When** the suite runs,
  **Then** `test/readme-guard.test.ts` fails.
- **Given** a reader of `SECURITY.md`, **When** they ask "was a credential ever committed
  here," **Then** the answer and the fork's reasoning are stated, not hidden.
- **Given** each skill in `.claude/skills/`, **When** invoked, **Then** it references only
  commands, flags, and paths that still exist.
- **Given** `node scripts/hygiene.mjs`, **When** run on a clean tree, **Then** it passes and
  every check it runs corresponds to a surface that still exists.

## Non-goals

- **Rewriting git history.** Explicitly rejected in R7 with the reason. Revisit only if the
  key turns out to be read-capable or if upstream asks.
- **Rewriting historical release verdicts and internal research.** They are dated records
  (R4). Banners, not edits.
- **Changing `LICENSE` or `NOTICE`.** Apache-2.0 obligations are untouched.
- **Renaming the project.** Out of scope; SPEC-0104 R7 settles only the *publish* posture.
- **Landing before the code specs.** This spec is worthless if written against a moving
  target — hence `depends:` on all six.

## Build notes (landed 2026-08-18/19, in two parts)

- **R1 landed early, with SPEC-0100.** Leaving I4 licensing a pipe that no longer existed
  — in the document every agent reads first — was not worth one commit of latency. It also
  surfaced that I1 claimed "zero network in the product path" too; I1 is now scoped to
  determinism, I4 to locality.
- **R3: `docs/trust.md` needed no rewrite.** The requirement assumed it made the weaker
  disclosed-telemetry claim. It never did — it was already accurate, so it got one
  paragraph stating the stronger fact rather than a correction. Worth recording: the spec
  was wrong about the document, not the document about the product.
- **R5 inverted four guards rather than deleting them**, so a returning claim fails the
  build: readme-guard now requires `docs/telemetry.md` to be ABSENT and bans
  `AIRECEIPTS_TELEMETRY` / `DO_NOT_TRACK` / `--telemetry-show`; the FAQ's canonical-link
  table points at `fork.md`.
- **R12's misroute class was wider than SECURITY.md.** `.github/CODE_OF_CONDUCT.md` named
  the upstream maintainer as the conduct contact and sent advisories to upstream's form.
  The fence missed it because its ratchet tier counts files, it does not read them —
  a real limit of a count-based ratchet, recorded here rather than papered over.
- **R9 turned up a broken recipe, not just stale prose.** `docs/pr-receipts.md`'s inline
  copy of the self-contained CI caller was missing the install step the committed
  `docs/adopt/pr-check-caller.yml` has, so copy-pasting it produced a workflow that ran
  `aireceipts pr-check` with nothing installed. `docs/internal/releasing.md` was 120 lines
  of OIDC trusted-publishing runbook for a deleted workflow; rewritten for the git-tag
  model with a real install-verification step.
- **R8:** four skills reconciled — `review-docs` (telemetry↔schema parity surface),
  `add-issue` (SPEC-0043 events), `release-manager` (`npm publish --dry-run` refuses on a
  private package), and `release` (drove the deleted publish workflow).
- **Ratchet: 24 → 7.** The 7 remaining files name upstream deliberately. The goal was
  always zero *couplings*, not zero *mentions* — a fork that never names its upstream is
  less honest, not cleaner.

## Test matrix

| Case | Input | Expected | Req |
|---|---|---|---|
| I4 rewritten | `AGENTS.md` | no network permitted in product path; no I1/I4 contradiction | R1 |
| Constitution size | `AGENTS.md` line count | ≤150, CI gate passes | R2 |
| Inventory accurate | `AGENTS.md` current-state section | describes only surfaces that exist | R2 |
| Telemetry doc gone | `ls docs/telemetry.md` | ENOENT | R3 |
| Trust doc rewritten | `docs/trust.md` | claims zero-network, not disclosed-telemetry | R3 |
| User docs clean | `grep -rn telemetry README.md docs/guide docs/agents` | zero hits | R4 |
| History preserved | `grep -rn telemetry docs/releases` | hits present, banner added | R4 |
| Guards inverted | add a telemetry claim to README | `readme-guard` fails | R5 |
| Provenance stated | README first screen | fork origin + what was removed | R6 |
| Key disclosure | `SECURITY.md` | states origin (upstream), key type (ingest-only), owner of rotation, and this fork's remediation | R7 |
| Skills reconciled | each `.claude/skills/*` | no reference to a deleted command/path | R8 |
| Ship scripts current | `hygiene.mjs`, `preflight-release.mjs`, `ship-check.mjs` | no checks for removed surfaces | R9 |
| Spec statuses | `specs/inhouse-dependencies/*.md` | shipped as landed; decisions logged | R10 |
| Instruction sweep | `grep -rn "npx aireceipts-cli" README.md CONTRIBUTING.md docs/guide docs/agents docs/pr-receipts.md .github .claude/skills` | zero hits | R11 |
| Historical exempt | same grep over `docs/releases`, `docs/spikes`, `CHANGELOG.md` | hits remain, banner added | R11 |
| Security routing | `SECURITY.md`, `.github/ISSUE_TEMPLATE/config.yml` | advisory + chooser URLs name this fork | R12 |

## Success criteria

- [ ] Nothing in `AGENTS.md`, `README.md`, `docs/guide/**`, `docs/agents/**`, `SECURITY.md`,
      or `docs/trust.md` claims a capability the code no longer has — verified by reading
      each end to end, not by grep alone.
- [ ] The documentation/code mismatch class that produced the `config.ts:20-28` comment is
      guarded against by the inverted doc tests (R5) plus SPEC-0100 R9's source fence.
- [ ] A new contributor can read `AGENTS.md` and the README and correctly predict the tool's
      network behavior with no surprises.
- [ ] `npx tsc --noEmit`, `npx eslint . --max-warnings 0`, `npx vitest run`,
      `node scripts/verify-goldens.mjs`, `node scripts/spec-lint.mjs`,
      `node scripts/hygiene.mjs` all pass unmasked (`echo $?`).
