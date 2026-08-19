// SPEC-0104 R8 — the regression fence for the fork's supply chain.
//
// This fork is not published to npm and does not execute upstream's code. Two things keep
// drifting back in, both silently: an `npx aireceipts-cli@latest` invocation (which installs
// UPSTREAM's package on a user's or a runner's machine) and a reference to
// `anandgupta42/receipts` (which points CI, recipes, or tooling at a repo this fork does not
// control). An upstream merge reintroduces either without any visible signal.
//
// Tier 1 is a hard fence over everything executable. Tier 2 is a shrinking allowlist of
// documentation links that still name upstream; each entry is tagged with the spec that
// removes it, and the list may only get shorter.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

/** Executable surfaces: workflows, hooks, adopter kit, and all shipped source. */
const GUARDED_DIRS = [".github/workflows", ".githooks", ".claude/hooks", "docs/adopt", "src", "scripts"];

const UPSTREAM_PACKAGE = /\bnpx\b[^\n]*\baireceipts-cli\b|aireceipts-cli@/;
const UPSTREAM_REPO = /anandgupta42/;

/**
 * Tier 2 — upstream references that still exist, each owned by a later spec. Adding a path
 * here is a deliberate act: it must name the spec that deletes it. Removing the last entry
 * for a spec is how that spec proves it landed.
 */
const DEFERRED: Record<string, string> = {
  // Every code entry has now been cleared. The list is kept, empty, because the
  // honesty test below is what proved each one gone — and the next deferral gets a row
  // here rather than a quiet exemption.
  //
  // Cleared: src/receipt/branding.ts, src/pr/body.ts, src/pr/publish.ts (SPEC-0103);
  // scripts/build-docs-site.mjs (SPEC-0102); scripts/cite-check.ts,
  // .github/workflows/scorecard.yml (SPEC-0105); .github/FUNDING.yml (SPEC-0103 R4);
  // scripts/preflight-release.mjs (SPEC-0103 R7); .github/SUPPORT.md,
  // .github/ISSUE_TEMPLATE/config.yml (SPEC-0106 R12).
  // ".github/CODE_OF_CONDUCT.md" was the last entry, cleared by SPEC-0106 R4.
};

function walk(dir: string): string[] {
  const abs = path.join(ROOT, dir);
  let entries: string[];
  try {
    entries = readdirSync(abs);
  } catch {
    return []; // a guarded dir removed by a later spec is not a failure
  }
  return entries.flatMap((entry) => {
    const rel = path.join(dir, entry);
    return statSync(path.join(ROOT, rel)).isDirectory() ? walk(rel) : [rel];
  });
}

function offenders(files: string[], pattern: RegExp): string[] {
  return files.filter((rel) => {
    if (rel in DEFERRED) return false;
    // This file names both patterns on purpose.
    if (rel === "test/fork-supply-chain.test.ts") return false;
    return pattern.test(readFileSync(path.join(ROOT, rel), "utf8"));
  });
}

/**
 * SPEC-0106 R11/R12 — the INSTRUCTION surfaces, ratcheted rather than allowlisted.
 *
 * Tier 1 covers code. These are files that tell a human or an agent to run
 * `npx aireceipts-cli`, or that link a reader at upstream — no less effective at pulling
 * upstream's package, just slower, because a person has to read the line first.
 *
 * 24 when SPEC-0104 landed → 14 → 13 → 7 as each spec cleaned its batch.
 *
 * The 7 that remain are, as far as this fence can tell, all deliberate: README, faq.md,
 * fork.md, and 02-install.md name upstream *as* upstream (a fork that never names its
 * upstream is less honest, not cleaner, and Apache-2.0 attribution is an obligation
 * besides); pr-receipts.md and cii-best-practices.md carry one historical note each.
 * The target is zero COUPLINGS, not zero MENTIONS — which is why tier 1 is a hard fence
 * over code and this tier is only a ceiling.
 *
 * A per-file allowlist would rot. A ceiling cannot: it fails when the number grows, and
 * every spec that cleans a batch lowers it. When it reaches 0, delete this block and fold
 * the directories into GUARDED_DIRS.
 */
const INSTRUCTION_SCOPE_DIRS = ["docs", ".github", ".claude/skills"];
const INSTRUCTION_SCOPE_FILES = ["README.md", "CONTRIBUTING.md"];

/** Dated records, exempt per SPEC-0106 R4: they describe what was true when written. */
const HISTORICAL = [/^docs\/releases\//, /^docs\/spikes\//, /^docs\/internal\/research\//, /^docs\/CHANGELOG\.md$/];

/** Ceiling, not a target. Lower it when a spec cleans a batch; never raise it. */
const MAX_INSTRUCTION_FILES = 7;

describe("SPEC-0104 R8 — fork supply-chain fence", () => {
  const executable = GUARDED_DIRS.flatMap(walk);

  it("guards a non-empty set of files", () => {
    // A broken walk() would make every assertion below vacuously pass.
    expect(executable.length).toBeGreaterThan(50);
  });

  it("never invokes upstream's npm package", () => {
    expect(offenders(executable, UPSTREAM_PACKAGE)).toEqual([]);
  });

  it("never references upstream's repository from an executable surface", () => {
    expect(offenders(executable, UPSTREAM_REPO)).toEqual([]);
  });

  it("ratchets down the instruction surfaces that still name upstream", () => {
    const scope = [...INSTRUCTION_SCOPE_FILES, ...INSTRUCTION_SCOPE_DIRS.flatMap(walk)].filter(
      (rel) => !HISTORICAL.some((re) => re.test(rel)),
    );
    expect(scope.length).toBeGreaterThan(50);

    const dirty = scope.filter((rel) => {
      const content = readFileSync(path.join(ROOT, rel), "utf8");
      return UPSTREAM_PACKAGE.test(content) || UPSTREAM_REPO.test(content);
    });

    expect(
      dirty.length,
      `Instruction surfaces naming upstream: ${dirty.length} (ceiling ${MAX_INSTRUCTION_FILES}).\n` +
        `If this grew, a doc reintroduced an \`npx aireceipts-cli\` or an upstream link:\n  ${dirty.join("\n  ")}\n` +
        `If it shrank, lower MAX_INSTRUCTION_FILES to ${dirty.length} — that is the point of the ratchet.`,
    ).toBeLessThanOrEqual(MAX_INSTRUCTION_FILES);
  });

  it("keeps the deferred allowlist honest — every entry still names upstream", () => {
    // A stale allowlist entry is how a fence rots: it reads as "still dirty" long after
    // the file was cleaned, so nobody notices when the list stops shrinking.
    for (const [rel, owner] of Object.entries(DEFERRED)) {
      let content: string;
      try {
        content = readFileSync(path.join(ROOT, rel), "utf8");
      } catch {
        throw new Error(`DEFERRED lists ${rel} (${owner}) but the file is gone — drop the entry.`);
      }
      expect(
        UPSTREAM_PACKAGE.test(content) || UPSTREAM_REPO.test(content),
        `DEFERRED lists ${rel} (${owner}) but it no longer names upstream — drop the entry.`,
      ).toBe(true);
    }
  });
});
