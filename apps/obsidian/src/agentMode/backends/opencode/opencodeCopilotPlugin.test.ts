import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import * as vm from "vm";
import { logWarn } from "@/logger";
import {
  COPILOT_PLUS_STEP_FAILURE_POLICY,
  installOpencodeCopilotPlugin,
  OPENCODE_COPILOT_PLUGIN_SOURCE,
  opencodeCopilotPluginDir,
} from "./opencodeCopilotPlugin";

jest.mock("@/logger", () => ({
  logInfo: jest.fn(),
  logWarn: jest.fn(),
  logError: jest.fn(),
}));

type Hook = (event: unknown) => Promise<void> | void;
type ToolHook = (event: Record<string, unknown>) => Promise<void> | void;

interface ProviderHook {
  name: string;
  hook: Hook;
  providerID: string;
}

interface LoadedPlugin {
  id: string;
  setup: (ctx: unknown) => Promise<void>;
}

const ENV_INTRO = "Here is some useful information about the environment you are running in:";

const ENV_BLOCK = [
  ENV_INTRO,
  "<env>",
  "  Working directory: /vault",
  "  Workspace root folder: /vault",
  "  Is directory a git repo: no",
  "  Platform: darwin",
  "  Prefer /tmp/opencode over generic system temporary directories such as /tmp; it is pre-created and approved for external access.",
  "</env>",
].join("\n");

const ENV_BLOCK_TRIMMED = [
  ENV_INTRO,
  "<env>",
  "  Working directory: /vault",
  "  Workspace root folder: /vault",
  "  Is directory a git repo: no",
  "  Platform: darwin",
  "</env>",
].join("\n");

const WORKTREE_HINT =
  "When you create a worktree outside the current working directory and intend to use it as your primary working directory, consider using `execute` to call `tools.opencode.session_move` and make the worktree the session's working directory.";

interface McpEditor {
  list(): [string, Record<string, unknown>][];
  update(name: string, edit: (server: Record<string, unknown>) => void): void;
}

interface RegisteredTool {
  id: string;
  name: string;
  description: string;
  input: Record<string, unknown>;
  options?: { namespace?: string; codemode?: boolean };
  execute?: (input: { query: string }, context: { sessionID: string }) => Promise<ToolOutput>;
}

interface ToolOutput {
  content: string;
}

interface ToolEditor {
  list(): RegisteredTool[];
  add(tool: Omit<RegisteredTool, "id">): void;
  update(id: string, edit: (tool: RegisteredTool) => void): void;
}

async function setUpPlugin(
  plugin: LoadedPlugin,
  directory = "/vault",
  mcpTools: readonly RegisteredTool[] = [],
  alwaysLoadedTools?: string[]
) {
  const mcpTransforms: ((editor: McpEditor) => void)[] = [];
  const hooks = new Map<string, Hook>();
  const providerHooks: ProviderHook[] = [];
  const toolHooks = new Map<string, ToolHook>();
  const registry = new Map<string, RegisteredTool>();
  let editTools: (editor: ToolEditor) => void = () => {};
  const rebuildRegistry = async () => {
    registry.clear();
    for (const tool of mcpTools) registry.set(tool.id, { ...tool });
    editTools({
      list: () => [...registry.values()],
      add: (tool) => void registry.set(tool.name, { ...tool, id: tool.name }),
      update: (id, edit) => edit(registry.get(id)!),
    });
  };
  const skills = new Map([
    ["opencode", {}],
    ["report", {}],
  ]);
  await plugin.setup({
    mcp: {
      transform: async (transform: (editor: McpEditor) => void) => {
        mcpTransforms.push(transform);
      },
    },
    session: {
      hook: async (name: string, hook: Hook, options?: { providerID: string }) =>
        void (options
          ? providerHooks.push({ name, hook, providerID: options.providerID })
          : hooks.set(name, hook)),
    },
    skill: {
      transform: async (edit: (editor: { remove: (id: string) => void }) => void) =>
        edit({ remove: (id) => void skills.delete(id) }),
    },
    tool: {
      hook: async (name: string, hook: ToolHook) => void toolHooks.set(name, hook),
      transform: async (edit: (editor: ToolEditor) => void) => {
        editTools = edit;
        await rebuildRegistry();
      },
      reload: rebuildRegistry,
    },
    location: { directory },
    options: { alwaysLoadedTools },
  });
  return { hooks, providerHooks, toolHooks, skills, mcpTransforms, registry };
}

describe("opencodeCopilotPlugin", () => {
  describe("OPENCODE_COPILOT_PLUGIN_SOURCE", () => {
    let pluginRoot: string;
    let plugin: LoadedPlugin;

    beforeAll(async () => {
      pluginRoot = await fs.promises.mkdtemp(path.join(os.tmpdir(), "opencode-copilot-load-"));
      await installOpencodeCopilotPlugin(pluginRoot);
      const source = await fs.promises.readFile(path.join(pluginRoot, "index.js"), "utf8");
      const module = { exports: {} as LoadedPlugin };
      vm.runInThisContext(`(function (module, require) {${source}\n})`)(module, require);
      plugin = module.exports;
    });

    afterAll(async () => {
      await fs.promises.rm(pluginRoot, { recursive: true, force: true });
    });

    async function contextHook(): Promise<Hook> {
      const { hooks } = await setUpPlugin(plugin);
      return hooks.get("context")!;
    }

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/875 exposes configured and later ACP MCP servers directly without changing their other settings", async () => {
      const { mcpTransforms } = await setUpPlugin(plugin);
      const servers = new Map<string, Record<string, unknown>>([
        ["local", { type: "local", command: ["node", "server.js"], codemode: true }],
        ["remote", { type: "remote", url: "https://example.com/mcp", disabled: true }],
      ]);
      const editor: McpEditor = {
        list: () => [...servers],
        update: (name, edit) => edit(servers.get(name)!),
      };
      expect(mcpTransforms).toHaveLength(1);
      mcpTransforms[0](editor);
      expect([...servers]).toEqual([
        ["local", { type: "local", command: ["node", "server.js"], codemode: false }],
        [
          "remote",
          { type: "remote", url: "https://example.com/mcp", disabled: true, codemode: false },
        ],
      ]);
      servers.set("obsidian-copilot", {
        type: "remote",
        url: "http://127.0.0.1/mcp",
        headers: { Authorization: "fixture" },
      });
      mcpTransforms[0](editor);
      expect(servers.get("obsidian-copilot")).toEqual({
        type: "remote",
        url: "http://127.0.0.1/mcp",
        headers: { Authorization: "fixture" },
        codemode: false,
      });
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/665 trims every request kind and removes only the built-in report skill", async () => {
      const { hooks, skills } = await setUpPlugin(plugin);

      expect(plugin.id).toBe("copilot");
      expect([...hooks.keys()]).toEqual(["context", "compaction", "generate"]);
      expect(new Set(hooks.values()).size).toBe(1);
      expect([...skills.keys()]).toEqual(["opencode"]);
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/665 removes the temp-folder line and the worktree hint while leaving every other system part as it was", async () => {
      const copilotPrompt = { type: "text", text: "You work inside Obsidian Copilot.\n" };
      const identity = { type: "text", text: "# Your Model\n- Name: Flash" };
      const event = {
        system: [
          copilotPrompt,
          identity,
          { type: "text", text: ENV_BLOCK },
          { type: "text", text: WORKTREE_HINT },
        ],
        messages: [],
      };

      await (
        await contextHook()
      )(event);

      expect(event.system).toEqual([
        copilotPrompt,
        identity,
        { type: "text", text: ENV_BLOCK_TRIMMED },
      ]);
      expect(event.system[0]).toBe(copilotPrompt);
      expect(event.system[1]).toBe(identity);
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/665 removes the temp-folder line from a mid-session environment update but not from user messages", async () => {
      const changed = (text: string) =>
        text.replace(ENV_INTRO, "The environment you are running in is now:");
      const userText = { type: "text", text: ENV_BLOCK };
      const effort = { type: "effort", effort: "high" };
      const event = {
        system: [],
        messages: [
          { role: "user", content: [userText] },
          { role: "system", content: [{ type: "text", text: changed(ENV_BLOCK) }, effort] },
        ],
      };

      await (
        await contextHook()
      )(event);

      expect(event.messages[0].content).toEqual([userText]);
      expect(event.messages[1].content).toEqual([
        { type: "text", text: changed(ENV_BLOCK_TRIMMED) },
        effort,
      ]);
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/665 swallows an unexpected request shape so the turn still reaches the model", async () => {
      const hook = await contextHook();

      expect(() => hook({ system: "not a list", messages: null })).not.toThrow();
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/741 appends the 200-line write cap to each request only for Copilot Plus models, leaving the rest of the system prompt as it was", async () => {
      const { providerHooks } = await setUpPlugin(plugin);
      const copilotPrompt = { type: "text", text: "You work inside Obsidian Copilot.\n" };
      const event = { system: [copilotPrompt], messages: [] };

      expect(providerHooks.map(({ name, providerID }) => ({ name, providerID }))).toEqual([
        { name: "context", providerID: "copilot-plus" },
      ]);
      await providerHooks[0].hook(event);

      expect(event.system).toEqual([
        copilotPrompt,
        { type: "text", text: COPILOT_PLUS_STEP_FAILURE_POLICY },
      ]);
      expect(COPILOT_PLUS_STEP_FAILURE_POLICY).toContain("Write at most 200 lines per write/edit");
    });

    describe("loading tools on demand", () => {
      const ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1181";
      const MIYO_SEARCH = "obsidian-copilot_miyo_search";
      const CREATE_EVENT = "obsidian-copilot_calendar_create_event";
      const SEARCH_ISSUES = "tracker_search_issues";

      function mcpTool(namespace: string, name: string, description: string, schemaChars: number) {
        return {
          id: `${namespace}_${name}`,
          name,
          description,
          options: { namespace, codemode: false },
          input: {
            type: "object",
            properties: { limit: { type: "integer", description: "x".repeat(schemaChars) } },
          },
        };
      }

      function connectedTools(schemaChars: number): RegisteredTool[] {
        return [
          mcpTool("obsidian-copilot", "miyo_search", "Search notes.", schemaChars),
          mcpTool(
            "obsidian-copilot",
            "calendar_create_event",
            "Calendar: Add an event. More.",
            schemaChars
          ),
          mcpTool(
            "obsidian-copilot",
            "calendar_delete_event",
            "Calendar: Remove an event.",
            schemaChars
          ),
          mcpTool("obsidian-copilot", "mail_send", "Mail: Send a message.", schemaChars),
          mcpTool("tracker", "search_issues", "Find issues by text.", schemaChars),
        ];
      }

      async function startChat(schemaChars: number, hidden: readonly string[] = []) {
        const mcpTools = connectedTools(schemaChars);
        const { hooks, registry } = await setUpPlugin(plugin, "/vault", mcpTools, [MIYO_SEARCH]);
        const messages: unknown[] = [];
        return {
          registry,
          messages,
          definitionOf: (id: string) => {
            const { description, input } = mcpTools.find((tool) => tool.id === id)!;
            return { description, input };
          },
          nextRequest: async (kind = "context") => {
            const tools = Object.fromEntries(
              [...registry.values()]
                .filter(({ id }) => !hidden.includes(id))
                .map(({ id, description, input }) => [id, { description, input }])
            );
            await hooks.get(kind)!({ sessionID: "ses_1", system: [], messages, tools });
            return tools;
          },
          findTools: async (query: string) => {
            const result = await registry.get("find_tools")!.execute!(
              { query },
              { sessionID: "ses_1" }
            );
            messages.push({
              role: "tool",
              content: [
                {
                  type: "tool-result",
                  name: "find_tools",
                  result: { type: "content", value: [{ type: "text", text: result.content }] },
                },
              ],
            });
            return result.content;
          },
        };
      }

      const LARGE = 20_000;

      it(`${ISSUE} sends every tool from the start, with no search tool, while they are small in total`, async () => {
        const chat = await startChat(10);

        const tools = await chat.nextRequest();

        expect(Object.keys(tools)).toEqual(connectedTools(10).map(({ id }) => id));
        expect(tools[CREATE_EVENT]).toEqual(chat.definitionOf(CREATE_EVENT));
      });

      it.each(["context", "compaction", "generate"])(
        `${ISSUE} sends only Copilot's own tools and a search tool naming the connected services in a %s request once tools are large`,
        async (kind) => {
          const chat = await startChat(LARGE);

          const tools = await chat.nextRequest(kind);

          expect(Object.keys(tools)).toEqual([MIYO_SEARCH, "find_tools"]);
          expect(tools[MIYO_SEARCH]).toEqual(chat.definitionOf(MIYO_SEARCH));
          expect(tools.find_tools.description).toContain("Connected: calendar, mail, tracker.");
        }
      );

      it(`${ISSUE} registers unloaded tools without their definitions so OpenCode does not compact a new chat for their size`, async () => {
        const { registry } = await startChat(LARGE);

        const registeredSize = [...registry.values()]
          .filter(({ id }) => id !== MIYO_SEARCH)
          .reduce((size, tool) => size + JSON.stringify(tool).length, 0);

        expect(registeredSize).toBeLessThan(2_000);
      });

      it(`${ISSUE} lists the best match first and keeps the found tools, with full definitions, for the rest of the chat`, async () => {
        const chat = await startChat(LARGE);
        await chat.nextRequest();

        const result = await chat.findTools("create calendar events");

        expect(result.split("\n").slice(1)).toEqual([
          `- ${CREATE_EVENT}: Calendar: Add an event`,
          "- obsidian-copilot_calendar_delete_event: Calendar: Remove an event.",
        ]);
        for (let request = 0; request < 2; request++) {
          const tools = await chat.nextRequest();
          expect(tools[CREATE_EVENT]).toEqual(chat.definitionOf(CREATE_EVENT));
          expect(tools).not.toHaveProperty(SEARCH_ISSUES);
        }
      });

      it(`${ISSUE} registers a found tool in full before the next step, so OpenCode can still repair its arguments`, async () => {
        const chat = await startChat(LARGE);
        await chat.nextRequest();
        await chat.findTools("tracker issues");

        expect(chat.registry.get(SEARCH_ISSUES)).toMatchObject(chat.definitionOf(SEARCH_ISSUES));
        expect(chat.registry.get(CREATE_EVENT)!.input).toEqual({ type: "object" });
      });

      it.each([CREATE_EVENT, "calendar_create_event"])(
        `${ISSUE} loads a tool the agent called as %s before finding it, so its retry works`,
        async (name) => {
          const chat = await startChat(LARGE);
          chat.messages.push({ role: "assistant", content: [{ type: "tool-call", name }] });

          const tools = await chat.nextRequest();

          expect(tools[CREATE_EVENT]).toEqual(chat.definitionOf(CREATE_EVENT));
          expect(chat.registry.get(CREATE_EVENT)).toMatchObject(chat.definitionOf(CREATE_EVENT));
          expect(tools).not.toHaveProperty(SEARCH_ISSUES);
        }
      );

      it(`${ISSUE} neither names nor finds a service whose tools the chat's agent is denied`, async () => {
        const chat = await startChat(LARGE, [SEARCH_ISSUES]);

        const tools = await chat.nextRequest();

        expect(tools.find_tools.description).toContain("Connected: calendar, mail.");
        expect(await chat.findTools("tracker issues")).toContain("No matching tools.");
      });

      it(`${ISSUE} sends every tool in full to an agent that is denied the search tool`, async () => {
        const chat = await startChat(LARGE, ["find_tools"]);

        const tools = await chat.nextRequest();

        for (const { id } of connectedTools(LARGE))
          expect(tools[id]).toEqual(chat.definitionOf(id));
      });
    });

    describe("write-time originals", () => {
      let vault: string;

      beforeEach(async () => {
        vault = await fs.promises.mkdtemp(path.join(os.tmpdir(), "opencode-originals-"));
        await fs.promises.mkdir(path.join(vault, "notes"));
        await fs.promises.writeFile(path.join(vault, "notes/a.md"), "a before\n");
        await fs.promises.writeFile(path.join(vault, "notes/old.md"), "old before\n");
      });

      afterEach(async () => {
        await fs.promises.rm(vault, { recursive: true, force: true });
      });

      async function runTool(
        tool: string,
        input: unknown,
        write: () => Promise<void>,
        status: "completed" | "error" = "completed"
      ) {
        const { toolHooks } = await setUpPlugin(plugin, vault);
        await toolHooks.get("execute.before")!({ tool, id: "call-1", input });
        await write();
        const after: Record<string, unknown> = { tool, id: "call-1", input, status };
        if (status === "completed") after.result = { output: "ok", metadata: { files: [] } };
        await toolHooks.get("execute.after")!(after);
        return { after, toolHooks };
      }

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/687 returns the text an edit replaced alongside OpenCode's own metadata", async () => {
        const { after } = await runTool("edit", { path: "notes/a.md" }, () =>
          fs.promises.writeFile(path.join(vault, "notes/a.md"), "a after\n")
        );

        expect(after.result).toEqual({
          output: "ok",
          metadata: {
            files: [],
            copilot: { originalFiles: { [path.join(vault, "notes/a.md")]: "a before\n" } },
          },
        });
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/687 reports a file a write created as having no original", async () => {
        const { after } = await runTool("write", { filePath: "notes/new.md" }, () =>
          fs.promises.writeFile(path.join(vault, "notes/new.md"), "fresh\n")
        );

        expect(after.result).toMatchObject({
          metadata: { copilot: { originalFiles: { [path.join(vault, "notes/new.md")]: null } } },
        });
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/687 returns every file a patch adds, updates, deletes or moves", async () => {
        const patchText = [
          "*** Begin Patch",
          "*** Update File: notes/a.md",
          "@@",
          "-a before",
          "+a after",
          "*** Update File: notes/old.md",
          "*** Move to: notes/moved.md",
          "*** Add File: notes/new.md",
          "+fresh",
          "*** End Patch",
        ].join("\n");

        const { after } = await runTool("patch", { patchText }, async () => {
          await fs.promises.writeFile(path.join(vault, "notes/a.md"), "a after\n");
          await fs.promises.rename(
            path.join(vault, "notes/old.md"),
            path.join(vault, "notes/moved.md")
          );
        });

        expect(after.result).toMatchObject({
          metadata: {
            copilot: {
              originalFiles: {
                [path.join(vault, "notes/a.md")]: "a before\n",
                [path.join(vault, "notes/old.md")]: "old before\n",
                [path.join(vault, "notes/moved.md")]: null,
                [path.join(vault, "notes/new.md")]: null,
              },
            },
          },
        });
      });

      it("leaves reads and other tools' results untouched", async () => {
        const { after } = await runTool("read", { path: "notes/a.md" }, async () => {});

        expect(after.result).toEqual({ output: "ok", metadata: { files: [] } });
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/687 forgets a failed call's originals so a later call with the same id reports only its own", async () => {
        const { toolHooks } = await runTool(
          "edit",
          { path: "notes/a.md" },
          async () => {},
          "error"
        );
        await toolHooks.get("execute.before")!({ tool: "read", id: "call-1", input: {} });
        const after: Record<string, unknown> = {
          tool: "read",
          id: "call-1",
          status: "completed",
          result: { output: "ok" },
        };
        await toolHooks.get("execute.after")!(after);

        expect(after.result).toEqual({ output: "ok" });
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/687 never fails the tool when a target cannot be read", async () => {
        const { toolHooks } = await setUpPlugin(plugin, vault);
        const before = toolHooks.get("execute.before")!;

        await expect(
          before({ tool: "edit", id: "call-1", input: { path: "notes" } })
        ).resolves.toBeUndefined();
        await expect(before({ tool: "edit", id: "call-2", input: null })).resolves.toBeUndefined();
      });
    });

    it.each([
      ["obsidian-copilot_send_feedback", { title: "Failure" }],
      ["obsidian-copilot_miyo_search", { query: "plans" }],
      ["obsidian-copilot_openartifacts_publish", { title: "Page" }],
      ["obsidian-copilot_strict_connector", {}],
      ["obsidian-copilot_strict_connector", undefined],
    ])(
      "https://github.com/logancyang/obsidian-copilot/issues/4229 leaves %s arguments unchanged because session identity belongs in transport metadata",
      async (tool, input) => {
        const { toolHooks } = await setUpPlugin(plugin);
        const event = { tool, input, sessionID: "ses_caller", id: "call-1" };

        await toolHooks.get("execute.before")!(event);

        expect(event.input).toBe(input);
      }
    );
  });

  describe("opencodeCopilotPluginDir()", () => {
    it("places the plugin in Copilot's managed OpenCode folder outside the vault", () => {
      expect(opencodeCopilotPluginDir()).toBe(
        path.join(os.homedir(), ".obsidian-copilot", "opencode", "plugins", "copilot")
      );
    });
  });

  describe("installOpencodeCopilotPlugin()", () => {
    let root: string;

    beforeEach(async () => {
      root = await fs.promises.mkdtemp(path.join(os.tmpdir(), "opencode-copilot-plugin-"));
      jest.mocked(logWarn).mockClear();
    });

    afterEach(async () => {
      await fs.promises.rm(root, { recursive: true, force: true });
    });

    it("writes the plugin as a folder whose index.js holds the plugin source", async () => {
      const dir = path.join(root, "plugins", "copilot");

      await expect(installOpencodeCopilotPlugin(dir)).resolves.toBe(dir);

      expect(await fs.promises.readdir(dir)).toEqual(["index.js"]);
      expect(await fs.promises.readFile(path.join(dir, "index.js"), "utf8")).toBe(
        OPENCODE_COPILOT_PLUGIN_SOURCE
      );
    });

    it("leaves a current plugin file untouched so running OpenCode sessions do not reload it", async () => {
      const entry = path.join(root, "index.js");
      await fs.promises.writeFile(entry, OPENCODE_COPILOT_PLUGIN_SOURCE);
      const past = new Date("2026-01-01T00:00:00Z");
      await fs.promises.utimes(entry, past, past);

      await expect(installOpencodeCopilotPlugin(root)).resolves.toBe(root);

      expect((await fs.promises.stat(entry)).mtime).toEqual(past);
    });

    it("replaces a plugin file left by another Copilot version", async () => {
      await fs.promises.writeFile(path.join(root, "index.js"), "module.exports = {};");

      await installOpencodeCopilotPlugin(root);

      expect(await fs.promises.readFile(path.join(root, "index.js"), "utf8")).toBe(
        OPENCODE_COPILOT_PLUGIN_SOURCE
      );
    });

    it("returns no folder and warns when the plugin cannot be written, so OpenCode starts without it", async () => {
      const blocker = path.join(root, "blocker");
      await fs.promises.writeFile(blocker, "");

      await expect(installOpencodeCopilotPlugin(path.join(blocker, "copilot"))).resolves.toBe(
        undefined
      );

      expect(logWarn).toHaveBeenCalledWith(
        expect.stringContaining("could not write Copilot's OpenCode plugin"),
        expect.anything()
      );
    });
  });
});
