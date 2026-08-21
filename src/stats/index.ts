import { updateStateWithMeta } from "./state.js";

/**
 * Public surface for the local counters (SPEC-0100). `src/cli/**` imports only from here.
 *
 * These two functions are what survives of the deleted telemetry lifecycle. Upstream's
 * `noteRunStart`/`noteReceiptGenerated` also minted an install id, computed bucketed
 * fields, and fired activation milestones for the wire; all that is gone. What is left is
 * two counters and a first-run date, on disk, read back by `aireceipts stats`.
 */
export { readState, updateState, updateStateWithMeta } from "./state.js";
export type { StatsState } from "./state.js";
export { getCliVersion } from "./version.js";

function isoDate(now: number = Date.now()): string {
  return new Date(now).toISOString().slice(0, 10);
}

/** Stamp the first-run date and increment the lifetime run counter. Never throws. */
export async function noteRunStart(now: number = Date.now()): Promise<void> {
  await updateStateWithMeta((state) => {
    state.firstRunAt ??= isoDate(now);
    state.runCount += 1;
  });
}

/** Increment the lifetime receipt counter. Never throws. */
export async function noteReceiptGenerated(): Promise<void> {
  await updateStateWithMeta((state) => {
    state.receiptCount += 1;
  });
}
