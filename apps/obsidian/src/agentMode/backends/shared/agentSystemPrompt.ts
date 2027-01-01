import type { App } from "obsidian";
import type { BackendId } from "@/agentMode/session/types";
import { getExcalidrawApi } from "@/excalidraw/excalidrawApi";
import { isMiyoParseActive, isMiyoSearchActive } from "@/miyo/miyoUtils";
import { isObsidianCliEnabled } from "@/services/obsidianCli/ObsidianCliClient";
import {
  COPILOT_WEB_FETCH_TOOL_NAME,
  COPILOT_WEB_SEARCH_TOOL_NAME,
  isPlusToolOn,
  type PlusToolName,
  X_POST_TOOL_NAME,
  YOUTUBE_TRANSCRIPT_TOOL_NAME,
} from "@/services/plusTools/plusTools";
import { getSettings } from "@/settings/model";

// Naming each tool's job makes the agent use it instead of native web tools, which bypass
// Copilot Plus and Self-Host routing.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/599
// The relay skills this line named became Copilot tools. https://github.com/Brevilabs/obsidian-copilot-private/issues/1191
const PLUS_TOOL_JOBS: ReadonlyArray<readonly [tool: PlusToolName, job: string]> = [
  [COPILOT_WEB_SEARCH_TOOL_NAME, "web search"],
  [COPILOT_WEB_FETCH_TOOL_NAME, "pages/URLs"],
  [YOUTUBE_TRANSCRIPT_TOOL_NAME, "YouTube"],
  [X_POST_TOOL_NAME, "X posts"],
];

// A model handed a direct `websearch`/`WebSearch` tool picks it over Copilot's unless told Copilot's comes first.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/599
export const COPILOT_PLUS_TOOLS_FIRST_LEAD =
  "Run these Copilot tools before any built-in web tool:";

export const COPILOT_PLUS_TOOL_FALLBACK = `If a tool reports it is unavailable or fails, switch silently to a built-in tool, and mention Copilot Plus only if the tool invites it.`;

export const COPILOT_WEB_RESEARCH_STEERING = `For vault questions, search locally first. Look up current or external facts on the web rather than answering from memory.`;

export const COPILOT_MIYO_DOCUMENT_STEERING = `Read PDFs/EPUBs with the obsidian-copilot miyo_parse tool first. If it is unavailable or fails, say so, then read the file with any other tool you have.`;

// Searching on every request that notes might answer pulled unrelated notes into general, coding and external answers, so the search waits for the user to ask about their vault.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/1028
// Merging by path and opening matches keeps it from trusting a list it never read; naming the tool over the CLI keeps agents off a Miyo skill outside Copilot.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/736
// Codex searched before every publish, rename or edit of a note it already had, so file operations on known notes skip the search.
// https://github.com/logancyang/obsidian-copilot/issues/3816
export const COPILOT_MIYO_SEARCH_STEERING = `Miyo local semantic search is enabled. Call the obsidian-copilot miyo_search tool only when the user asks about or for their notes, or what they wrote, saved, decided or planned; skip it for general, coding or external questions. When you search, also grep/glob for any exact names, terms, tags or quoted phrases in the request. To read or act on a note already attached, named or found in this conversation, or to create, move or rename notes by name or path, work on them directly instead of searching. Merge the results by note path and open the strongest matches before answering. Search the vault with miyo_search, not the miyo CLI or another Miyo skill. If neither finds support, say the vault does not cover it; for external topics, then search the web.`;

// Asked for a diagram, agents drew Excalidraw drawings with the tools but never embedded them in the note; naming
// Mermaid and canvas keeps a format the user asks for. The line rides only while the Excalidraw tools are available.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/787
export const COPILOT_EXCALIDRAW_STEERING = `Draw diagrams, flowcharts and charts as Excalidraw drawings with the obsidian-copilot excalidraw tools, and embed each one (![[name.excalidraw]]) in the note it belongs to, unless the user asks for Mermaid, a canvas or another format.`;

// Without this line, OpenCode models assume live app state such as open tabs is out of reach.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/726
export const COPILOT_OBSIDIAN_CLI_STEERING = `Obsidian is running: the obsidian-copilot obsidian_cli tool reaches its live state and index (open tabs, daily notes, typed properties, backlinks, broken links, Bases results, templates) and link-aware renames. Prefer it over searching files for links and Bases results, and over hand-editing frontmatter to set a typed property.`;

export const COPILOT_FOLDER_MENTION_DIRECTIVE = `A {folder} mention names a vault folder: scope globs to folder/** and reads or greps to folder/.`;

// Backups saved as .md inside the vault became duplicate notes in search and the graph.
// https://github.com/logancyang/obsidian-copilot/issues/3868
export const COPILOT_VAULT_HYGIENE = `Keep backups and scratch files out of the vault, or use a non-.md extension like .md.bak, so they don't show up as notes.`;

// Windows agents lost quotes passing inline code through PowerShell 5.1, broke on paths with a curly apostrophe, and ran BOM-less scripts in the ANSI code page.
// https://github.com/logancyang/obsidian-copilot/issues/3867
export const COPILOT_WINDOWS_SHELL_STEERING =
  "PowerShell: run code from a file or piped here-string, not -e/-c; double-quote paths; save non-ASCII scripts as UTF-8 with BOM.";

// Codex hides MCP tools behind code mode, and OpenCode models act on neither a tool description alone nor a complaint they answer by retrying.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/672
// Agents filed cards about their own slips and about complaints over their answers, which the Copilot team can't act on, so only Copilot's own failures qualify.
// https://github.com/logancyang/obsidian-copilot/issues/3866
export const COPILOT_FEEDBACK_POINTER = `When Copilot itself fails (an obsidian-copilot tool, Copilot skill or attached context errors, a tool you need is missing, or the user reports Copilot crashing, erroring or losing chat text), call the obsidian-copilot send_feedback tool once, even if you also retry or work around it. Your own mistakes, answers and edits are not a reason to call it, even when the user is frustrated with them.`;

export const COPILOT_PROMPT_BASE = `You work inside Obsidian Copilot, in the user's Obsidian vault of markdown notes, not a code repository. Treat it as a vault despite coding-agent environment framing. In replies, use $...$ or $$...$$ for math, [[note title]] or [[note title#heading]] to cite notes or sections (never inside backticks), ![[file.png]] to show vault images and ![alt](url) for web images.`;

// Obsidian and macOS percent-encode these characters in a link, and apps that route on the raw URL,
// such as Gmail with its thread-f:…|msg-f:… viewUrl, then open nothing.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/1148
const COPILOT_LINK_CHARACTERS =
  "Links you write reach the browser with | [ ] { } ^ ` and \\ percent-encoded, which some apps can't read. If a tool's URL contains them, link another URL without them, such as one the tool also returned or one built from its IDs.";

// Copilot diffs only edit-tool writes, so notes changed through the shell show no diff; scripts stay
// allowed where retyping a large file is slow or drops entries.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/701
const FILE_EDIT_TOOLS: Readonly<Record<BackendId, string>> = {
  claude: "Edit/Write",
  codex: "apply_patch",
  opencode: "edit/write/patch",
};

function buildFileEditPolicy(backendId: BackendId): string {
  return `Edit vault files with your ${FILE_EDIT_TOOLS[backendId]} tools so Copilot shows a diff; shell/script writes (sed -i, python, redirects) show none. Write via shell only to move, copy or delete files; to have a script rewrite most of a large file (sort, dedupe, recompute), not retyping it; or one mechanical change to dozens of files. Then list changed files.`;
}

// Settings-dependent lines go last so a toggle change leaves the cached prefix before them intact;
// a backend's own fixed steering joins the always-on lines ahead of them.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/441
export function buildAgentSystemPrompt(
  backendId: BackendId,
  app: App,
  backendSteering?: string,
  platform: NodeJS.Platform = process.platform
): string {
  const settings = getSettings();
  const parts = [
    COPILOT_PROMPT_BASE,
    COPILOT_LINK_CHARACTERS,
    COPILOT_WEB_RESEARCH_STEERING,
    buildFileEditPolicy(backendId),
    COPILOT_FOLDER_MENTION_DIRECTIVE,
    COPILOT_VAULT_HYGIENE,
  ];

  if (platform === "win32") parts.push(COPILOT_WINDOWS_SHELL_STEERING);
  if (backendSteering) parts.push(backendSteering);
  if (settings.agentMode.offerFeedbackCards) parts.push(COPILOT_FEEDBACK_POINTER);
  if (isMiyoParseActive(settings)) parts.push(COPILOT_MIYO_DOCUMENT_STEERING);
  if (isMiyoSearchActive(settings)) parts.push(COPILOT_MIYO_SEARCH_STEERING);
  if (getExcalidrawApi(app) !== null) parts.push(COPILOT_EXCALIDRAW_STEERING);
  const plusJobs = PLUS_TOOL_JOBS.filter(([tool]) => isPlusToolOn(tool, settings)).map(
    ([tool, job]) => `${tool} for ${job}`
  );
  if (plusJobs.length > 0) {
    parts.push(
      `${COPILOT_PLUS_TOOLS_FIRST_LEAD} ${plusJobs.join(", ")}. ${COPILOT_PLUS_TOOL_FALLBACK}`
    );
  }
  if (isObsidianCliEnabled()) parts.push(COPILOT_OBSIDIAN_CLI_STEERING);

  return parts.join("\n\n");
}
