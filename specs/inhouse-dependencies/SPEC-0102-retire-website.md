---
id: SPEC-0102
title: Retire the website, its generator, and its CI gates
status: shipped
milestone: M-inhouse
depends: [SPEC-0103]
---

# SPEC-0102: Retire the website, its generator, and its CI gates

## Purpose

The repo carries a full marketing + documentation website: 52 files, 1.8 MB, ~13k lines
under `site/` (landing page, 23 generated docs pages, a tip page, an artifact viewer, OG
card, sitemap, `llms.txt`, demo GIFs), a 949-line static-site generator
(`scripts/build-docs-site.mjs`), a GitHub Pages deploy workflow, a landing-CSS guard, an
asset-regeneration script, and three test files. This fork does not host the site. The
carrying cost is not the disk — it is `scripts/hygiene.mjs:267-286`, a CI gate that fails
whenever committed `site/docs` is not byte-identical to a fresh render of `docs/`. That
turns a one-word docs edit into a 52-file regenerated diff.

Markdown under `docs/` is the documentation. It renders on GitHub, it is greppable, and it
needs no build step. This spec deletes the HTML mirror and everything that maintains it.

## Requirements

- **R1** — `site/` is deleted in full, including `site/index.html`, `site/docs/**` (23
  pages), `site/samosa.html`, `site/view.html`, `site/brand/**`, `site/assets/**`,
  `site/og-card.png`, `site/sitemap.xml`, and `site/llms.txt`.
- **R2** — **Discharged (maintainer decision, 2026-08-17).** SPEC-0103 R2 chose option *(a)*
  — the `--artifact` flow and its hosted viewer are dropped — so `site/view.html` is deleted
  unconditionally under R1 with no retained deploy path. The ordering dependency on
  SPEC-0103 is now advisory only: this spec may land in either order, provided
  `grep -rn "view.html" src/` is empty when both have landed.
- **R3** — The generator and its helpers are deleted: `scripts/build-docs-site.mjs` (949
  lines), `scripts/check-landing-css.mjs`, `scripts/site-assets.mts`. The `docs:site` npm
  script is removed from `package.json`.
- **R4** — The docs-site freshness gate is removed from `scripts/hygiene.mjs` (the check at
  :267-286 and its entry in the printed gate list at :403). Removing the gate must not
  weaken any *other* hygiene check — the remaining checks run and fail as before.
- **R5** — `.github/workflows/pages.yml` is deleted, along with the repo's Pages
  environment reference. No workflow retains `pages: write` or `id-token: write`
  permissions granted for deployment.
- **R6** — Site-coupled tests are deleted: `test/site-seo.test.ts`, `test/site-share.test.ts`,
  and `test/samosa-page.test.ts`. `test/receipt/svg.test.ts` and `test/pr/run.test.ts`
  reference `site/` incidentally — those references are removed, the tests themselves stay
  and keep every non-site assertion.
- **R7** — Documentation cross-links are repaired, not left dangling. `docs/guide/*.md`
  reference GIFs at `../../site/assets/<file>` (`01-getting-started.md`,
  `07-statusline.md`, `09-handoff.md`). Either move the three referenced assets to
  `docs/assets/` and rewrite the links, or delete the embeds. **Recommended:** keep the
  assets (they are the fastest way to understand the tool), move them under `docs/assets/`,
  drop everything else in `site/assets/` including `record.sh` and the `.tape` files.
- **R8** — `package.json`'s `homepage` field no longer points at a site this fork does not
  publish. Set it to the fork's repository URL or remove the field.
- **R9** — No CLI output, receipt, or PR comment links to a `github.io` page after this
  spec. That is SPEC-0103's requirement; this spec's obligation is to not leave a link
  pointing into a directory it just deleted. A cross-check test asserts zero
  `github.io` strings under `src/**`.

## Scenarios

- **Given** a one-word edit to `docs/faq.md`, **When** `node scripts/hygiene.mjs` runs,
  **Then** it passes with no site regeneration and the diff is one file.
- **Given** the repo after this spec, **When** `npm run docs:site` is attempted, **Then**
  npm reports an unknown script — the build path is gone, not merely unused.
- **Given** a push to `main`, **When** Actions runs, **Then** no Pages deployment is
  attempted and no workflow requests `pages: write`.
- **Given** `docs/guide/01-getting-started.md`, **When** rendered on GitHub, **Then** every
  image and relative link resolves (no `../../site/` paths remain).
- **Given** the test suite, **When** it runs, **Then** no test reads a path under `site/`.
- **Given** SPEC-0103 chose option *(a)* or *(b)*, **When** this spec lands, **Then**
  `site/view.html` is deleted and no code references it.

## Non-goals

- **Deleting `docs/**` markdown.** The docs are the deliverable; only the generated HTML
  mirror goes. `docs/` is reviewed for accuracy separately in SPEC-0106.
- **Standing up a replacement site anywhere.** No Netlify, no Vercel, no wiki. Deferred
  indefinitely; the README plus `docs/` is the documentation surface.
- **Rewriting git history to purge the 1.8 MB of assets.** History rewrite on a fork with
  an upstream remote is a large, separate, risky operation. The bytes stay in history; the
  working tree gets clean. Revisit only if clone size becomes a real complaint.
- **Removing the samosa tip *flag*** (`--samosa`). SPEC-0103 owns that call; this spec only
  deletes the page it links to.

## Build notes (landed 2026-08-17)

- **Landed ahead of its wave, for cause.** The generator refuses to run when a publishable
  doc is missing from its `NAV_SECTIONS` manifest, so adding `docs/fork.md` failed the
  hygiene gate outright — the site was no longer just taxing docs work, it was blocking it.
  The R2 dependency on SPEC-0103 was already discharged, so this moved up.
- **R6 was under-scoped.** Three more site-coupled assertions had to be retired, each with a
  note recording why: `test/faq-doc.test.ts`'s nav-manifest check (the manifest is gone), and
  `test/receipt/svg.test.ts`'s samosa-glyph drift pins — all three pinned copies were site
  files, leaving `src/receipt/samosa-glyph.ts` as the only copy, so there is nothing left to
  drift against.
- **R7 covered more than the three GIFs.** `README.md` also referenced `site/brand/*.svg`
  (the wordmark) and `site/assets/statusline.gif`. Assets in use moved to `docs/assets/` and
  `docs/brand/`; the rest went with the site.
- **R4 left orphans.** Removing the freshness gate orphaned `diffDirectories`,
  `listFilesRecursive`, and three `node:fs`/`node:os` imports. All removed —
  except `readdirSync`, which `checkWorkflowPins` still uses.
- **R9 is not satisfiable yet, by design.** `src/pr/publish.ts` still holds two `github.io`
  URLs (`VIEWER_URL`, `SAMOSA_URL`); they die with the artifact flow in SPEC-0103 R2. The
  requirement's real obligation — leave no link pointing *into the deleted directory* — is
  met. The assertion is carried by `test/fork-supply-chain.test.ts`'s DEFERRED entry until
  then.

Verification at landing: `tsc`, `eslint`, `vitest` (144 files / 2,174 tests),
`verify-goldens`, `hygiene`, `spec-lint` — all exit 0. Goldens unchanged.
15,291 lines deleted.

## Test matrix

| Case | Input | Expected | Req |
|---|---|---|---|
| Site deleted | `ls site` | ENOENT (or only `view.html` under R2 option *c*) | R1, R2 |
| Generator gone | `npm run docs:site` | unknown script | R3 |
| Freshness gate gone | edit `docs/faq.md`, run `hygiene.mjs` | exit 0, no site diff demanded | R4 |
| Other gates intact | break a non-site hygiene rule | `hygiene.mjs` still fails on it | R4 |
| Pages workflow gone | `ls .github/workflows/pages.yml` | ENOENT | R5 |
| No deploy permissions | grep workflows for `pages: write` | zero matches | R5 |
| Site tests removed | `npx vitest run` | green; no site-* specs collected | R6 |
| Guide links resolve | link-check `docs/guide/*.md` | no `../../site/` paths, no 404 relatives | R7 |
| Package metadata | `package.json.homepage` | fork repo URL or absent | R8 |
| No hosted links in code | `grep -rn "github.io" src/` | zero matches | R9 |

## Success criteria

- [ ] A docs-only PR touches only the markdown file it edits.
- [ ] Repo working tree shrinks by ≥ 1.7 MB and ~13k lines.
- [ ] `scripts/hygiene.mjs` runs clean and still enforces every non-site gate.
- [ ] No GitHub Actions workflow can deploy anything.
- [ ] Every relative link and image in `docs/**` resolves on GitHub.
- [ ] `npx tsc --noEmit`, `npx eslint . --max-warnings 0`, `npx vitest run`,
      `node scripts/verify-goldens.mjs`, `node scripts/hygiene.mjs` all pass unmasked
      (`echo $?`).
