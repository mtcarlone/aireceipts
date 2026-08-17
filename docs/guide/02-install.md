# Install

aireceipts is a Node CLI. It needs **Node.js 20 or newer** and nothing else — no
account, no API key, no daemon.

## Install

This fork is **not published to npm** — it installs from git. `aireceipts-cli` on npm is
[upstream's package](https://github.com/anandgupta42/receipts), a different build on a
different release cadence ([about this fork](../fork.md)).

```sh
npm install -g github:mtcarlone/aireceipts
aireceipts            # newest receipt
aireceipts setup      # what sessions were found, and which integrations are available
```

`setup`'s latest-session section reports the known priced floor, pricing coverage, exact
known-unpriced tokens, and whether subagent discovery was complete; it does not collapse a
mixed session into a single exact-looking total.

Pin a tag or a commit for a frozen ref:

```sh
npm install -g github:mtcarlone/aireceipts#v0.11.0
```

There is no `npx` one-liner for this fork. `npx aireceipts-cli` would fetch upstream's
package from npm, not this build.

## From a clone

No global install needed — useful when global installs are barred, or when you are working
on aireceipts itself:

```sh
git clone https://github.com/mtcarlone/aireceipts && cd aireceipts
npm ci && npm run build
node dist/cli.js          # the same CLI
```

## Upgrade

- **Global install:** re-run the install command — npm replaces the existing global link.
- **Clone:** `git pull && npm ci && npm run build`.

## Uninstall

Remove the global binary:

```sh
npm uninstall -g aireceipts-cli   # the package name is unchanged, even installed from git
```

If you added the automatic Claude Code hook, remove it too — it's a separate,
consent-gated change to your Claude Code settings:

```sh
aireceipts uninstall-hook
```

See [Install the agent hook](03-install-hook.md) for what that command touches.
aireceipts keeps its own small state (the first-run notice flag, an optional
budget file, a summary cache) under `~/.aireceipts/`; delete that directory to
remove it.

## Next

- **[Get started](01-getting-started.md)** — your first receipt, setup report, week, and hook.
- **[Install the agent hook](03-install-hook.md)** — a receipt after every session.
- **[Choose an integration](15-integrations.md)** — assistant snippets and GitHub checks.
