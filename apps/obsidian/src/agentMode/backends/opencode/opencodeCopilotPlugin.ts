import { COPILOT_MCP_SERVER_NAME } from "@/agentMode/session/copilotMcpServer";
import { logWarn } from "@/logger";
import { requireNodeModule } from "@/utils/desktopRuntime";
import { opencodeManagedDataDir } from "./OpencodeBinaryManager";
import { COPILOT_PLUS_OPENCODE_PROVIDER_ID } from "./opencodeModelResolve";

// A connector with 200 tools filled a chat's context before its first message, while a few connectors cost little and are worth having in view from the start.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/1181
const LOAD_ON_DEMAND_CHARS = 40_000;

// A Copilot Plus model's output cap cut off a skill's one huge write, and an agent stopped to ask after one blocked step instead of finishing the job; other agents and models keep their skills' write instructions. https://github.com/Brevilabs/obsidian-copilot-private/issues/739 https://github.com/Brevilabs/obsidian-copilot-private/issues/741
export const COPILOT_PLUS_STEP_FAILURE_POLICY = `Write at most 200 lines per write/edit, even if a skill says otherwise. If a step is cut off, blocked or fails, finish without asking: redo cut-off steps smaller; skip blocked content, noting it.`;

// OpenCode's coding-harness steering sent a user's draft to OpenCode's temp
// folder, outside the vault; its config cannot drop that text, but a plugin can.
// The plugin also drops the built-in `report` skill, because a skill deny rule
// would hide a user's own skill named `report` too.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/665
// It also reads each file an edit, write or patch is about to change and returns that text with
// the tool's result, because OpenCode names the file only milliseconds before writing it.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/687
// MCP tools need independent names and approvals instead of an execute wrapper. https://github.com/Brevilabs/obsidian-copilot-private/issues/875
// Past a size limit they load on demand: a chat gets the ones its searches found or its agent already called, read from the chat's own messages so a restored chat keeps them.
// OpenCode sizes a chat from its registered tools before any plugin sees the request, and compacted a chat on its first message, so a tool no chat has loaded is registered without its definition.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/1181
export const OPENCODE_COPILOT_PLUGIN_SOURCE = `"use strict";
const fs = require("fs");
const path = require("path");
const TEMP_DIR_LINE = /^[ \\t]*Prefer .+ over generic system temporary directories[^\\n]*\\n?/gm;
const WORKTREE_HINT = /When you create a worktree outside the current working directory[^\\n]*/g;

function trimParts(parts) {
  const kept = [];
  for (const part of parts) {
    if (part.type !== "text") {
      kept.push(part);
      continue;
    }
    const text = part.text.replace(TEMP_DIR_LINE, "").replace(WORKTREE_HINT, "");
    if (text === part.text) kept.push(part);
    else if (text.trim()) kept.push({ ...part, text });
  }
  parts.splice(0, parts.length, ...kept);
}

function trimRequest(event) {
  try {
    trimParts(event.system);
    for (const message of event.messages) {
      if (message.role === "system") trimParts(message.content);
    }
  } catch {}
}

const PATCH_FILE_HEADER = /^\\*\\*\\* (?:Add File|Delete File|Update File|Move to): (.+)$/;

function writeTargets(tool, input) {
  if (!input || typeof input !== "object") return [];
  if (tool === "edit" || tool === "write") {
    const file = typeof input.path === "string" ? input.path : input.filePath;
    return typeof file === "string" && file ? [file] : [];
  }
  if (tool !== "patch" || typeof input.patchText !== "string") return [];
  return input.patchText.split("\\n").flatMap((line) => {
    const header = PATCH_FILE_HEADER.exec(line.trim());
    return header && header[1].trim() ? [header[1].trim()] : [];
  });
}

async function readOriginal(file) {
  try {
    return await fs.promises.readFile(file, "utf8");
  } catch (error) {
    return error && error.code === "ENOENT" ? null : undefined;
  }
}

function captureOriginals(ctx) {
  const pending = new Map();
  return {
    before: async (event) => {
      try {
        const files = {};
        for (const file of writeTargets(event.tool, event.input)) {
          const absolute = path.resolve(ctx.location.directory, file);
          const text = await readOriginal(absolute);
          if (text !== undefined) files[absolute] = text;
        }
        if (Object.keys(files).length > 0) pending.set(event.id, files);
      } catch {}
    },
    after: (event) => {
      const files = pending.get(event.id);
      pending.delete(event.id);
      if (!files || event.status !== "completed") return;
      try {
        event.result.metadata = { ...event.result.metadata, copilot: { originalFiles: files } };
      } catch {}
    },
  };
}

function addPlusStepFailurePolicy(event) {
  event.system.push({ type: "text", text: ${JSON.stringify(COPILOT_PLUS_STEP_FAILURE_POLICY)} });
}

const FIND_TOOLS = "find_tools";
const MAX_FOUND = 15;

function wordsOf(text) {
  const words = text.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  return new Set(words.map((word) => word.replace(/ies$/, "y").replace(/s$/, "")));
}

function rankTools(tools, query) {
  const docs = tools.map((tool) => ({
    tool,
    name: wordsOf(tool.id),
    description: wordsOf(tool.description),
  }));
  const weigh = (doc, word) => (doc.name.has(word) ? 3 : doc.description.has(word) ? 1 : 0);
  const terms = [...wordsOf(query)].map((word) => {
    const matches = docs.filter((doc) => weigh(doc, word) > 0).length;
    return { word, rarity: Math.log(1 + docs.length / (1 + matches)) };
  });
  return docs
    .map((doc) => ({
      tool: doc.tool,
      score: terms.reduce((sum, { word, rarity }) => sum + weigh(doc, word) * rarity, 0),
    }))
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, MAX_FOUND)
    .map(({ tool }) => tool);
}

const foundLine = (name) => "- " + name + ":";

function loadOnDemand(ctx) {
  const alwaysLoaded = new Set(ctx.options?.alwaysLoadedTools);
  const inUse = new Set();
  const offeredBySession = new Map();
  let deferrable = new Map();

  async function registerInFull(ids) {
    const added = ids.filter((id) => !inUse.has(id));
    if (added.length === 0) return;
    for (const id of added) inUse.add(id);
    await ctx.tool.reload();
  }

  const findTools = {
    name: FIND_TOOLS,
    options: { codemode: false },
    description: "Load tools from the user's connected services.",
    input: {
      type: "object",
      properties: {
        query: { type: "string", description: "The service, action and subject, such as 'calendar create event'" },
      },
      required: ["query"],
    },
    execute: async ({ query }, { sessionID }) => {
      const offered = (offeredBySession.get(sessionID) ?? []).flatMap((id) => deferrable.get(id) ?? []);
      const found = rankTools(offered, query);
      await registerInFull(found.map(({ id }) => id));
      const lines = found.map(
        ({ id, description }) => foundLine(id) + " " + description.split(/\\.\\s|\\n/)[0]
      );
      return {
        content: lines.length > 0
          ? "These tools are now in your tool list. Call them directly by name, not through execute. Search again for anything missing:\\n" + lines.join("\\n")
          : "No matching tools. Try other words, such as the service name.",
      };
    },
  };

  function loadedIds(messages, offered) {
    const called = new Set();
    let found = "";
    for (const part of messages.flatMap((message) => message.content)) {
      if (part.type === "tool-call") called.add(part.name);
      if (part.type === "tool-result" && part.name === FIND_TOOLS) found += JSON.stringify(part.result);
    }
    return offered.filter((id) =>
      called.has(id) || called.has(deferrable.get(id).name) || found.includes(foundLine(id))
    );
  }

  return {
    register: (editor) => {
      deferrable = new Map();
      const tools = editor.list().filter(({ id, options }) =>
        options?.namespace && options.codemode === false && !alwaysLoaded.has(id)
      );
      const size = tools.reduce((sum, { description, input }) => sum + description.length + JSON.stringify(input).length, 0);
      if (size <= ${LOAD_ON_DEMAND_CHARS}) return;
      editor.add(findTools);
      for (const { id, name, options, description, input } of tools) {
        const service = options.namespace === ${JSON.stringify(COPILOT_MCP_SERVER_NAME)} ? name.split("_")[0] : options.namespace;
        deferrable.set(id, { id, name, service, description, input });
        if (inUse.has(id)) continue;
        editor.update(id, (tool) => {
          tool.description = "";
          tool.input = { type: "object" };
        });
      }
    },
    apply: async ({ sessionID, messages, tools }) => {
      const offered = Object.keys(tools).filter((id) => deferrable.has(id));
      if (offered.length === 0) return;
      offeredBySession.set(sessionID, offered);
      const loaded = tools[FIND_TOOLS] ? loadedIds(messages, offered) : offered;
      for (const id of offered) delete tools[id];
      for (const id of loaded) {
        const { description, input } = deferrable.get(id);
        tools[id] = { description, input: structuredClone(input) };
      }
      if (tools[FIND_TOOLS]) {
        const services = [...new Set(offered.map((id) => deferrable.get(id).service))].join(", ");
        tools[FIND_TOOLS].description = "Load tools from the user's connected services before using them. Connected: " + services + ". Whenever a request could involve data in these services, call this first, even if the user does not name the service. Matching tools are added to your tool list and called directly by name. The execute tool cannot reach them.";
      }
      await registerInFull(loaded);
    },
  };
}

module.exports = {
  id: "copilot",
  setup: async (ctx) => {
    await ctx.mcp.transform((editor) => {
      for (const [name] of editor.list()) {
        editor.update(name, (server) => { server.codemode = false; });
      }
    });
    const onDemand = loadOnDemand(ctx);
    await ctx.tool.transform(onDemand.register);
    const shapeRequest = async (event) => {
      trimRequest(event);
      try {
        await onDemand.apply(event);
      } catch {}
    };
    for (const hook of ["context", "compaction", "generate"]) {
      await ctx.session.hook(hook, shapeRequest);
    }
    await ctx.session.hook("context", addPlusStepFailurePolicy, {
      providerID: ${JSON.stringify(COPILOT_PLUS_OPENCODE_PROVIDER_ID)},
    });
    await ctx.skill.transform((skills) => skills.remove("report"));
    const originals = captureOriginals(ctx);
    await ctx.tool.hook("execute.before", async (event) => {
      await originals.before(event);
    });
    await ctx.tool.hook("execute.after", originals.after);
  },
};
`;

export function opencodeCopilotPluginDir(): string {
  const os = requireNodeModule<typeof import("node:os")>("os");
  const path = requireNodeModule<typeof import("node:path")>("path");
  return path.join(opencodeManagedDataDir(os.homedir()), "plugins", "copilot");
}

export async function installOpencodeCopilotPlugin(pluginDir: string): Promise<string | undefined> {
  const fs = requireNodeModule<typeof import("node:fs")>("fs").promises;
  const path = requireNodeModule<typeof import("node:path")>("path");
  const entry = path.join(pluginDir, "index.js");
  try {
    const current = await fs.readFile(entry, "utf8").catch(() => undefined);
    if (current === OPENCODE_COPILOT_PLUGIN_SOURCE) return pluginDir;
    await fs.mkdir(pluginDir, { recursive: true });
    const staged = `${entry}.${Date.now()}-${Math.random().toString(36).slice(2)}.tmp`;
    await fs.writeFile(staged, OPENCODE_COPILOT_PLUGIN_SOURCE);
    await fs.rename(staged, entry);
    return pluginDir;
  } catch (error) {
    logWarn(
      `[AgentMode] could not write Copilot's OpenCode plugin to ${pluginDir}; MCP tools may stay wrapped, OpenCode keeps its full prompt, and turn diffs lose write-time originals.`,
      error
    );
    return undefined;
  }
}
