---
id: SPEC-0109
title: Make this fork's build distinguishable from upstream's
status: draft
milestone: M-inhouse-later
depends: [SPEC-0104]
---

# SPEC-0109: Make this fork's build distinguishable from upstream's

## Purpose

Both builds are `name: aireceipts-cli`, `bin: aireceipts`, and — as of today — `version:
0.11.0`. The identity is *identical*:

```
$ npm ls -g --depth 0 | grep aireceipts
└── aireceipts-cli@0.11.0        # which one is this? unanswerable
$ aireceipts --version
0.11.0                            # same
```

Keeping the name was the right call for SPEC-0104 (it makes a git install replace an npm
install cleanly, with no uninstall step), and `private: true` stops an accidental publish.
But it leaves a real diagnostic hole: **nothing in the version or package metadata tells you
which build you are running.** Today the only reliable discriminator is the receipt footer,
which requires rendering a receipt to find out.

The 0.12.0 bump papers over it briefly, then stops working the moment upstream reaches
0.12.0 on its own cadence — and upstream's versions are not this fork's to reserve.

This spec picks a permanent discriminator. It is deliberately *not* a foregone conclusion:
the options trade real things against each other, and the maintainer chooses.

## Requirements

- **R1** — `aireceipts --version` output makes the build unambiguous without rendering a
  receipt, without network access, and without inspecting `npm ls`. A human reading one line
  of terminal output can tell.
- **R2** — **The mechanism is a maintainer decision.** Draft with the options costed, do not
  pick one in the build:
  - **(a) Version suffix.** `0.12.0+fork.1` or `0.12.0-mtcarlone.1`. Cheap, semver-legal,
    survives upstream reaching the same base version. Cost: `preflight-release.mjs`'s
    lockfile-version equality check and any test asserting a bare `X.Y.Z` shape need
    updating; a build-metadata suffix (`+`) is ignored by semver comparison, a prerelease
    suffix (`-`) sorts *below* the release, which is probably wrong for a fork.
  - **(b) Rename the package.** `@mtcarlone/aireceipts` or `aireceipts-fork`. Unambiguous
    forever, and `npm ls -g` answers the question. Cost: a git install no longer replaces
    upstream's global install — both can be present, both providing a binary called
    `aireceipts`, and whichever `PATH` resolves first wins. That is a *worse* failure than
    the one being fixed unless `bin` is renamed too, which breaks every doc, hook string,
    and muscle memory.
  - **(c) A provenance line in `--version`.** Keep the version bare; print a second line
    naming the repo and commit, e.g. `0.12.0 (mtcarlone/aireceipts @ 9be13ac)`. Cheapest,
    most informative, and `REPOSITORY_DISPLAY` already exists. Cost: `--version` output is
    currently a single bare version string that scripts may parse — changing it is a
    contract change, so keep the first line exactly as-is and add the second.
  - **(d) Do nothing; rely on the footer.** Documented in `docs/guide/02-install.md`
    already. Cost: requires rendering a receipt to answer a question that should be one
    flag away, and the docs carry the burden permanently.
  **Recommended: (c), with the version line unchanged and provenance on a second line.**
- **R3** — Whatever is chosen, `aireceipts --version`'s **first line stays a bare parseable
  version**. Anything reading `aireceipts --version | head -1` today keeps working. If (a)
  is chosen, state explicitly whether the suffix appears on that line and what parses it.
- **R4** — The commit sha, if used, is resolved at **build** time and embedded, not read
  from `.git` at runtime: a global install has no `.git`, and a runtime `git` call would be
  a subprocess on a hot path. `tsup` can inject it via `define`.
- **R5** — The discriminator degrades honestly. If the sha is unavailable (a tarball built
  outside git), print the version without it rather than a fabricated or empty value —
  same rule as `getCliVersion`'s `"0.0.0"` fallback (`src/stats/version.ts`).
- **R6** — `scripts/preflight-release.mjs` is updated in the same change. It asserts
  `lock.version === pkg.version` and a digit-bearing `engines.node`; a version-shape change
  must not slip past it or silently disable it.
- **R7** — `docs/guide/02-install.md`'s "Check which build you actually have" section is
  rewritten to lead with the new one-command answer, keeping the footer method as the
  fallback for a build too old to have it.
- **R8** — Receipt goldens must not move. The receipt footer already names the repo; this
  spec changes `--version`, not rendered receipts. If a golden moves, the change leaked.

## Scenarios

- **Given** this fork installed globally, **When** the user runs `aireceipts --version`,
  **Then** one line of output identifies the build as this fork's, unambiguously.
- **Given** a script running `aireceipts --version | head -1`, **When** it parses the
  output, **Then** it still reads a bare semver string.
- **Given** upstream reaching the same base version, **When** both are compared, **Then**
  the discriminator still distinguishes them.
- **Given** a build produced outside a git checkout, **When** `--version` runs, **Then**
  it prints what it knows and omits what it does not, never a placeholder sha.
- **Given** the golden corpus, **When** `verify-goldens` runs, **Then** nothing moved.

## Non-goals

- **Publishing under any name.** Out of scope; `private: true` stands. Option (b) is about
  the *identity in the manifest*, not a decision to publish.
- **Renaming the `aireceipts` binary.** Explicitly rejected: it is in every doc, every hook
  string written into user settings, and every adopter workflow. The churn dwarfs the
  benefit, and SPEC-0108 shows what changing a written-into-config string costs.
- **Detecting upstream's build at runtime.** This fork identifies *itself*. Sniffing for a
  competitor's install is out of scope and fragile.

## Test matrix

| Case | Input | Expected | Req |
|---|---|---|---|
| Unambiguous identity | `aireceipts --version` | output names this fork | R1 |
| Mechanism recorded | this spec | one option chosen, others rejected with reasons | R2 |
| Parseable first line | `aireceipts --version \| head -1` | bare semver | R3 |
| Sha embedded at build | inspect built `dist/cli.js` | sha present, no runtime `git` call | R4 |
| Honest degradation | build with no git context | version without sha, no placeholder | R5 |
| Preflight updated | `node scripts/preflight-release.mjs` | passes, still asserts lock/version parity | R6 |
| Docs lead with it | `docs/guide/02-install.md` | new method first, footer as fallback | R7 |
| Goldens unmoved | `node scripts/verify-goldens.mjs` | exit 0, zero regenerated | R8 |

## Success criteria

- [ ] "Which build am I running?" is answerable in one command, offline, without rendering
      a receipt.
- [ ] The answer stays correct after upstream ships the same base version.
- [ ] `--version`'s existing single-line contract is preserved for anything parsing it.
- [ ] The R2 decision is recorded in this file with the rejected options and their costs.
- [ ] `npx tsc --noEmit`, `npx eslint . --max-warnings 0`, `npx vitest run`,
      `node scripts/verify-goldens.mjs` all pass unmasked (`echo $?`).
