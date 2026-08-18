import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, join } from "node:path";

/**
 * Local-only counters at `~/.aireceipts/state.json`, backing `aireceipts stats`.
 *
 * SPEC-0100 — relocated from `src/telemetry/state.ts`, minus everything that existed to
 * correlate remote events. Gone: `installId` (an identifier has no purpose without a
 * recipient), `installHashOf` (its salted hash), `ensureInstallId`, and `milestones`
 * (activation events fired once and shipped out). What remains never leaves the machine.
 *
 * A file written by v0.11.0 or earlier still parses: the dropped fields are ignored on read
 * and simply not re-written, so the counters survive the upgrade rather than resetting.
 */
export interface StatsState {
  schemaVersion: 1;
  firstRunAt?: string;
  runCount: number;
  receiptCount: number;
}

export interface StateUpdateResult {
  state: StatsState;
  recovered: boolean;
}

function freshState(): StatsState {
  return { schemaVersion: 1, runCount: 0, receiptCount: 0 };
}

function statePath(homeOverride?: string): string {
  return join(homeOverride ?? process.env.AIRECEIPTS_HOME ?? homedir(), ".aireceipts", "state.json");
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseState(raw: string): StatsState | undefined {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return undefined;
  }
  if (!isRecord(parsed) || parsed.schemaVersion !== 1) {
    return undefined;
  }
  const runCount = parsed.runCount;
  const receiptCount = parsed.receiptCount;
  if (
    typeof runCount !== "number" ||
    !Number.isInteger(runCount) ||
    runCount < 0 ||
    typeof receiptCount !== "number" ||
    !Number.isInteger(receiptCount) ||
    receiptCount < 0
  ) {
    return undefined;
  }
  const state: StatsState = { schemaVersion: 1, runCount, receiptCount };
  if (typeof parsed.firstRunAt === "string") {
    state.firstRunAt = parsed.firstRunAt;
  }
  return state;
}

async function readStateWithMeta(homeOverride?: string): Promise<{ state: StatsState; recovered: boolean }> {
  try {
    const raw = await readFile(statePath(homeOverride), "utf8");
    const parsed = parseState(raw);
    return parsed ? { state: parsed, recovered: false } : { state: freshState(), recovered: true };
  } catch {
    return { state: freshState(), recovered: false };
  }
}

export async function readState(homeOverride?: string): Promise<StatsState> {
  return (await readStateWithMeta(homeOverride)).state;
}

async function writeState(path: string, state: StatsState): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  const serialized = `${JSON.stringify(state, null, 2)}\n`;
  const tmp = `${path}.${process.pid}.${Date.now()}.${Math.random().toString(16).slice(2)}.tmp`;
  await writeFile(tmp, serialized, "utf8");
  await rename(tmp, path);
}

/**
 * Lock-free read-mutate-write: concurrent CLI runs are last-write-wins (a lost increment on
 * a local counter is acceptable; corruption is not, which the atomic tmp+rename guarantees).
 */
export async function updateStateWithMeta(
  mutate: (state: StatsState) => void,
  homeOverride?: string,
): Promise<StateUpdateResult | undefined> {
  try {
    const read = await readStateWithMeta(homeOverride);
    const state = read.state;
    mutate(state);
    await writeState(statePath(homeOverride), state);
    return { state, recovered: read.recovered };
  } catch {
    return undefined;
  }
}

export async function updateState(mutate: (state: StatsState) => void, homeOverride?: string): Promise<StatsState | undefined> {
  return (await updateStateWithMeta(mutate, homeOverride))?.state;
}
