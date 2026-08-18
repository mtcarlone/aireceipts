// SPEC-0018: `install-hook` — add a Claude Code SessionEnd auto-receipt hook.
// priority 110, matches the `install-hook` positional subcommand. The prompt/
// filesystem seams (R3) come from the context via `hookIoFor`.
import { installHook } from "../../hook/install.js";
import type { CommandContext, CommandDef } from "../types.js";

async function run(ctx: CommandContext): Promise<number> {
  return installHook({
    confirm: (question) => ctx.prompt(question),
    out: (s) => ctx.stdout.write(`${s}\n`),
    err: (s) => ctx.stderr.write(`${s}\n`),
  });
}

export const command: CommandDef = {
  name: "install-hook",
  priority: 110,
  matches: (options) => options.positional[0] === "install-hook",
  run,
  help: {
    order: 160,
    lines: ["  aireceipts install-hook               add a Claude Code SessionEnd auto-receipt hook"],
  },
};
