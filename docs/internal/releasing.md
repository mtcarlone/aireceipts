# Releasing this fork

The maintainer's runbook for what `/release` hands off.

**This fork does not publish to npm.** It installs from git, `package.json` is
`private: true`, and `.github/workflows/release-publish.yml` was deleted (SPEC-0104 R7).
A release here is an annotated tag on a verified SHA — nothing is uploaded anywhere.

The previous version of this file was a 120-line runbook for OIDC trusted publishing,
provenance, and npm's typosquat filter. It described a path that no longer exists.

## The names, fixed

- **Install source: `github:mtcarlone/aireceipts`.** Consumers run
  `npm i -g github:mtcarlone/aireceipts`, or pin a tag with `#vX.Y.Z`.
- **Binary / typed command: `aireceipts`** (the `bin` field), unchanged.
- **`aireceipts-cli` on npm is upstream's package, not this build.** Never install it
  expecting this fork, and never publish under it.
- **Repo: `mtcarlone/aireceipts`.** No hosted site — `docs/` is the documentation
  (SPEC-0102).

## Preconditions

1. **CI green on the exact SHA** you intend to tag. Not "green on main lately".
2. **`package.json.version` bumped** and matching the tag you are about to push.
3. **`docs/CHANGELOG.md` has this version's section**, written from conventional
   commits by `/release`.
4. **Local preflight passes:** `npm run preflight`. There is no publish job downstream
   to catch a red SHA, so this is the gate, not a warm-up. `--quick` is not
   release-valid.

## Cutting it

```sh
# on a green main, at the SHA you verified
git tag -a vX.Y.Z -m "vX.Y.Z"
git push origin vX.Y.Z
gh release create vX.Y.Z --notes-file <(node -e "…extract the CHANGELOG section…")
```

Then verify the tag actually installs, from a clean shell:

```sh
npm i -g "github:mtcarlone/aireceipts#vX.Y.Z"
aireceipts --version        # must print X.Y.Z
aireceipts --demo           # must render a receipt
```

That install check is the real proof: it exercises the `files` allowlist, the `bin`
entry, and the build the same way a consumer does. `npm pack` shows the same tarball
locally (`npm publish --dry-run` refuses on a private package).

## If you ever DO want to publish

That is a deliberate decision, not a step in this runbook. It needs: a package name
that is not upstream's, `private` flipped, a publish workflow written from scratch, and
`scripts/preflight-release.mjs`'s manifest check inverted back. Write a spec for it.
