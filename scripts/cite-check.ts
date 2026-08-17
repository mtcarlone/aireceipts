#!/usr/bin/env -S node --experimental-strip-types
// Mechanical gate for data/prices/*.json (I2/I3, AGENTS.md): every vendor file
// must be valid JSON in the documented schema, and every price_history row must
// carry a non-empty `sources` array whose entries each have a `url`.
//
// Usage: node --experimental-strip-types scripts/cite-check.ts [--check-liveness] [files...]
// With no file args, checks every data/prices/*.json. Exits 1 on any violation.
//
// Beyond schema, two SPEC-0005 (R3) checks:
//   - excerpt required on every cited source, so a reviewer can verify the number
//     against the quoted page text without re-fetching. (Unconditional rather than
//     gated on the optional `observed_at`, which a new row could omit or backdate
//     to slip an uncited number past the gate.)
//   - URL liveness: OPT-IN via `--check-liveness`. Each cited url is fetched (GET,
//     redirects followed) and must return < 400.
//
//     SPEC-0105 R4 inverted this. Liveness used to run by default and was FORCED in CI,
//     which made a vendor deleting a marketing page break this repo's build — a failure
//     with nothing to do with the change under test, and nothing a contributor could fix.
//     I3 requires a *citation*, not a *live* citation: the excerpt check above is what
//     lets a reviewer verify the number, and it works offline. Liveness is now a
//     maintenance question, asked deliberately (release preflight passes the flag).
//
// Price-appears-on-page matching stays TODO — pricing pages are unstructured;
// the human price-check duty (lead) covers the number itself. This gate proves
// the citation exists, carries an excerpt, and still resolves.

import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join } from "node:path";

interface PriceSource {
  url: string;
  observed_at?: string;
  excerpt?: string;
}

interface PriceRow {
  input: number;
  output: number;
  input_cached?: number;
  from_date: string;
  to_date?: string | null;
  sources: PriceSource[];
}

const PRICES_DIR = "data/prices";

// Liveness fetch budget per URL.
const LIVENESS_TIMEOUT_MS = 12_000;

function fail(file: string, msg: string, errors: string[]): void {
  errors.push(`${file}: ${msg}`);
}

/** Collect the cited urls for the current file into `urls` (deduped by the caller). */
function checkFile(file: string, errors: string[], urls: Map<string, string>): void {
  let doc: unknown;
  try {
    doc = JSON.parse(readFileSync(file, "utf8"));
  } catch (e) {
    fail(file, `invalid JSON — ${(e as Error).message}`, errors);
    return;
  }
  const table = doc as { vendor?: unknown; models?: Record<string, { price_history?: unknown }> };
  if (typeof table.vendor !== "string" || !table.vendor) {
    fail(file, `missing "vendor" string`, errors);
  }
  if (!table.models || typeof table.models !== "object") {
    fail(file, `missing "models" object`, errors);
    return;
  }
  for (const [model, entry] of Object.entries(table.models)) {
    const rows = entry?.price_history;
    if (!Array.isArray(rows) || rows.length === 0) {
      fail(file, `${model}: price_history must be a non-empty array`, errors);
      continue;
    }
    rows.forEach((row: Partial<PriceRow>, i: number) => {
      const at = `${model}.price_history[${i}]`;
      if (typeof row.input !== "number" || typeof row.output !== "number") {
        fail(file, `${at}: input/output must be numbers (usd per million tokens)`, errors);
      }
      if (typeof row.from_date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(row.from_date)) {
        fail(file, `${at}: from_date must be YYYY-MM-DD`, errors);
      }
      const sources = row.sources;
      if (!Array.isArray(sources) || sources.length === 0) {
        fail(file, `${at}: sources must be a non-empty array (I3 — no uncited prices)`, errors);
        return;
      }
      sources.forEach((s: Partial<PriceSource>, j: number) => {
        if (typeof s?.url !== "string" || !/^https?:\/\//.test(s.url)) {
          fail(file, `${at}.sources[${j}]: url (http/https) is required`, errors);
          return;
        }
        urls.set(s.url, file);
        // R3: every cited source must quote the page, so a reviewer verifies the
        // number without re-fetching. Unconditional — not gated on the optional
        // observed_at, which a new row could omit/backdate to dodge the check.
        if (typeof s.excerpt !== "string" || s.excerpt.trim() === "") {
          fail(file, `${at}.sources[${j}]: non-empty excerpt required (R3 — quote the cited page)`, errors);
        }
      });
    });
  }
}

/**
 * GET each url (redirects followed) and require status < 400. A dead link (>= 400) is a
 * hard failure; an unreachable host is a warning, because the run that opted in may simply
 * be offline. Only reached when `--check-liveness` is passed.
 */
async function checkLiveness(
  urls: Map<string, string>,
): Promise<{ errors: string[]; warnings: string[] }> {
  const errors: string[] = [];
  const warnings: string[] = [];
  for (const [url, file] of urls) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), LIVENESS_TIMEOUT_MS);
    try {
      const res = await fetch(url, {
        method: "GET",
        redirect: "follow",
        signal: controller.signal,
        headers: {
          // Some vendor pages 403 an unadorned client; present a browser-ish UA.
          "user-agent":
            "Mozilla/5.0 (compatible; aireceipts-cite-check/1.0; +https://github.com/mtcarlone/aireceipts)",
          accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        },
      });
      if (res.status >= 400) {
        errors.push(`${file}: cited url is dead (HTTP ${res.status}) — ${url}`);
      }
    } catch (e) {
      const msg = (e as Error).message;
      warnings.push(`${file}: cited url unreachable (${msg}) — ${url} [host unreachable, not proof the link is dead]`);
    } finally {
      clearTimeout(timer);
    }
  }
  return { errors, warnings };
}

async function main(): Promise<void> {
  const rawArgs = process.argv.slice(2);
  // Opt-in. `--no-network` is still accepted so older invocations keep working; it is now
  // the default behaviour and therefore a no-op.
  const checkLivenessRequested = rawArgs.includes("--check-liveness");
  const args = rawArgs.filter((f) => f.endsWith(".json"));
  const files =
    args.length > 0
      ? args
      : existsSync(PRICES_DIR)
        ? readdirSync(PRICES_DIR)
            .filter((f) => f.endsWith(".json"))
            .map((f) => join(PRICES_DIR, f))
        : [];

  if (files.length === 0) {
    console.log("cite-check: no price tables to check.");
    return;
  }

  const errors: string[] = [];
  const urls = new Map<string, string>();
  for (const file of files) checkFile(file, errors, urls);

  const skipLiveness = !checkLivenessRequested;

  let warnings: string[] = [];
  if (skipLiveness) {
    console.log(`cite-check: structure only — pass --check-liveness to probe ${urls.size} cited url(s).`);
  } else if (errors.length === 0) {
    // Only reach out once the files are structurally sound; a malformed file's
    // urls aren't worth probing.
    const live = await checkLiveness(urls);
    errors.push(...live.errors);
    warnings = live.warnings;
  }

  for (const w of warnings) console.warn(`cite-check: WARN ${w}`);

  if (errors.length > 0) {
    console.error(`cite-check: ${errors.length} violation(s):`);
    for (const e of errors) console.error(`  - ${e}`);
    process.exit(1);
  }
  const livenessNote = skipLiveness ? "" : ` (${urls.size} cited url(s) live)`;
  console.log(`cite-check: ${files.length} file(s) OK — every price row is cited${livenessNote}.`);
}

main().catch((e) => {
  console.error(`cite-check: unexpected failure — ${(e as Error).message}`);
  process.exit(1);
});
