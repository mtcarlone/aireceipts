# In-house dependencies — fork divestment program

*Audit date: 2026-08-17 · against `feat/strip-adjust` at `34867fa` (v0.11.0)*

> **Picking this up fresh, or handing it to an agent? Start with
> [PROMPT.md](./PROMPT.md).** It carries the work queue in priority order, the decisions
> already made, and the traps this work actually hit.

## Why this exists

This repo is a fork of `anandgupta42/receipts`. The fork exists to control what ships and
when. Upstream built the tool with three things a private fork should not carry:

1. an **outbound telemetry pipe** to a third-party analytics vendor,
2. a **public marketing/docs website** that must be built, deployed, and kept fresh, and
3. **runtime and CI dependencies on infrastructure the fork does not own** — including,
   critically, a CI job that runs the *upstream author's* npm package against this repo's
   PRs.

The happy path — read local transcripts, print a receipt with an honest cost floor — needs
none of it. These specs remove all three.

## What the audit found

### Bucket 1 — Outbound telemetry and requests

| Finding | Location | Severity |
|---|---|---|
| Azure Application Insights ingest, **live connection string hardcoded and enabled by default** | `src/telemetry/config.ts:33` | **High** |
| `fetch()` POST to `…/v2/track` on every CLI run, 300 ms budget | `src/telemetry/sender.ts:47` | **High** |
| 2,600 LOC telemetry subsystem: 8 event types, install-id hashing, activation milestones, first-run notice | `src/telemetry/**` | High |
| 91 telemetry call sites outside the module; 24 test files assert on it | `src/cli/**`, `src/pr/index.ts`, `test/**` | Medium |
| Benchmark client — consent prompt + payload builder for a cohort server that does not exist | `src/benchmark/**` (638 LOC), `src/cli/commands/benchmark.ts` | Medium |
| Social share-intent URL builders (X, LinkedIn) | `src/pr/share.ts:15,18` | Low |

The telemetry module's own header comment claims *"No real Azure Application Insights
resource is wired up yet. This is deliberately empty"* (`src/telemetry/config.ts:20-28`) —
but the constant twelve lines below it holds a real instrumentation key pointing at
`eastus-8.in.applicationinsights.azure.com`. The comment is stale; the pipe is **on by
default in every environment, including CI** (see the 2026-07-08 amendment note at
`src/telemetry/config.ts:10-17`). This is the single most important finding in the audit.

→ **SPEC-0100** (telemetry), **SPEC-0101** (benchmark client)

### Bucket 2 — Website

| Finding | Location | Cost to carry |
|---|---|---|
| 52 files / 1.8 MB / ~13k lines of HTML, SVG, GIF, PNG under `site/` | `site/**` | Every docs edit |
| 949-line static-site generator | `scripts/build-docs-site.mjs` | Maintenance |
| CI hard gate: committed `site/docs` must be byte-identical to a fresh render | `scripts/hygiene.mjs:267-286` | **Blocks every docs PR** |
| GitHub Pages deploy workflow | `.github/workflows/pages.yml` | Infra |
| Landing-CSS guard, asset regeneration, SEO/share/samosa tests | `scripts/check-landing-css.mjs`, `scripts/site-assets.mts`, `test/site-seo.test.ts`, `test/site-share.test.ts`, `test/samosa-page.test.ts` | Test time |

The freshness gate is the real tax: a one-word README or guide edit fails `hygiene.mjs`
until you rebuild and commit 52 generated HTML files. Deleting the site deletes the gate.

→ **SPEC-0102**

### Bucket 3 — External dependencies and infrastructure

| Finding | Location | Why it's a problem for a fork |
|---|---|---|
| PR-receipt CI checks out **`anandgupta42/receipts@main`** and runs **`npx -y aireceipts-cli@latest`** | `.github/workflows/pr-receipt-check.yml:41-54` | Upstream controls code executing in this repo's CI |
| Adopter recipes tell users to run `npx -y aireceipts-cli@latest` and `uses: anandgupta42/receipts/…@latest` | `src/setup/integrations.ts:34,58,80` | Ships upstream's package, not the fork's |
| PR artifact links point at upstream's GitHub Pages viewer | `src/pr/publish.ts:19,22,26` | Links die when upstream's site does; requires SPEC-0102's site |
| `funding` field → upstream's samosa tip page | `package.json` | Fork solicits money for upstream |
| Price tripwire fetches a third-party dataset (`BerriAI/litellm`) on a daily cron, opens issues | `scripts/price-tripwire.mjs:10,95`, `.github/workflows/price-scan.yml` | Third-party data + scheduled infra |
| Cite-check performs live GET against every cited price source | `scripts/cite-check.ts:119` | Network in a hook/CI gate |
| OSSF Scorecard uploads a SARIF supply-chain report | `.github/workflows/scorecard.yml` | External service, public scoring |
| Stryker mutation testing (2 devDeps, cached CI job) | `stryker.config.json`, `.github/workflows/mutation.yml` | Heavy CI infra |
| `actionlint` + `gitleaks` binaries downloaded via `curl` at CI time | `.github/workflows/hygiene.yml:62,94,123,159` | Network in every hygiene run |

→ **SPEC-0103** (link/funding severance), **SPEC-0104** (CI supply chain), **SPEC-0105**
(external services and dev-infra)

### What is fine — explicitly keep

- **`zod`** — MIT, pure JS, no infra.
- **`@resvg/resvg-js`** — MPL-2.0, open source, ships as a prebuilt native binary via npm.
  It needs no service and no account. It is a dependency, not infrastructure. `--png`
  stays. (Called out because it *looks* like a candidate; it isn't one.)
- **`data/prices/**`** — local cited JSON. Stale, but local. Freshness is a separate
  problem from divestment, and is deliberately not solved here.
- **Local `state.json` counters** backing `aireceipts stats` — on-disk only, never sent.
  They survive SPEC-0100 with the network path amputated.

## The specs

| Spec | Bucket | Removes | Risk |
|---|---|---|---|
| [SPEC-0100](./SPEC-0100-remove-outbound-telemetry.md) | 1 | The Azure pipe and the whole telemetry subsystem | Medium — 91 call sites |
| [SPEC-0101](./SPEC-0101-remove-benchmark-client.md) | 1 | `benchmark` command + client | Low |
| [SPEC-0102](./SPEC-0102-retire-website.md) | 2 | `site/`, its generator, deploy, and gates | Low |
| [SPEC-0103](./SPEC-0103-sever-upstream-hosted-links.md) | 1+3 | Viewer/share/samosa/funding links | Medium — decision required |
| [SPEC-0104](./SPEC-0104-fork-owned-ci-supply-chain.md) | 3 | `@latest` + upstream-repo execution in CI | **High value** |
| [SPEC-0105](./SPEC-0105-external-service-dependencies.md) | 3 | Scorecard, Stryker, curl'd binaries, cron fetches | Low |
| [SPEC-0106](./SPEC-0106-truth-up-constitution-and-docs.md) | all | The claims left false by 0100–0105 | Low — must land last |
| [SPEC-0107](./SPEC-0107-user-invoked-price-refresh.md) | — | *Adds* `update-price`; **deferred, not this wave** | — |
| [SPEC-0108](./SPEC-0108-legacy-hook-migration.md) | follow-on | *Adds* legacy-hook detection + removal | Medium — user config |
| [SPEC-0109](./SPEC-0109-fork-package-identity.md) | follow-on | *Adds* a build discriminator | Low — decision required |
| [SPEC-0110](./SPEC-0110-upstream-merge-procedure.md) | follow-on | *Adds* the upstream merge procedure | Low — needed before first merge |

## Carve-out status — COMPLETE (2026-08-19)

All eight specs landed. `SPEC-0107` (`update-price`) remains deferred by design.

| Spec | Status |
|---|---|
| SPEC-0100 — telemetry | **shipped** — Azure pipe gone, 3,678 lines removed |
| SPEC-0101 — benchmark client | **shipped** |
| SPEC-0102 — website | **shipped** — 15,291 lines removed; landed early, it was blocking docs work |
| SPEC-0103 — upstream links | **shipped** — artifact/share/samosa gone, 74 goldens regenerated |
| SPEC-0104 — CI supply chain | **shipped** |
| SPEC-0105 — external services | **shipped** |
| SPEC-0106 — docs truth-up | **shipped** |
| SPEC-0107 — `update-price` | *draft, deferred* — promote when wanted |

### What the fence says now

`test/fork-supply-chain.test.ts`:
- **Tier 1 (hard fail):** zero upstream package or repo references in any executable
  surface — workflows, hooks, adopter kit, `src/`, `scripts/`. The `DEFERRED` allowlist
  is **empty**; every entry was cleared by the spec that owned it.
- **Tier 2 (ratchet):** 24 → 7. The 7 remaining files name upstream *as* upstream —
  README, `faq.md`, `fork.md`, `02-install.md`, plus two historical notes. That is
  deliberate: the goal is zero **couplings**, not zero **mentions**.

`test/no-telemetry.test.ts`: zero `fetch`/`node:http`/`applicationinsights`/`/v2/track`
in `src/`, with exactly one allowlisted caller — `src/pr/commentApi.ts`, the GitHub
comment upsert behind `pr --post`. Red-path verified.

### Decision log — closing round (2026-08-19)

| Decision | Verdict |
|---|---|
| Per-commit cost tables | **Let them go**; recover from git if missed |
| `docs/internal/cii-best-practices.md` | **Deleted** — same reasoning as the Scorecard job (SPEC-0105 R1) |
| SPEC-0107 `update-price` | **Hold** until prices are refreshed by hand once — do the task before building the tool |
| Sequencing | **Push + PR first**; the rewritten CI has never executed |

### Known consequences worth revisiting

- **Per-commit cost tables (SPEC-0031) are gone.** They rendered only on the artifact
  page, so dropping `--artifact` took them. *Maintainer decision 2026-08-19: let them go
  for now* — rebuilding speculatively would mean designing a comment section against the
  size cap for a feature nobody has asked for. Recover with
  `git show d7df808^:src/pr/perCommit.ts` if the comment turns out to feel thin.
- **The Azure key stays in git history**, disclosed in `SECURITY.md` rather than rewritten.

## Recommended sequencing

```
WAVE 1 (independent, parallel)
  SPEC-0104  CI supply chain      ← land first; it is the live risk
  SPEC-0101  benchmark client     ← smallest, proves the removal pattern
  SPEC-0105  external services

WAVE 2
  SPEC-0100  telemetry            ← largest blast radius
  SPEC-0103  upstream links       ← needs your decision (see below)

WAVE 3
  SPEC-0102  website              ← unblocked: decision 1 dropped the viewer

WAVE 4
  SPEC-0106  constitution + docs  ← truth-up, once nothing else moves

LATER (not this milestone)
  SPEC-0107  update-price         ← promote only after 0106 ships
```

## Decision log — all resolved 2026-08-17

| # | Decision | Verdict | Lands in |
|---|---|---|---|
| 1 | PR artifact viewer | **Drop it** — option (a). `--artifact`, `--share`, the viewer, and the artifact branch push all go; the PR comment is the deliverable. Discharges SPEC-0102's ordering dependency. | SPEC-0103 R2 |
| 2 | Telemetry env vars | **Drop them.** `AIRECEIPTS_TELEMETRY` and `DO_NOT_TRACK` are removed entirely, including from workflow env blocks — no documented no-ops. | SPEC-0100 R5 |
| 3 | Stryker | **Delete the workflow; keep the tool**, conditional on it staying quiet — no CI job, no schedule, no tracked artifacts, no advisories. If any of the four fails, the devDeps and config go too. | SPEC-0105 R3 |
| 4 | Price tripwire | **Keep — the one external dependency this fork retains.** Cron dropped to `workflow_dispatch`. Documented as the sole surviving fetch so "zero network" stays an accurate claim. | SPEC-0105 R5, R5a |
| — | Azure key in history | **Disclose, don't rewrite.** `SECURITY.md` states that upstream committed and published it, that it is ingest-only, that rotation is upstream's to perform, and that this fork's remediation is removing the send path. | SPEC-0106 R7 |

### Follow-on from decision 4

The maintainer's ask — *"nice to have this be based in both the repo AND provide users a way
to update for the agent provider of their choosing (`--update-price anthropic` / `all`)"* —
is captured as **[SPEC-0107](./SPEC-0107-user-invoked-price-refresh.md)**, `status: draft`,
milestone `M-inhouse-later`. It is **explicitly not part of this wave**. It is written now
so the divestment specs don't foreclose it: SPEC-0100 R9's "zero network call sites" guard
would otherwise have to be re-argued from scratch, and SPEC-0107 R5 defines the single
allowlisted exception in advance.

The design tension worth knowing before it gets promoted: a community price dataset is a
*drift signal*, not a citable vendor source. A command that writes scraped numbers into the
price table breaks I2 (never fabricate a dollar) and I3 (every number traceable). So the
spec's first cut is **report-only** — tell the user what drifted and by how much — with
write mode gated on being able to render that provenance honestly on the receipt.
