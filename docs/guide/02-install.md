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

## Coming from upstream's `aireceipts-cli`?

Read this if you ever ran `npm i -g aireceipts-cli` or `npx aireceipts-cli`.

Both packages are named `aireceipts-cli` and both install a binary called `aireceipts`.
That makes the switch easy but the *diagnosis* hard, and it leaves one thing behind that
matters.

### 1. Installing this fork replaces upstream's install

Same package name, same `bin`, so npm overwrites it. No uninstall step needed:

```sh
npm install -g github:mtcarlone/aireceipts
```

Do **not** use `npm update -g aireceipts-cli` afterwards. That name resolves to the npm
registry, so depending on your npm version it can quietly pull upstream's build back over
this one. To upgrade, re-run the install command above — it is unambiguous.

### 2. Check which build you actually have

`aireceipts --version` and `npm ls -g` cannot tell you: both builds report
`aireceipts-cli@0.11.0`. The receipt footer is the reliable answer:

```sh
aireceipts --demo | tail -3
```

| Footer says | You have |
|---|---|
| `github.com/mtcarlone/aireceipts` | **this fork** |
| `github.com/anandgupta42/receipts` | upstream's build |

### 3. Remove the orphaned session hook — this one is important

If you ever ran `install-hook` under upstream, your Claude Code settings still contain a
hook entry that this fork's `uninstall-hook` **will not remove**. Uninstall matches the
command string as an identity key, and the strings changed:

| | command written into settings |
|---|---|
| upstream | `npx aireceipts-cli --mini`, `npx -y aireceipts-cli@latest hook pre-push` |
| this fork | `aireceipts --mini`, `aireceipts hook pre-push` |

Left in place, that stale entry runs `npx aireceipts-cli` at the end of every session —
silently downloading upstream's package from npm each time. It is the one way the
dependency this fork removed can come back, and it lives in your home directory where no
test in this repo can see it.

Find it:

```sh
grep -n "npx .*aireceipts-cli" ~/.claude/settings.json .claude/settings.json 2>/dev/null
```

Any hit is a stale entry. Delete that hook object by hand (or run upstream's
`uninstall-hook` *before* switching, which still matches its own strings), then install
this fork's hook if you want it:

```sh
aireceipts install-hook
```

Check the same way for `.codex/hooks.json` and any repo-committed
`.github/workflows/*.yml` that still calls `npx -y aireceipts-cli@latest`.

### 4. Your local counters survive

`~/.aireceipts/state.json` carries over. This fork ignores the fields it no longer uses
(`installId`, `milestones`) on read and stops writing them, so `aireceipts stats` keeps
your run and receipt history rather than resetting.

One file is now dead and safe to delete: `~/.aireceipts/telemetry.json`, the first-run
notice marker. Nothing reads it.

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
