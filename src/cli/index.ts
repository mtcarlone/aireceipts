// SPEC-0018: the CLI lifecycle only. Flag parsing (options.ts), deterministic
// command discovery + selection (registry.ts), the per-invocation context
// (context.ts), and every command's behavior (commands/*.ts) live in their own
// modules — adding a command edits its own file, never this one.
//
// SPEC-0100 amended this: main() used to own a telemetry lifecycle (parse → select →
// first-run notice → run → record → bounded flush) whose last step POSTed to Azure. There is
// no telemetry now, so the lifecycle is parse → select → run. The only bookkeeping left is a
// local run counter for `aireceipts stats`, which writes to ~/.aireceipts/state.json and
// nowhere else.
//
// The re-exports keep the statusline and handoff test entry points importable from
// `src/cli/index.js`.
import { noteRunStart } from "../stats/index.js";
import { parseOptions } from "./options.js";
import { loadCommands, selectCommand } from "./registry.js";
import { createContext } from "./context.js";

export { readStdin, loadFromStdinPayload, loadFromDisk, loadFromCwd, MAX_SCOPED_LOAD_ATTEMPTS, runStatusline } from "./commands/statusline.js";
export { recentWasteAggregates } from "./commands/handoff.js";

/** CLI entrypoint: parse → discover/select → run. Zero network on every path. */
export async function main(argv: string[] = process.argv.slice(2)): Promise<number> {
  const options = parseOptions(argv);
  const commands = await loadCommands();
  const command = selectCommand(commands, options);
  // SPEC-0073's PreToolUse hook stays zero-output and side-effect-free when invoked inside
  // an agent tool gate, so it does not touch the counter either.
  const isSilentHook = command.name === "hook-pre-push";
  const ctx = createContext(options, commands);
  if (!isSilentHook) {
    await noteRunStart();
  }
  try {
    return await command.run(ctx);
  } catch (err) {
    if (!isSilentHook) {
      process.stderr.write(String(err instanceof Error ? err.message : err) + "\n");
    }
    return isSilentHook ? 0 : 1;
  }
}
