# About this fork

This repo is a fork of [anandgupta42/receipts](https://github.com/anandgupta42/receipts).

**Upstream is the source of truth for the project.** This fork exists to control what ships
here and when — most immediately because price tables drift and releases land on someone
else's schedule. It is installed from git as needed rather than published to npm.

## What is deliberately different

### No outbound telemetry

Upstream ships an Azure Application Insights pipe, enabled by default in every environment
including CI. This fork removes the send path entirely: no analytics, no phone-home, and no
kill switch — because there is nothing to kill. The local run/receipt counters behind
`aireceipts stats` stay; they never leave the machine.

### No hosted website

Upstream maintains a landing page and a generated documentation site. Here, the markdown
under `docs/` *is* the documentation. It renders on GitHub, it is greppable, and it needs no
build step — which also means a one-word docs edit is a one-file diff.

### No third-party infrastructure

Nothing in this repo runs against a service the fork does not own. Removed: an external
supply-chain scorer, a scheduled mutation-testing job, and CI-time binary downloads.

The **one** surviving external fetch is the price tripwire: a manually-dispatched job that
*pulls* a public price dataset to detect drift against `data/prices/**`. It sends nothing
about you or your sessions. It is kept because stale pricing is the problem this fork was
made to solve, and it is the mechanism that surfaces it.

### Installed from git, not npm

`aireceipts-cli` on npm is **upstream's** package. Installing it gets you a different build
than this one, on upstream's release cadence. This fork is marked `private` so an accidental
`npm publish` cannot collide with or impersonate it.

```sh
npm install -g github:mtcarlone/aireceipts
```

Pin a tag or a sha for a frozen ref. From a clone, `npm ci && npm run build` then
`node dist/cli.js` works with no install at all.

### CI runs this fork's code

Upstream's PR-receipt workflow checked out `anandgupta42/receipts@main` and ran
`npx -y aireceipts-cli@latest` — unpinned upstream code, on every pull request, in both the
render job and the job holding the write token. Both now build from this repo's source at
the PR's base sha.

## Attribution and licensing

Upstream's work is retained under Apache-2.0 with attribution intact — see
[NOTICE](../NOTICE), which is not modified by any of this. The carve-out changes what this
fork *runs and ships*, not who wrote it.

## Reporting

Bugs, security reports, and price corrections for *this* fork belong on
[this repo's tracker](https://github.com/mtcarlone/aireceipts/issues), not upstream's. A
maintainer who cannot patch this code should not be receiving its vulnerability reports.

## Tracking

The carve-out is specified, not ad hoc. See
[`specs/inhouse-dependencies/`](../specs/inhouse-dependencies/README.md) for the audit, the
per-area specs, and the decision log. A test fence
(`test/fork-supply-chain.test.ts`) fails the build if an upstream package reference or
repo link returns to an executable surface, and ratchets down the remaining
documentation references so the count can only shrink.
