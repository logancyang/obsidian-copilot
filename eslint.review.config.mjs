import baseConfig from "./eslint.config.mjs";
import typescriptParser from "@typescript-eslint/parser";
import obsidianmd from "eslint-plugin-obsidianmd";
import { PlainTextParser } from "eslint-plugin-obsidianmd/dist/lib/plainTextParser.js";

const sourceFiles = [
  "apps/obsidian/src/**/*.{ts,tsx}",
  "packages/*/src/**/*.{ts,tsx}",
  "dev/gallery/**/*.{ts,tsx}",
];

export default [
  ...baseConfig,
  {
    ignores: ["**/*.test.{js,jsx,ts,tsx}", "**/__mocks__/**", "dev/gallery/esbuild.config.mjs"],
  },
  {
    files: sourceFiles,
    rules: {
      "@typescript-eslint/no-deprecated": "warn",
      "@typescript-eslint/no-misused-promises": ["warn", { checksVoidReturn: true }],
      "no-restricted-globals": [
        "warn",
        {
          name: "app",
          message:
            "Don't use the global `app` (footgun in popouts). Thread `app` via useApp() or a parameter. See internal-docs/PLUGIN_DEV_GUIDE.md.",
        },
        {
          name: "fetch",
          message:
            "Use Obsidian requestUrl instead of fetch unless a reviewed streaming adapter requires fetch.",
        },
      ],
    },
  },
  {
    files: ["**/*manifest.json"],
    languageOptions: {
      parser: typescriptParser,
    },
    plugins: { obsidianmd },
    rules: {
      "obsidianmd/validate-manifest": "warn",
    },
  },
  {
    files: ["**/*LICENSE"],
    languageOptions: {
      parser: PlainTextParser,
    },
    plugins: { obsidianmd },
    rules: {
      "obsidianmd/validate-license": "warn",
    },
  },
  {
    files: ["apps/obsidian/src/logSink.ts"],
    rules: {
      "obsidianmd/rule-custom-message": [
        "warn",
        {
          "no-console": {
            messages: {
              "Unexpected console statement. Only these console methods are allowed: warn, error, debug.":
                "Avoid unnecessary logging to console. See https://docs.obsidian.md/Plugins/Releasing/Plugin+guidelines#Avoid+unnecessary+logging+to+console",
            },
            options: [{ allow: ["warn", "error", "debug"] }],
          },
        },
      ],
    },
  },
];
