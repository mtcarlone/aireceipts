// SPEC-0018: `pr` — attach the building session's receipt to the current PR
// (SPEC-0019). priority 60, matches the `pr` positional subcommand. `--post`
// upserts via gh; without it, a dry run prints the body.
import { runPrDetailed } from "../../pr/index.js";
import type { CommandContext, CommandDef } from "../types.js";

async function run(ctx: CommandContext): Promise<number> {
  const result = await runPrDetailed({
    post: ctx.options.post,
    session: ctx.options.prSession,
    sessions: ctx.options.prSessions,
    artifact: ctx.options.artifact,
    details: !ctx.options.noDetails,
    share: ctx.options.share,
    store: ctx.options.store,
    pushRef: ctx.options.pushRef,
    samosa: ctx.options.samosa,
  });
  if (result.bodyRendered && result.receipt) {
await ctx.stats.noteReceiptGenerated();
  }
  if (result.commentResult === "success") {
  }
  if (result.artifactResult === "success") {
  }
  if (result.code !== 0) {
  }
  return result.code;
}

export const command: CommandDef = {
  name: "pr",
  priority: 60,
  matches: (options) => options.positional[0] === "pr",
  run,
  help: {
    order: 100,
    lines: [
      "  aireceipts pr [--post] [--session <id>] [--artifact] [--no-details] [--share]",
      "                [--store <comment|ref>] [--push-ref] [--samosa]",
      "                                        attach the building session's receipt to",
      "                                         the current PR (dry-run prints the body;",
      "                                         --post upserts it via gh; --artifact also",
      "                                         publishes pr-<n>.html to the",
      "                                         aireceipts/artifacts branch and links it;",
      "                                         --share prints ready-to-paste X/LinkedIn",
      "                                         intent URLs to stderr, requires --artifact;",
      "                                         --store ref also writes the receipt to",
      "                                         refs/aireceipts/<slug> (SPEC-0065); default",
      "                                         comment; --push-ref also pushes that ref to",
      "                                         origin, only meaningful with --store ref;",
      "                                         --samosa opts the tip link back onto the",
      "                                         comment + artifact, off by default)",
    ],
  },
};
