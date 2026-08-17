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
  // Render into receipt/PR output — changing them moves goldens, and SPEC-0103 R5 is
  // where that regeneration is authorized.
  "src/receipt/branding.ts": "SPEC-0103 R6 — REPOSITORY_URL + INSTALL_FOOTER_TEXT",
  "src/pr/body.ts": "SPEC-0103 R5 — the details hint in the PR comment",
  "src/pr/publish.ts": "SPEC-0103 R2 — VIEWER_URL/SAMOSA_URL die with the artifact flow",
  // Owned by other specs in this milestone.
  // scripts/build-docs-site.mjs was here until SPEC-0102 deleted it with the site.
  // scripts/cite-check.ts was here until SPEC-0105 R4 fixed its user-agent.
  // .github/workflows/scorecard.yml was here until SPEC-0105 R1 deleted it.
  // .github/FUNDING.yml was here until SPEC-0103 R4 stripped funding outright.
  "scripts/preflight-release.mjs": "SPEC-0103 R7 — asserts package.json.repository",
  // Still names the upstream maintainer as the contact for conduct reports.
  ".github/CODE_OF_CONDUCT.md": "SPEC-0106 R4 — doc truth-up",
  // .github/SUPPORT.md and .github/ISSUE_TEMPLATE/config.yml were here until SPEC-0106 R12
  // retargeted them; this test is what caught that they had gone stale.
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
 * 24 when SPEC-0104 landed; 14 after the SPEC-0106 R11 sweep; 13 once SPEC-0105 deleted
 * the scorecard workflow. What remains is rendered
 * receipt samples pinned byte-identical to goldens (they change in SPEC-0103), references
 * that name upstream *as* upstream and should survive, and files other specs delete whole.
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
const MAX_INSTRUCTION_FILES = 13;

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
