import { createProductUrl, PRODUCT_URLS } from "@/lib/productLinks";
import { readdirSync, readFileSync } from "fs";
import { join, relative } from "path";

const UNTAGGED_BY_DESIGN = [["constants.ts"], ["LLMProviders", "chatModelManager.ts"]];

describe("productLinks", () => {
  describe("createProductUrl()", () => {
    it.each([
      [
        PRODUCT_URLS.COPILOT_PRICING,
        "model_picker_lock",
        "https://www.obsidiancopilot.com/pricing",
      ],
      [PRODUCT_URLS.COPILOT_DASHBOARD, "usage_footer", "https://www.obsidiancopilot.com/dashboard"],
      [PRODUCT_URLS.MIYO, "license_settings", "https://www.miyo.md/"],
      [PRODUCT_URLS.OPENARTIFACTS, "welcome_modal", "https://openartifacts.ai/"],
    ] as const)(
      "tags %s from %s with the shared source and the placement",
      (destination, medium, expectedBase) => {
        expect(createProductUrl(destination, medium)).toBe(
          `${expectedBase}?utm_source=obsidian_copilot&utm_medium=${medium}`
        );
      }
    );

    it("adds a content tag naming what the link was for, when given — https://github.com/Brevilabs/obsidian-copilot-private/issues/1194", () => {
      expect(
        createProductUrl(PRODUCT_URLS.COPILOT_PRICING, "plus_settings", "plus_tab_footer")
      ).toBe(
        "https://www.obsidiancopilot.com/pricing?utm_source=obsidian_copilot&utm_medium=plus_settings&utm_content=plus_tab_footer"
      );
    });
  });

  it("keeps product website URLs centralized so new links cannot bypass attribution — https://github.com/Brevilabs/obsidian-copilot-private/issues/318", () => {
    const sourceRoot = join(__dirname, "..");
    const allowed = new Set([
      join(__dirname, "productLinks.ts"),
      ...UNTAGGED_BY_DESIGN.map((segments) => join(sourceRoot, ...segments)),
    ]);
    const bypasses: string[] = [];
    function scan(directory: string): void {
      for (const entry of readdirSync(directory, { withFileTypes: true })) {
        const path = join(directory, entry.name);
        if (entry.isDirectory()) scan(path);
        else if (
          /\.[jt]sx?$/.test(entry.name) &&
          !/\.test\.[jt]sx?$/.test(entry.name) &&
          !allowed.has(path) &&
          /https?:\/\/(?:www\.)?(?:obsidiancopilot\.com|miyo\.md|openartifacts\.ai)\b/.test(
            readFileSync(path, "utf8")
          )
        ) {
          bypasses.push(relative(sourceRoot, path));
        }
      }
    }
    scan(sourceRoot);
    expect(bypasses).toEqual([]);
  });
});
