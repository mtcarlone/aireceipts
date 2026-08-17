import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { INTEGRATION_RECIPES, INTEGRATION_TARGETS, integrationRecipe } from "../../src/setup/integrations.js";
import { integrationsToJson, renderIntegrationMatrix, renderIntegrationRecipe } from "../../src/setup/render.js";

describe("SPEC-0050 integration recipes", () => {
  it("covers the day-1 targets with exact recipes", () => {
    expect(INTEGRATION_RECIPES.map((recipe) => recipe.target)).toEqual([...INTEGRATION_TARGETS]);
    for (const recipe of INTEGRATION_RECIPES) {
      expect(recipe.start).not.toHaveLength(0);
      expect(recipe.undo).not.toHaveLength(0);
      expect(recipe.network).not.toHaveLength(0);
      expect(recipe.files.length).toBeGreaterThan(0);
    }
  });

  it("keeps assistant wrappers thin CLI instructions", () => {
    for (const target of ["claude-code", "codex", "opencode", "cursor"] as const) {
      const recipe = integrationRecipe(target);
      expect(recipe).toBeDefined();
      // SPEC-0104 R5 — recipes invoke the locally installed fork binary. An
      // `npx aireceipts-cli` recipe would install UPSTREAM's package.
      expect(recipe?.snippet).toContain("aireceipts");
      expect(recipe?.snippet).not.toContain("npx aireceipts-cli");
      expect(recipe?.snippet).not.toContain("anandgupta42");
      expect(recipe?.snippet).not.toMatch(/price table|parser|attributeByTool|buildReceiptModel/i);
    }
  });

  it("renders matrix and target recipe without inventing network behavior", () => {
    const matrix = renderIntegrationMatrix();
    expect(matrix).toContain("AIRECEIPTS INTEGRATIONS");
    expect(matrix).toContain("claude-code");
    expect(matrix).toContain("opencode");
    expect(matrix).toContain("aireceipts integrations");
    expect(matrix).not.toContain("npx aireceipts-cli");

    // #192 — a value whose dotted row would leave no room for the label must
    // fall back to `Label: value`, never truncate the label to "Sta…".
    expect(matrix).not.toContain("…");
    for (const line of matrix.split("\n")) {
      if (line.trimStart().startsWith("Start")) expect(line).toMatch(/^\s+Start(\.{3,}|: )/);
    }

    const github = integrationRecipe("github");
    expect(github).toBeDefined();
    const rendered = renderIntegrationRecipe(github!);
    const codexHook = readFileSync("docs/adopt/codex-hooks.json", "utf8").trimEnd();
    const claudeHook = readFileSync("docs/adopt/claude-settings.json", "utf8").trimEnd();
    const codex = integrationRecipe("codex");
    expect(github?.files).toContain(".codex/hooks.json");
    expect(JSON.parse(codexHook)).toEqual(JSON.parse(claudeHook));
    expect(rendered).toContain(["# .codex/hooks.json", "", "```json", codexHook, "```"].join("\n"));
    expect(renderIntegrationRecipe(codex!)).toContain(["# .codex/hooks.json", "", "```json", codexHook, "```"].join("\n"));
    expect(rendered).toContain("aireceipts hook pre-push");
    expect(rendered).not.toContain("Codex is manual for now");
    // SPEC-0104 R5/R6 — one self-contained caller, kept byte-identical to the
    // committed adopter kit. The reusable-workflow caller is gone: it pointed at
    // upstream's repo, and the workflow it called now builds from its own source.
    const prCheckWorkflow = readFileSync("docs/adopt/pr-check-caller.yml", "utf8").trimEnd();
    expect(rendered).toContain(["```yaml", prCheckWorkflow, "```"].join("\n"));
    expect(rendered).not.toContain("uses: anandgupta42/receipts");
    expect(rendered).toContain("npm install -g github:mtcarlone/aireceipts");
    expect(rendered).toContain("notice-only");
    expect(rendered).toContain("CI never generates receipts");
  });

  it("emits stable JSON for future UI without local paths", () => {
    const json = integrationsToJson();
    expect(Object.keys(json)).toEqual(["schemaVersion", "targets"]);
    expect(json.targets).toHaveLength(5);
    expect(JSON.stringify(json)).not.toMatch(/\/Users|HOME|USERPROFILE/);
  });
});
