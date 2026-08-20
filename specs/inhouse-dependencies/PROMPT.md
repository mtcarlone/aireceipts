# Handoff prompt — the aireceipts fork carve-out

**Point an agent at this file.** It is the entry point for continuing this work.

> You are picking up a multi-session effort on a **fork** of `anandgupta42/receipts`. The
> divestment itself is **done and merged** (or in a merged PR — check). What remains is
> follow-on work, listed below in priority order. Read this file, then read
> `specs/inhouse-dependencies/README.md` for the audit and the decision log. Do not
> re-derive the analysis; it is written down.

---

## 1. Orient yourself first (10 minutes, do not skip)

```sh
cat AGENTS.md                                   # the constitution. I4 is the fork's core rule.
cat specs/inhouse-dependencies/README.md        # audit, decision log, final fence state
cat docs/fork.md                                # what differs from upstream and why
git log --oneline -40                           # the carve-out, one commit per concern
```

Then confirm the tree is healthy before you touch anything:

```sh
npx tsc --noEmit;                    echo $?
npx eslint . --max-warnings 0;       echo $?
npx vitest run;                      echo $?
node scripts/verify-goldens.mjs;     echo $?
node scripts/hygiene.mjs;            echo $?
node scripts/spec-lint.mjs;          echo $?
```

**Never pipe those through `tail`/`grep`/`head`.** A pipeline's exit status is the last
command's, which hides a real failure behind a green-looking summary. This is the single most
common way work ships broken here.

## 2. The four rules that govern this fork

Violating any of these silently undoes the work. They are not style preferences.

1. **Zero network in the product path** (I4). The only outbound calls are `pr --post` /
   pushing the receipt ref — both user-invoked — and a manually-dispatched price tripwire.
   `test/no-telemetry.test.ts` enforces it with exactly one allowlisted caller.
2. **Never fabricate a dollar** (I2). A `$` renders only when a dated, cited price row
   matches the session's model and date. Otherwise tokens. No fallback prices, ever.
3. **The receipt is a byte-stable contract** (I5). Goldens gate all rendered output. If a
   golden moves and you did not intend it, your change is wrong — do not regenerate to make
   a test pass.
4. **Nothing installs or executes upstream's package.** `aireceipts-cli` on npm is
   upstream's build. This fork installs from git. `test/fork-supply-chain.test.ts` hard-fails
   on any upstream package or repo reference in an executable surface, and ratchets the
   remaining documentation mentions (currently 6 — the ceiling may only go down).

## 3. Work queue, in priority order

### Task A — Release 0.12.0 *(highest priority, and it is a runbook, not a spec)*

The branch removed six flags and a command while the manifest still says `0.11.0`. Under the
repo's pre-1.0 rule that is a **minor** bump.

- Runbook: `docs/internal/releasing.md` (rewritten for this fork — git tags, no npm).
- Use the `release` skill. It expects a verdict file from `release-manager` first.
- **Fork-specific and easy to get wrong:** `main` *is* the distribution here, because
  consumers install from git. There is no "unreleased main" grace period like upstream had
  with npm. Bump promptly and do not hand out the install command in the gap.
- Removed surfaces to list as breaking: `--artifact`, `--share`, `--samosa`,
  `--telemetry-show`, `--dry-run`, and the `benchmark` command.

### Task B — Refresh the price tables *(the reason this fork exists)*

Last verified against a vendor page: **anthropic / deepseek / google 2026-07-02, openai
2026-07-10.** Stale pricing is the original grievance; everything else was cleanup.

1. Dispatch the **Price scan** workflow (manual only now — SPEC-0105 R5 removed its cron).
   It compares `data/prices/**` against a public dataset and reports drift.
2. For each drift: **read the vendor's own page** and cite *that*, with an `excerpt`. The
   dataset is a signal telling you where to look, never a source to copy from — copying it
   manufactures a citation this repo cannot stand behind (I2/I3). See
   `data/prices/README.md`.
3. Use the `update-prices` skill. A pre-commit hook blocks uncited price edits; do not work
   around it.
4. `node --experimental-strip-types scripts/cite-check.ts` validates structure offline. Add
   `--check-liveness` when you want to know whether cited pages still resolve — it is opt-in
   now, because a vendor deleting a page used to break the build (SPEC-0105 R4).

### Task C — SPEC-0108: legacy hook migration *(user-affecting; a live regression vector)*

Anyone who ran `install-hook` under upstream keeps an orphaned entry in
`~/.claude/settings.json` running `npx aireceipts-cli` on every session end — silently
re-downloading upstream's package forever. `uninstall-hook` will not remove it, because it
matches the command string as an identity key and the strings changed.

**No test in this repo can catch this**: it lives in the user's home directory.
`docs/guide/02-install.md` documents the manual fix; SPEC-0108 makes the tool handle it.
Spec is drafted and detailed. Validate it (`validate-spec`) before building.

### Task D — SPEC-0109: make this build distinguishable

Both builds are `aireceipts-cli@0.11.0` with a binary called `aireceipts`. `--version` and
`npm ls -g` cannot tell them apart; only the receipt footer can. The 0.12.0 bump masks this
until upstream reaches 0.12.0 on its own cadence.

**R2 is an open maintainer decision** with four costed options — do not pick one yourself.
Recommendation is in the spec; get an answer before building.

### Task E — SPEC-0110: upstream merge procedure

Needed before the first real upstream merge, not after. A naive `git merge upstream/main`
reintroduces everything the carve-out removed. The fences make that loud, but a fence says
*what* is wrong, not *what to do*. This spec writes the procedure down and makes the
"deliberately absent" list machine-readable.

### Task F — SPEC-0107: `update-price` command *(deferred by decision)*

Drafted, deliberately on hold. **Do Task B by hand first.** The maintainer's reasoning:
building tooling before doing the task once produces the wrong tooling. Promote only after a
manual refresh has taught you what the command should actually automate.

## 4. Things already decided — do not reopen without new information

| Question | Decision | Where |
|---|---|---|
| PR artifact page / hosted viewer | **Dropped.** The comment carries the whole receipt | SPEC-0103 R2 |
| Per-commit cost tables (SPEC-0031) | **Let them go.** Artifact-only; recover via `git show d7df808^:src/pr/perCommit.ts` | README decision log |
| Telemetry kill-switch env vars | **Removed,** not kept as no-ops | SPEC-0100 R5 |
| Stryker | **Config kept, CI job deleted.** Run `npx stryker run` on demand | SPEC-0105 R3 |
| Price tripwire | **Kept** — the one external dependency, manual dispatch only | SPEC-0105 R5 |
| Azure key in git history | **Disclosed in `SECURITY.md`,** not rewritten | SPEC-0106 R7 |
| `@resvg/resvg-js` | **Kept.** Open source, no infra — a dependency is not infrastructure | SPEC-0105 R7 |
| npm publishing | **No.** `private: true`; `release-publish.yml` deleted | SPEC-0104 R7 |

## 5. Traps this work has actually hit

Each of these cost real time. They are in the specs' build notes too.

- **A comment is not a control.** v0.11.0's telemetry module claimed in prose that no Azure
  resource was wired up, twelve lines above a live connection string. Verify behavior, never
  trust a comment describing it.
- **CI renders PR receipts from the BASE branch**, not your branch — deliberately, so a PR
  cannot edit its own judge. So a PR that changes the renderer shows the *old* receipt while
  your local render shows the new one. Not a bug. See `docs/pr-receipts.md`.
- **Deleting a feature leaves vestigial state.** Removing the telemetry sender left a layer
  of variables computed for no reader. Removing a sender without them leaves code that looks
  like it still reports something.
- **Do not re-type a union you just deleted.** A hand-written `ResultValue` was missing three
  members; `tsc` caught it. Recover the real one from git.
- **Guards should be inverted, not deleted.** When a claim becomes false, make the test
  assert the *new* truth so the old claim cannot creep back.
- **Allowlists rot.** Both fences self-check: an entry whose file no longer offends fails the
  test. That caught six stale rows during the carve-out. Keep that property in anything new.
- **Some upstream references should survive.** The goal is zero *couplings*, not zero
  *mentions*. A fork that never names its upstream is less honest, not cleaner — and
  Apache-2.0 attribution is an obligation. Do not "clean up" `NOTICE`, `docs/fork.md`, or
  the README's provenance line.

## 6. How to work here

- Every non-trivial change starts from a spec in `specs/`. Use `write-spec`, then
  `validate-spec` before building, then `build-spec`.
- **Record where the spec was wrong.** Every shipped spec here carries a "Build notes"
  section listing what the requirements got wrong or undercounted. That is the most useful
  part of the document for whoever comes next — write it.
- Small commits, one concern each, conventional prefixes (`hygiene.mjs` lints PR titles).
- Hooks are law: exit code 2 blocks the action. Do not work around a hook — fix what it is
  rejecting.
- If a decision is genuinely the maintainer's, **ask**. Several requirements in these specs
  are explicitly marked as maintainer calls with costed options. Building past one of those
  wastes the work.
