/** @jest-environment node */
import { execFileSync } from "node:child_process";
import path from "node:path";

const root = path.resolve(__dirname, "..");

function buildPluginCss(): string {
  return execFileSync(
    process.execPath,
    [
      require.resolve("tailwindcss/lib/cli.js"),
      "-i",
      path.join(root, "apps/obsidian/src/styles/tailwind.css"),
    ],
    {
      cwd: root,
      encoding: "utf8",
      maxBuffer: 16 * 1024 * 1024,
      stdio: ["ignore", "pipe", "ignore"],
    }
  );
}

function selectorsSettingTailwindVariables(css: string): string[] {
  return [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .filter(([, , declarations]) => /^\s*--tw-/m.test(declarations))
    .flatMap(([, selectorList]) => selectorList.split(/(?<!\\),/))
    .map((selector) => selector.trim());
}

describe("tailwindConfig", () => {
  let css: string;

  beforeAll(() => {
    css = buildPluginCss();
  }, 60_000);

  it("sets Tailwind's variables only on elements with a tw- class, never on every element in Obsidian (https://github.com/Brevilabs/obsidian-copilot-private/issues/1165)", () => {
    const selectors = selectorsSettingTailwindVariables(css);

    expect(selectors).not.toHaveLength(0);
    expect(selectors.filter((selector) => !selector.includes("tw-"))).toEqual([]);
  });

  it("has no tw-transform-gpu, which Tailwind leaves without its variables so it would do nothing; use [transform:translateZ(0)] (https://github.com/Brevilabs/obsidian-copilot-private/issues/1165)", () => {
    expect(css).not.toContain(".tw-transform-gpu");
  });
});
