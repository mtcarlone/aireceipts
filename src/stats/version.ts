import { existsSync, readFileSync } from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

/**
 * The installed CLI version, read from the package manifest.
 *
 * SPEC-0100 — relocated verbatim from the deleted `src/telemetry/helpers.ts`, where it was
 * one real helper among ~15 telemetry field-bucketers. `--version` is a product feature and
 * always was; it had no business living in the telemetry module.
 */

let cachedPackageRoot: string | undefined;
let cachedCliVersion: string | undefined;

/** Walk up from this module until a package.json appears (dev: repo root; bundled: dist's parent). */
function packageRoot(): string {
  if (cachedPackageRoot) {
    return cachedPackageRoot;
  }
  let dir = path.dirname(fileURLToPath(import.meta.url));
  for (let i = 0; i < 8; i++) {
    if (existsSync(path.join(dir, "package.json"))) {
      cachedPackageRoot = dir;
      return dir;
    }
    const parent = path.dirname(dir);
    if (parent === dir) {
      break;
    }
    dir = parent;
  }
  cachedPackageRoot = dir;
  return dir;
}

/** `"0.0.0"` when the manifest is missing or unreadable — never throws, never guesses higher. */
export function getCliVersion(): string {
  if (cachedCliVersion) {
    return cachedCliVersion;
  }
  try {
    const raw = readFileSync(path.join(packageRoot(), "package.json"), "utf8");
    const parsed: unknown = JSON.parse(raw);
    const version = parsed && typeof parsed === "object" && "version" in parsed ? (parsed as { version?: unknown }).version : undefined;
    cachedCliVersion = typeof version === "string" && version.length > 0 ? version : "0.0.0";
  } catch {
    cachedCliVersion = "0.0.0";
  }
  return cachedCliVersion;
}
