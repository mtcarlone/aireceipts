# Security policy

## Reporting a vulnerability

Report privately via [GitHub Security Advisories](https://github.com/mtcarlone/aireceipts/security/advisories/new)
for this repo — not a public issue, so nothing exploitable sits in the open
while it's unfixed. Include repro steps and, if relevant, the exact
`aireceipts --json` output (never a raw transcript — see below).

## What's in scope

The usual: remote code execution, arbitrary file read/write outside a
transcript directory, a supply-chain compromise in `scripts/` or the published
package, secret exfiltration.

Also **treated as security-grade here**, not just a bug:

- **A fabricated dollar amount** — a price rendered without a cited, dated row
  in `data/prices/**` backing it (invariant I2: never fabricate a dollar).
- **Any outbound network call this fork did not ask for.** There is no telemetry
  here; `test/no-telemetry.test.ts` enforces that. A connection opened by anything
  other than `pr --post` or a receipt-ref push is a security bug, not a feature.
- **A citation-check bypass** that lets an uncited price row merge.

## What's out of scope

Anything that requires the attacker to already control your local transcript
files or machine — aireceipts reads what's already on disk and doesn't create
a new trust boundary there. Reports with no working reproduction.

## What to expect

I read every report myself. Expect an acknowledgment within a few days, and a
fix (or a considered no, with reasoning) once I've reproduced it. Credit in the
release notes if you want it — say so in the report.

## A note on this fork's history

This repo is a fork of [anandgupta42/receipts](https://github.com/anandgupta42/receipts).
Two facts a reader auditing it should have:

- **An Azure Application Insights connection string is present in the git history.**
  It was committed by the upstream project and published by upstream in a public
  repository; it did not originate in this fork. It is an *ingestion* key — a
  write-only address that accepts events — not a credential that can read data out.
  The Azure resource belongs to upstream, so rotation and revocation are upstream's
  to perform; this fork cannot do it and does not attempt to.
- **This fork's remediation was to remove the send path entirely** (SPEC-0100), not
  to default it off. History is not rewritten: a rewrite on a fork with a live
  upstream remote is a large, risky operation, and disclosure is the more useful
  answer for anyone auditing the tree.
