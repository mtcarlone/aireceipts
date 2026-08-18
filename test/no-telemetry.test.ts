// SPEC-0100 R9 — the regression fence that keeps the telemetry pipe from coming back.
//
// v0.11.0 shipped a live Azure Application Insights connection string in
// src/telemetry/config.ts and POSTed a batch to `<endpoint>/v2/track` at the end of nearly
// every run. That module's own header comment claimed no resource was wired up, twelve lines
// above the key — which is precisely why a comment is not a control and this test exists.
//
// An upstream merge is the realistic way it returns, and it would return silently.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

/**
 * The ONE permitted outbound call in the whole product: the GitHub REST upsert behind
 * `aireceipts pr --post` / `pr-check`. It is user-invoked, documented, and posts a receipt
 * the user asked to publish — the opposite of telemetry, which nobody asks for.
 *
 * Adding an entry here is a deliberate act. If you are adding one, say who invoked it.
 */
const ALLOWED_NETWORK_CALLERS = ["src/pr/commentApi.ts"];

/** Anything that would put a request on the wire, or name the vendor that used to receive one. */
const NETWORK_PATTERNS: Array<{ name: string; re: RegExp }> = [
  { name: "fetch(", re: /\bfetch\s*\(/ },
  { name: "node:http", re: /["']node:https?["']/ },
  { name: "XMLHttpRequest", re: /\bXMLHttpRequest\b/ },
  { name: "applicationinsights", re: /applicationinsights/i },
  { name: "/v2/track", re: /\/v2\/track/ },
  { name: "InstrumentationKey", re: /InstrumentationKey/i },
];

function sourceFiles(dir: string): string[] {
  const abs = path.join(ROOT, dir);
  let entries: string[];
  try {
    entries = readdirSync(abs);
  } catch {
    return [];
  }
  return entries.flatMap((entry) => {
    const rel = path.join(dir, entry);
    if (statSync(path.join(ROOT, rel)).isDirectory()) return sourceFiles(rel);
    return rel.endsWith(".ts") ? [rel] : [];
  });
}

describe("SPEC-0100 R9 — no telemetry, and no way back", () => {
  const files = sourceFiles("src");

  it("scans a non-empty source tree", () => {
    // Guards against a broken walk making every assertion below vacuously pass.
    expect(files.length).toBeGreaterThan(100);
  });

  it.each(NETWORK_PATTERNS)("no unallowed `$name` anywhere under src/", ({ re }) => {
    const offenders = files.filter((rel) => !ALLOWED_NETWORK_CALLERS.includes(rel) && re.test(readFileSync(path.join(ROOT, rel), "utf8")));
    expect(offenders).toEqual([]);
  });

  it("the telemetry module is gone and has not been recreated", () => {
    expect(files.filter((rel) => rel.startsWith(path.join("src", "telemetry")))).toEqual([]);
  });

  it("no telemetry entry points survive under any name", () => {
    const banned = ["recordCliRun", "flushTelemetry", "recordEvent", "noteMilestone", "showTelemetryPayload", "ensureFirstRunNotice"];
    const hits = files.flatMap((rel) => {
      const src = readFileSync(path.join(ROOT, rel), "utf8");
      return banned.filter((name) => src.includes(name)).map((name) => `${rel}: ${name}`);
    });
    expect(hits).toEqual([]);
  });

  it("the kill-switch env vars are gone — an env var that controls nothing is a false promise", () => {
    const hits = files.filter((rel) => /AIRECEIPTS_TELEMETRY|DO_NOT_TRACK/.test(readFileSync(path.join(ROOT, rel), "utf8")));
    expect(hits).toEqual([]);
  });

  it("the allowlist stays honest — every entry still makes the call it is excused for", () => {
    for (const rel of ALLOWED_NETWORK_CALLERS) {
      const src = readFileSync(path.join(ROOT, rel), "utf8");
      expect(/\bfetch\s*\(/.test(src), `${rel} is allowlisted but no longer calls fetch — drop the entry`).toBe(true);
    }
  });
});
