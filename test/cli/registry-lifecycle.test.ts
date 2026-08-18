// SPEC-0018 R6, as amended by SPEC-0100: main() owns the CLI lifecycle —
// parse → select → run. It used to own a telemetry lifecycle too (first-run notice →
// record → bounded flush → POST to Azure); that is gone, and these tests assert what
// replaced it: a local run counter on disk, and nothing on the wire.
//
// The old version of this file spied the telemetry seam ("exactly one run event, flush
// awaited"). Kept as a lifecycle test rather than deleted, because the counter is still a
// real observable side effect of every run and `aireceipts stats` reads it back.
import { mkdtempSync, mkdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { readState } from "../../src/stats/state.js";
import { main } from "../../src/cli/index.js";

describe("SPEC-0018 R6 · main() lifecycle (SPEC-0100: no telemetry)", () => {
  let home: string;
  let savedHome: string | undefined;
  let savedProfile: string | undefined;
  let origErr: typeof process.stderr.write;

  beforeEach(() => {
    home = mkdtempSync(join(tmpdir(), "aireceipts-lifecycle-"));
    mkdirSync(join(home, ".aireceipts"), { recursive: true });
    savedHome = process.env.AIRECEIPTS_HOME;
    savedProfile = process.env.HOME;
    process.env.AIRECEIPTS_HOME = home;
    process.env.HOME = home;
    origErr = process.stderr.write.bind(process.stderr);
    process.stderr.write = (() => true) as typeof process.stderr.write;
  });

  afterEach(() => {
    process.stderr.write = origErr;
    if (savedHome === undefined) delete process.env.AIRECEIPTS_HOME;
    else process.env.AIRECEIPTS_HOME = savedHome;
    if (savedProfile === undefined) delete process.env.HOME;
    else process.env.HOME = savedProfile;
    rmSync(home, { recursive: true, force: true });
  });

  it("a normal run increments the local run counter and stamps the first-run date", async () => {
    expect((await readState(home)).runCount).toBe(0);

    expect(await main(["--version"])).toBe(0);

    const after = await readState(home);
    expect(after.runCount).toBe(1);
    expect(after.firstRunAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("the counter accumulates across runs and the first-run date is stamped once", async () => {
    await main(["--version"]);
    const first = await readState(home);
    await main(["--version"]);
    await main(["--version"]);

    const after = await readState(home);
    expect(after.runCount).toBe(3);
    expect(after.firstRunAt).toBe(first.firstRunAt);
  });

  it("nothing but the counter is persisted — no install id, no milestones", async () => {
    await main(["--version"]);
    // An identifier exists to correlate events with a recipient. There is no recipient.
    expect(Object.keys(await readState(home)).sort()).toEqual(["firstRunAt", "receiptCount", "runCount", "schemaVersion"]);
  });

  it("a v0.11.0 state file still reads: dropped fields are ignored, counters survive", async () => {
    const { writeFile } = await import("node:fs/promises");
    await writeFile(
      join(home, ".aireceipts", "state.json"),
      JSON.stringify({
        schemaVersion: 1,
        installId: "3f2504e0-4f89-11d3-9a0c-0305e82c3301",
        firstRunAt: "2026-01-01",
        runCount: 41,
        receiptCount: 7,
        milestones: { first_run: true, first_receipt: true },
      }),
      "utf8",
    );

    expect(await main(["--version"])).toBe(0);

    const after = await readState(home);
    expect(after.runCount).toBe(42);
    expect(after.receiptCount).toBe(7);
    expect(after.firstRunAt).toBe("2026-01-01");
    expect("installId" in after).toBe(false);
    expect("milestones" in after).toBe(false);
  });
});
