# In-house dependencies — fork divestment program

*Audit date: 2026-08-17 · against `feat/strip-adjust` at `34867fa` (v0.11.0)*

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

## Carve-out status (updated 2026-08-17)

| Spec | Status |
|---|---|
| SPEC-0104 — CI supply chain | **shipped** |
| SPEC-0102 — website | **shipped** (landed early: the site was blocking docs work) |
| SPEC-0101 — benchmark client | **shipped** |
| SPEC-0105 — external services | **shipped** |
| SPEC-0103 — upstream links | *partial* — funding stripped; the rendering half is pending |
| SPEC-0106 — docs truth-up | *partial* — R1 (I4), R11 sweep, R12 routing landed; docs/telemetry.md + the rest pending |
| SPEC-0100 — telemetry | **shipped** — the Azure pipe is gone; 3,678 lines removed |

### Upstream references still in the tree

The fence (`test/fork-supply-chain.test.ts`) hard-fails on any upstream package or repo
reference in an executable surface, and ratchets the rest. **13 files** still name upstream,
down from 24. Every one is accounted for:

| What | Where | Owner |
|---|---|---|
| Rendered receipt footer (`INSTALL_FOOTER_TEXT`, `REPOSITORY_URL`) | `src/receipt/branding.ts` + **7 doc samples** + 74 goldens | SPEC-0103 R5/R6 |
| PR-comment details hint | `src/pr/body.ts` | SPEC-0103 R5 |
| Viewer + samosa URLs | `src/pr/publish.ts` | SPEC-0103 R2/R4 |
| `package.json.repository` assertion | `scripts/preflight-release.mjs` | SPEC-0103 R7 |
| Conduct-report contact | `.github/CODE_OF_CONDUCT.md` | SPEC-0106 R4 |
| npm-publish release process | `docs/internal/releasing.md` | SPEC-0106 R4 |
| CII/best-practices self-assessment | `docs/internal/cii-best-practices.md` | SPEC-0106 R4 |
| Deliberate references naming upstream *as* upstream | `README.md`, `docs/fork.md`, `docs/faq.md`, guides | **keep** |

The last row is the one to watch: some references *should* survive. A fork that never names
its upstream is not cleaner, it is less honest. The goal is zero *couplings*, not zero
*mentions*.

### The doc samples are the interesting deferral

Seven rendered receipt samples across `README.md` and `docs/guide/**` still show
`npx aireceipts-cli` in the centred footer. That is not an oversight: a guard pins every
fenced receipt byte-identical to a committed golden, so the docs cannot show a footer the
tool does not emit. They change in one motion with `INSTALL_FOOTER_TEXT` and the 74 goldens
when SPEC-0103 lands. Editing them earlier would trade a real coupling for a documentation
lie.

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
