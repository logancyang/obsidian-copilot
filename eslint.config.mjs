import obsidianmd from "eslint-plugin-obsidianmd";
import eslintReact from "@eslint-react/eslint-plugin";
import reactHooks from "eslint-plugin-react-hooks";
import tailwind from "eslint-plugin-tailwindcss";
import boundaries from "eslint-plugin-boundaries";
import globals from "globals";
import { isBuiltin } from "node:module";
import { architecture } from "./eslint.architecture.mjs";

const NODE_IMPORT_GUIDANCE =
  "Use requireNodeModule() from '@/utils/desktopRuntime' for runtime access; use an import(\"node:...\") type query when only a type is needed.";

const noDirectNodeImportsRule = {
  meta: {
    type: "problem",
    schema: [],
    messages: {
      directNodeImport: `Do not access Node.js built-in module "{{moduleName}}" directly. ${NODE_IMPORT_GUIDANCE}`,
    },
  },
  create(context) {
    const reportIfBuiltin = (node, moduleName) => {
      if (typeof moduleName === "string" && isBuiltin(moduleName)) {
        context.report({
          node,
          messageId: "directNodeImport",
          data: { moduleName },
        });
      }
    };

    return {
      ImportDeclaration(node) {
        reportIfBuiltin(node, node.source.value);
      },
      ExportNamedDeclaration(node) {
        if (node.source) {
          reportIfBuiltin(node, node.source.value);
        }
      },
      ExportAllDeclaration(node) {
        reportIfBuiltin(node, node.source.value);
      },
      ImportExpression(node) {
        if (node.source.type === "Literal") {
          reportIfBuiltin(node, node.source.value);
        }
      },
      CallExpression(node) {
        if (
          node.callee.type === "Identifier" &&
          node.callee.name === "require" &&
          node.arguments[0]?.type === "Literal"
        ) {
          reportIfBuiltin(node, node.arguments[0].value);
        }
      },
    };
  },
};

const GITHUB_ISSUE_URL = /https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/issues\/\d+(?![\w-])/;
const TOOL_DIRECTIVE =
  /^(eslint-disable|eslint-enable|@ts-|prettier-ignore|(istanbul|c8|v8) ignore|webpack[A-Z]|@vite-ignore|#(end)?region\b|[@#]__PURE__|[@#]__NO_SIDE_EFFECTS__|@jsx|@license|@preserve|@(jest|vitest)-environment|@type\s|@satisfies|@typedef|<reference|<amd-)/;
const BLOCK_ONLY_DIRECTIVE = /^(eslint-env|eslint|globals?|exported)\s/;

const isToolDirective = (comment) => {
  const body = comment.value.replace(/^[/*\s]+/, "");
  return (
    comment.value.startsWith("!") ||
    /@(jest|vitest)-environment/.test(comment.value) ||
    TOOL_DIRECTIVE.test(body) ||
    (comment.type === "Block" && BLOCK_ONLY_DIRECTIVE.test(body))
  );
};

const issueLinkedCommentsRule = {
  meta: {
    type: "suggestion",
    schema: [],
    messages: {
      issueless:
        "Comments must link the GitHub issue that records the decision (https://github.com/OWNER/REPO/issues/N). Express everything else through names, types, and tests.",
    },
  },
  create(context) {
    const { sourceCode } = context;
    const isStandaloneLine = (comment) =>
      comment.type === "Line" &&
      sourceCode.lines[comment.loc.start.line - 1].slice(0, comment.loc.start.column).trim() === "";
    return {
      Program() {
        const groups = [];
        for (const comment of sourceCode.getAllComments()) {
          if (comment.type === "Shebang") continue;
          const group = groups.at(-1);
          const previous = group?.at(-1);
          if (
            previous &&
            isStandaloneLine(previous) &&
            isStandaloneLine(comment) &&
            comment.loc.start.line === previous.loc.end.line + 1
          ) {
            group.push(comment);
          } else {
            groups.push([comment]);
          }
        }
        for (const group of groups) {
          if (group.some((comment) => GITHUB_ISSUE_URL.test(comment.value))) continue;
          for (const comment of group) {
            if (!isToolDirective(comment)) {
              context.report({ loc: comment.loc, messageId: "issueless" });
            }
          }
        }
      },
    };
  },
};

const TOOLTIP_ATTRIBUTES = new Set(["aria-label", "title"]);
const NON_TEXT_INPUT_TYPES = new Set([
  "checkbox",
  "radio",
  "file",
  "range",
  "color",
  "hidden",
  "submit",
  "reset",
  "button",
  "image",
]);
const DOM_CONTROLS = new Set(["button", "a", "select", "summary", "Button"]);
const CONTROL_ROLES = new Set([
  "button",
  "link",
  "tab",
  "menuitem",
  "menuitemcheckbox",
  "menuitemradio",
  "option",
  "radio",
  "checkbox",
  "switch",
]);
const TEXT_FIELD_COMPONENTS = new Set(["Input", "Textarea", "ContentEditable"]);

const attributeExpression = (openingElement, name) => {
  const value = openingElement.attributes.find(
    (attribute) => attribute.type === "JSXAttribute" && attribute.name.name === name
  )?.value;
  return value?.type === "JSXExpressionContainer" ? value.expression : value;
};

const literalAttribute = (openingElement, name) => {
  const expression = attributeExpression(openingElement, name);
  return expression?.type === "Literal" ? expression.value : undefined;
};

const hasClass = (openingElement, className) => {
  const expression = attributeExpression(openingElement, "className");
  const classStrings =
    expression?.type === "CallExpression" && expression.callee.name === "cn"
      ? expression.arguments
      : [expression];
  return classStrings.some(
    (node) =>
      node?.type === "Literal" &&
      typeof node.value === "string" &&
      node.value.split(/\s+/).includes(className)
  );
};

const hasVisibleText = (element) =>
  element.children.some(
    (child) =>
      (child.type === "JSXText" && child.value.trim() !== "") ||
      (child.type === "JSXExpressionContainer" &&
        (child.expression.type === "TemplateLiteral" ||
          (child.expression.type === "Literal" &&
            typeof child.expression.value === "string" &&
            child.expression.value.trim() !== ""))) ||
      (child.type === "JSXFragment" && hasVisibleText(child)) ||
      (child.type === "JSXElement" &&
        !hasClass(child.openingElement, "tw-sr-only") &&
        literalAttribute(child.openingElement, "aria-hidden") !== "true" &&
        hasVisibleText(child))
  );

const isControl = (openingElement, name) =>
  DOM_CONTROLS.has(name) ||
  (name === "input" && NON_TEXT_INPUT_TYPES.has(literalAttribute(openingElement, "type"))) ||
  CONTROL_ROLES.has(literalAttribute(openingElement, "role"));

// Obsidian shows a hovered element's closest aria-label as a tooltip and the browser adds title as a second, native one, so only icon-only controls may carry an aria-label and title is left to truncated text: https://github.com/Brevilabs/obsidian-copilot-private/issues/1106
const tooltipsOnlyOnIconControlsRule = {
  meta: {
    type: "problem",
    schema: [],
    messages: {
      tooltip:
        "Tooltips come only from aria-label on icon-only controls: Obsidian turns aria-label into a hover tooltip and the browser adds title as a second, native one. " +
        "Name an icon-only control with aria-label alone, and any other element with its visible text, the `label` prop of <Input> / <Textarea>, or aria-labelledby pointing at a heading or a `tw-sr-only` element. " +
        "Text cut off with tw-truncate may carry its full text in a title on that element.",
    },
  },
  create(context) {
    const lucideIcons = new Set();
    const showsTooltipWrongly = (openingElement, name, attributeName) => {
      if (lucideIcons.has(name) || TEXT_FIELD_COMPONENTS.has(name)) return true;
      if (isControl(openingElement, name)) {
        return attributeName === "title" || hasVisibleText(openingElement.parent);
      }
      return /^[a-z]/.test(name) && !hasClass(openingElement, "tw-truncate");
    };
    return {
      ImportDeclaration(node) {
        if (node.source.value !== "lucide-react") return;
        for (const specifier of node.specifiers) {
          if (specifier.type !== "ImportNamespaceSpecifier") lucideIcons.add(specifier.local.name);
        }
      },
      JSXOpeningElement(node) {
        if (node.name.type !== "JSXIdentifier") return;
        for (const attribute of node.attributes) {
          if (
            attribute.type === "JSXAttribute" &&
            attribute.name.type === "JSXIdentifier" &&
            TOOLTIP_ATTRIBUTES.has(attribute.name.name) &&
            showsTooltipWrongly(node, node.name.name, attribute.name.name)
          ) {
            context.report({ node: attribute, messageId: "tooltip" });
          }
        }
      },
    };
  },
};

const copilotLintPlugin = {
  rules: {
    "no-direct-node-imports": noDirectNodeImportsRule,
    "issue-linked-comments": issueLinkedCommentsRule,
    "tooltips-only-on-icon-controls": tooltipsOnlyOnIconControlsRule,
    ...architecture.lintRules,
  },
};

const OBSIDIANMD_UNRATCHETED = new Set([
  "settings-tab/prefer-setting-definitions",
  "ui/sentence-case",
  "platform",
  "rule-custom-message",
]);

const OBSIDIANMD_RULES = (
  Array.isArray(obsidianmd.configs.recommended)
    ? obsidianmd.configs.recommended
    : [obsidianmd.configs.recommended]
).reduce((rules, block) => Object.assign(rules, block.rules), {});

const [, ...OBSIDIANMD_RESTRICTED_DISABLES] =
  OBSIDIANMD_RULES["eslint-comments/no-restricted-disable"];

const OBSIDIANMD_RATCHET = Object.fromEntries(
  Object.entries(OBSIDIANMD_RULES)
    .filter(([id]) => id.startsWith("obsidianmd/"))
    .filter(([, severity]) => severity !== "off" && severity !== 0)
    .filter(([id]) => !OBSIDIANMD_UNRATCHETED.has(id.slice("obsidianmd/".length)))
    .map(([id]) => [id, "error"])
);

const SOURCE_ROOTS = ["apps/obsidian/src", "packages/*/src"];
const inSource = (glob) => SOURCE_ROOTS.map((root) => `${root}/${glob}`);

const restrictedSourceImports = [
  {
    selector:
      "ImportDeclaration[source.value=/^\\.\\.($|\\u002f)/], ImportExpression[source.value=/^\\.\\.($|\\u002f)/]",
    message:
      "Parent-relative imports (`../foo`) are banned. Use the `@/` path alias (e.g. `@/components/Foo`) or a package name (e.g. `@copilot/core/...`) instead.",
  },
  {
    selector:
      "ImportDeclaration[source.value='react-dom/client'] ImportSpecifier[imported.name='createRoot']",
    message:
      "Use createPluginRoot from '@/utils/react/createPluginRoot' instead. It wraps the root in <AppContext.Provider> so descendants can rely on useApp() unconditionally (see PR #2466).",
  },
];

// Named `z` imports pull Zod's locale registry into main.js: https://github.com/Brevilabs/obsidian-copilot-private/issues/94
const restrictedZodSourceImport = {
  selector:
    "ImportDeclaration[source.value='zod'][importKind='value'] ImportSpecifier[imported.name='z'][importKind='value'], ImportDeclaration[source.value='zod/v4'][importKind='value'] ImportSpecifier[imported.name='z'][importKind='value']",
  message:
    'Use `import * as z from "zod"` so the production bundle can tree-shake unused Zod locales.',
};

const restrictedBrowserStorage = {
  selector:
    "Identifier[name=/^(localStorage|sessionStorage)$/], " +
    "MemberExpression[computed=true] > Literal.property[value=/^(localStorage|sessionStorage)$/], " +
    "ObjectPattern > Property > Literal.key[value=/^(localStorage|sessionStorage)$/]",
  message:
    "Use Obsidian's vault-scoped storage through app.loadLocalStorage() / app.saveLocalStorage() instead of raw browser storage.",
};

const restrictedConsoleCalls = [
  {
    selector: "CallExpression[callee.object.name='console'][callee.property.name='log']",
    message: "Use logInfo() from '@/logger' instead of console.log().",
  },
  {
    selector: "CallExpression[callee.object.name='console'][callee.property.name='warn']",
    message: "Use logWarn() from '@/logger' instead of console.warn().",
  },
  {
    selector: "CallExpression[callee.object.name='console'][callee.property.name='error']",
    message: "Use logError() from '@/logger' instead of console.error().",
  },
  {
    selector: "CallExpression[callee.object.name='console'][callee.property.name='debug']",
    message: "Use logInfo() from '@/logger' instead of console.debug().",
  },
];

export default [
  {
    ignores: [
      "node_modules/**",
      "main.js",
      "styles.css",
      "dev/gallery/main.js",
      "dev/gallery/styles.css",
      "data.json",
      "internal-docs/**",
      "docs/**",
      ".claude/**",
    ],
  },

  ...obsidianmd.configs.recommended,

  // Obsidian's dependency review configures only the root manifest, and the plugin's libraries live in the app's: https://github.com/Brevilabs/obsidian-copilot-private/issues/1010
  ...obsidianmd.configs.recommended
    .filter((config) => config.files?.length === 1 && config.files[0] === "package.json")
    .map((config) => ({ ...config, files: ["apps/*/package.json", "packages/*/package.json"] })),

  // These files sit between the root's tools and the app's libraries, so both manifests list what they import: https://github.com/Brevilabs/obsidian-copilot-private/issues/1010
  {
    files: [
      "dev/gallery/**/*.{ts,tsx}",
      "scripts/pr-size.test.mjs",
      "apps/obsidian/esbuild.config.mjs",
    ],
    rules: {
      "import/no-extraneous-dependencies": [
        "warn",
        { packageDir: [import.meta.dirname, `${import.meta.dirname}/apps/obsidian`] },
      ],
    },
  },

  {
    files: ["**/*.{jsx,tsx}"],
    ...eslintReact.configs.recommended,
  },
  {
    files: ["**/*.{jsx,tsx}"],
    rules: {
      "@eslint-react/hooks-extra/no-direct-set-state-in-use-effect": "warn",
    },
  },
  {
    files: ["**/*.{js,jsx,mjs,cjs,ts,tsx}"],
    plugins: { "react-hooks": reactHooks },
    rules: {
      "react-hooks/rules-of-hooks": "error",
      "react-hooks/exhaustive-deps": "error",
    },
  },
  ...tailwind.configs["flat/recommended"].map((cfg) => ({
    files: ["**/*.{js,jsx,mjs,cjs,ts,tsx}"],
    ...cfg,
  })),

  {
    files: ["**/*.{js,jsx,mjs,cjs,ts,tsx}"],
    languageOptions: {
      globals: {
        app: "readonly",
      },
    },
    settings: {
      "react-x": { version: "detect" },
      tailwindcss: {
        callees: ["classnames", "clsx", "ctl", "cn", "cva"],
        config: "./tailwind.config.js",
        cssFiles: ["**/*.css", "!**/node_modules", "!**/.*", "!**/dist", "!**/build"],
        whitelist: ["clickable-icon", "mod-cta", "markdown-rendered", "markdown-preview-view"],
      },
    },
    rules: {
      "no-prototype-builtins": "off",
      "obsidianmd/rule-custom-message": [
        "error",
        {
          "no-new-func": {
            messages: {
              "The Function constructor is eval":
                "Using the `Function` constructor is dangerous because it executes arbitrary code, similar to `eval()`",
            },
          },
        },
      ],
      "tailwindcss/classnames-order": "error",
      "tailwindcss/enforces-negative-arbitrary-values": "error",
      "tailwindcss/enforces-shorthand": "error",
      "tailwindcss/migration-from-tailwind-2": "error",
      "tailwindcss/no-arbitrary-value": "off",
      "tailwindcss/no-custom-classname": "error",
      "tailwindcss/no-contradicting-classname": "error",

      "obsidianmd/ui/sentence-case": "off",

      "obsidianmd/platform": "off",

      "@typescript-eslint/no-unsafe-assignment": "off",
      "@typescript-eslint/no-unsafe-call": "off",

      "@typescript-eslint/no-deprecated": "off",

      "no-restricted-globals": [
        "error",
        {
          name: "app",
          message:
            "Don't use the global `app` (footgun in popouts). Thread `app` via useApp() or a parameter. See internal-docs/PLUGIN_DEV_GUIDE.md.",
        },
      ],

      "no-restricted-properties": [
        "error",
        {
          object: "Platform",
          property: "isDesktopApp",
          message:
            "Use isDesktopRuntime() from @/utils/desktopRuntime instead. Platform.isDesktopApp stays true under app.emulateMobile(true) (Node stubbed to null), so desktop-only/Node code still runs there and crashes.",
        },
      ],
    },
  },

  {
    files: inSource("**/*.{ts,tsx}"),
    ignores: [...inSource("**/*.test.{ts,tsx}"), ...inSource("**/__mocks__/**")],
    plugins: { copilot: copilotLintPlugin },
    rules: {
      "copilot/no-direct-node-imports": "error",
      "copilot/tooltips-only-on-icon-controls": "error",
    },
  },

  {
    files: ["**/*.{js,jsx,mjs,cjs,ts,tsx}"],
    plugins: { copilot: copilotLintPlugin },
    rules: {
      "copilot/issue-linked-comments": "error",
      "no-empty": "error",
    },
  },

  {
    files: inSource("**/*.{ts,tsx}"),
    ignores: ["apps/obsidian/src/utils/react/createPluginRoot.tsx"],
    rules: {
      "no-restricted-syntax": [
        "error",
        ...restrictedSourceImports,
        restrictedZodSourceImport,
        restrictedBrowserStorage,
        ...restrictedConsoleCalls,
      ],
    },
  },

  {
    files: ["apps/obsidian/src/utils/react/createPluginRoot.tsx"],
    rules: {
      "no-restricted-syntax": [
        "error",
        restrictedZodSourceImport,
        restrictedBrowserStorage,
        ...restrictedConsoleCalls,
      ],
    },
  },

  {
    files: ["dev/gallery/**/*.{ts,tsx}"],
    ignores: ["dev/gallery/**/*.test.{ts,tsx}"],
    rules: {
      "no-restricted-syntax": ["error", restrictedBrowserStorage],
    },
  },

  {
    files: inSource("**/*.test.{js,jsx,ts,tsx}"),
    rules: {
      "no-restricted-syntax": ["error", ...restrictedSourceImports],
    },
  },

  {
    files: ["apps/obsidian/src/components/ui/**/*.{ts,tsx}"],
    ignores: ["apps/obsidian/src/components/ui/**/*.test.{ts,tsx}"],
    rules: {
      "@typescript-eslint/consistent-type-imports": "error",
      "@typescript-eslint/no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: [
                "@/*",
                "!@/components",
                "!@/components/ui",
                "!@/components/ui/*",
                "!@/lib",
                "!@/lib/*",
                "!@/constants",
              ],
              allowTypeImports: true,
              message:
                "apps/obsidian/src/components/ui must not import values outside @/components/ui, @/lib, " +
                "and @/constants. Type-only imports are always fine. If a primitive needs " +
                "plugin state, take it as a prop; if it needs a helper, move the helper to " +
                "@/lib. Reaching into @/settings, @/aiParams, @/utils, or @/agentMode couples " +
                "a presentational component to the plugin runtime and makes it unrenderable " +
                "and untestable in isolation.",
            },
          ],
        },
      ],
    },
  },

  {
    files: ["dev/gallery/**/*.{ts,tsx}", ...inSource("**/*.stories.{ts,tsx}")],
    ignores: ["dev/gallery/**/*.test.{ts,tsx}"],
    rules: {
      "@typescript-eslint/no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              regex: "^\\.\\./",
              allowTypeImports: true,
              message:
                "Gallery runtime and stories may not bypass the production import fence " +
                "with parent-relative value imports. Use an allowed @/ path instead.",
            },
            {
              regex:
                "^@/(?!(?:(?:.*/)?ui/|components/modals/ReactModal$|" +
                "components/gallery-hosts\\.fixtures$|context$|lib/[^/]+$|" +
                "utils/react/mountPluginViewRoot$)).*",
              allowTypeImports: true,
              message:
                "The gallery may only import production values from UI primitives, " +
                "shared libraries, and its explicit Obsidian host/provider seams. " +
                "Type-only imports are always fine. If a component needs plugin state " +
                "to render, pass that state as story data instead of widening this boundary.",
            },
          ],
        },
      ],
    },
  },

  {
    files: ["**/*.test.{js,jsx,ts,tsx}", "jest.setup.js", "apps/obsidian/__mocks__/**"],
    languageOptions: {
      globals: {
        ...globals.jest,
        ...globals.node,
      },
    },
    rules: {
      "import/no-nodejs-modules": "off",
      "obsidianmd/no-nodejs-modules": "off",
      "obsidianmd/prefer-create-el": "off",
      "eslint-comments/disable-enable-pair": "off",
      "eslint-comments/no-restricted-disable": "off",
      "eslint-comments/require-description": "off",
      "no-restricted-globals": "off",
      "@typescript-eslint/no-unsafe-member-access": "off",
      "boundaries/dependencies": "off",
      "no-restricted-imports": "off",
    },
  },

  {
    files: ["**/*.test.{ts,tsx}"],
    rules: {
      "@typescript-eslint/no-unsafe-assignment": "error",
    },
  },

  {
    files: [
      "*.{js,mjs,cjs}",
      "scripts/**",
      "dev/gallery/esbuild.config.mjs",
      "apps/obsidian/*.{js,mjs,cjs}",
      "version-bump.mjs",
      "jest.config.js",
      "tailwind.config.js",
    ],
    languageOptions: {
      globals: {
        ...globals.node,
      },
    },
    rules: {
      "import/no-nodejs-modules": "off",
      "obsidianmd/no-nodejs-modules": "off",
      "eslint-comments/disable-enable-pair": "off",
      "eslint-comments/no-restricted-disable": "off",
      "eslint-comments/require-description": "off",
      "obsidianmd/rule-custom-message": "off",
    },
  },

  {
    files: [
      "**/*.cjs",
      "scripts/patchRendererUnsafeUnref.js",
      "scripts/bundleSizeGuard.js",
      "scripts/bundleSizeGuard.test.js",
      "scripts/architecture.js",
      "scripts/architecture.test.js",
      "scripts/workspacePackages.test.js",
      "scripts/testing/lintWithRepoConfig.js",
    ],
    rules: {
      "@typescript-eslint/no-require-imports": "off",
    },
  },

  {
    files: inSource("**/*.{ts,tsx,js,jsx}"),
    plugins: { boundaries },
    settings: {
      "import/resolver": {
        typescript: { project: "./tsconfig.json" },
        node: true,
      },
      "boundaries/include": inSource("**/*"),
      "boundaries/elements": architecture.elements,
      "boundaries/dependency-nodes": ["import", "dynamic-import", "export"],
    },
    rules: {
      "boundaries/dependencies": ["error", { default: "disallow", rules: architecture.rules }],
      "boundaries/no-unknown-files": "error",
      "eslint-comments/no-restricted-disable": [
        "error",
        ...OBSIDIANMD_RESTRICTED_DISABLES,
        ...architecture.undisableableRules,
      ],
      "eslint-comments/no-use": [
        "error",
        {
          allow: [
            "eslint-disable",
            "eslint-disable-line",
            "eslint-disable-next-line",
            "eslint-enable",
          ],
        },
      ],
    },
  },

  ...architecture.clientAccessConfigs.map((config) => ({
    ...config,
    plugins: { copilot: copilotLintPlugin },
  })),

  {
    files: ["**/*.test.{js,jsx,ts,tsx}", "jest.setup.js", "apps/obsidian/__mocks__/**"],
    rules: {
      "boundaries/dependencies": "off",
      "eslint-comments/no-restricted-disable": ["error", ...architecture.undisableableRules],
    },
  },

  {
    files: inSource("**/*.{ts,tsx}"),
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "@agentclientprotocol/sdk",
              message:
                "ACP wire types are confined to apps/obsidian/src/agentMode/acp/. session/, sdk/, ui/, backends/, and skills/ should depend on the session-domain types in @/agentMode/session/types instead. See apps/obsidian/src/agentMode/AGENTS.md.",
            },
          ],
          patterns: [
            {
              group: ["@/modelManagement/*"],
              message:
                "Import from @/modelManagement (the barrel) only. Deep imports of @/modelManagement/types/* are not allowed from outside the module. See apps/obsidian/src/modelManagement/AGENTS.md.",
            },
          ],
        },
      ],
    },
  },
  {
    files: ["apps/obsidian/src/agentMode/acp/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": "off",
    },
  },
  {
    files: ["apps/obsidian/src/modelManagement/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": "off",
    },
  },

  {
    files: ["**/*.ts", "**/*.tsx"],
    languageOptions: {
      parserOptions: {
        project: "./tsconfig.json",
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      "@typescript-eslint/no-empty-function": "off",
      "@typescript-eslint/ban-ts-comment": "off",
      "@typescript-eslint/no-unused-vars": ["error", { args: "none" }],
      "@typescript-eslint/no-misused-promises": "error",
      "@typescript-eslint/no-floating-promises": "error",
      "@typescript-eslint/no-unsafe-return": "error",
      "@typescript-eslint/unbound-method": "error",
      ...OBSIDIANMD_RATCHET,
      "no-undef": "off",
    },
  },

  {
    files: [
      "apps/obsidian/src/agentMode/**/*.test.{ts,tsx}",
      "apps/obsidian/src/projects/{ui,hooks}/**/*.test.{ts,tsx}",
    ],
    rules: {
      "@typescript-eslint/no-unsafe-assignment": "off",
      "@typescript-eslint/no-unsafe-argument": "off",
      "@typescript-eslint/no-unsafe-return": "off",
    },
  },

  {
    ignores: ["**/*.ts", "**/*.tsx"],
    rules: {
      "@typescript-eslint/no-deprecated": "off",
      "obsidianmd/no-plugin-as-component": "off",
    },
  },

  {
    files: ["package.json"],
    rules: {
      "depend/ban-dependencies": [
        "error",
        {
          presets: ["native", "microutilities", "preferred"],
        },
      ],
    },
  },

  {
    files: ["**/*.test.{ts,tsx}"],
    rules: {
      "@typescript-eslint/unbound-method": "off",
    },
  },

  {
    files: ["**/*.test.{ts,tsx}"],
    rules: {
      "obsidianmd/prefer-create-el": "off",
      "obsidianmd/no-nodejs-modules": "off",
    },
  },
];
