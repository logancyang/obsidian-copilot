import { setCustomAgentsAccess } from "@/agents/testing/customAgentsAccess";
import { PROJECT_WORKSPACE_POLICY } from "@/projects/projectContextBlock";
import { getSettings, resetSettings, updateSetting, type CopilotSettings } from "@/settings/model";
import { isObsidianCliEnabled } from "@/services/obsidianCli/ObsidianCliClient";
import { setSelectedPromptTitle, updateCachedSystemPrompts } from "@/system-prompts/state";
import type { UserSystemPrompt } from "@/system-prompts/type";
import type { App } from "obsidian";
import {
  buildAgentSystemPrompt,
  COPILOT_EXCALIDRAW_STEERING,
  COPILOT_FOLDER_MENTION_DIRECTIVE,
  COPILOT_MIYO_DOCUMENT_STEERING,
  COPILOT_MIYO_SEARCH_STEERING,
  COPILOT_FEEDBACK_POINTER,
  COPILOT_OBSIDIAN_CLI_STEERING,
  COPILOT_PROMPT_BASE,
  COPILOT_PLUS_TOOL_FALLBACK,
  COPILOT_PLUS_TOOLS_FIRST_LEAD,
  COPILOT_VAULT_HYGIENE,
  COPILOT_WEB_RESEARCH_STEERING,
  COPILOT_WINDOWS_SHELL_STEERING,
} from "./agentSystemPrompt";

jest.mock("@/logger", () => ({
  logInfo: jest.fn(),
  logWarn: jest.fn(),
  logError: jest.fn(),
}));
jest.mock("@/services/obsidianCli/ObsidianCliClient", () => ({
  isObsidianCliEnabled: jest.fn(),
}));
jest.mock("@/entitlement");

const mockIsObsidianCliEnabled = jest.mocked(isObsidianCliEnabled);

function makePrompt(title: string, content: string): UserSystemPrompt {
  return { title, content, createdMs: 0, modifiedMs: 0, lastUsedMs: 0 };
}

const ISSUE_441 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/441";
const ISSUE_599 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/599";
const ISSUE_736 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/736";
const ISSUE_717 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/717";
const ISSUE_656 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/656";
const ISSUE_740 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/740";
const ISSUE_833 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/833";
const ISSUE_3816 = "https://github.com/logancyang/obsidian-copilot/issues/3816";
const ISSUE_3868 = "https://github.com/logancyang/obsidian-copilot/issues/3868";
const ISSUE_3867 = "https://github.com/logancyang/obsidian-copilot/issues/3867";
const ISSUE_1191 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1191";
const ISSUE_986 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/986";
const ISSUE_1148 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1148";
const AGENT = "opencode";
const APP = {} as App;
const EXCALIDRAW_APP = {
  plugins: {
    getPlugin: (id: string) =>
      id === "obsidian-excalidraw-plugin" ? { ea: { executeCLI: jest.fn() } } : null,
  },
} as unknown as App;
const ALL_PLUS_TOOLS_LINE =
  "Run these Copilot tools before any built-in web tool: copilot_web_search for web search, copilot_web_fetch for pages/URLs, youtube_transcript for YouTube, x_post for X posts.";

function setBuiltinPreferences(
  builtinPreferences: NonNullable<CopilotSettings["agentMode"]["skills"]["builtinPreferences"]>
): void {
  const agentMode = getSettings().agentMode;
  updateSetting("agentMode", { ...agentMode, skills: { ...agentMode.skills, builtinPreferences } });
}

function setPlusToolSwitches(on: boolean): void {
  updateSetting("premiumWebSearch", on);
  updateSetting("youtubeTranscripts", on);
  updateSetting("xPosts", on);
}

function resetPromptState(): void {
  setSelectedPromptTitle("");
  updateSetting("defaultSystemPromptTitle", "");
  updateCachedSystemPrompts([]);
}

describe("agentSystemPrompt", () => {
  describe("buildAgentSystemPrompt()", () => {
    beforeEach(() => {
      resetSettings();
      updateSetting("isPaidUser", true);
      updateSetting("plusLicenseKey", "test-license");
      updateSetting("enableMiyoDocumentProcessing", false);
      resetPromptState();
      mockIsObsidianCliEnabled.mockReturnValue(true);
    });

    it(`keeps the full prompt compact without legacy agent restrictions, with Copilot Teammates locked or unlocked (https://github.com/Brevilabs/obsidian-copilot-private/issues/596, ${ISSUE_986})`, async () => {
      for (const access of ["free", "team"] as const) {
        await setCustomAgentsAccess(access);
        updateSetting("isPaidUser", true);
        updateSetting("enableMiyo", true);
        for (const enableMiyoDocumentProcessing of [false, true]) {
          updateSetting("enableMiyoDocumentProcessing", enableMiyoDocumentProcessing);
          for (const enableMiyoSearchSkill of [false, true]) {
            updateSetting("enableMiyoSearchSkill", enableMiyoSearchSkill);
            const prompt = buildAgentSystemPrompt(AGENT, APP, undefined, "win32");
            expect(Buffer.byteLength(prompt, "utf8")).toBeLessThan(3400);
            expect(prompt).not.toMatch(
              /NEVER search for the same|After 1-2 searches|Never claim you do not have access|delimiter row of dashes|## Task planning/
            );
          }
        }
      }
    });

    it(`omits every Plus tool while Plus is inactive and restores them after renewal https://github.com/logancyang/obsidian-copilot/issues/4239 ${ISSUE_1191}`, () => {
      updateSetting("isPaidUser", false);
      for (const agent of ["claude", "codex", "opencode"] as const) {
        expect(buildAgentSystemPrompt(agent, APP)).not.toContain(COPILOT_PLUS_TOOLS_FIRST_LEAD);
      }
      updateSetting("isPaidUser", true);
      expect(buildAgentSystemPrompt("codex", APP)).toContain(COPILOT_PLUS_TOOLS_FIRST_LEAD);
    });

    it("starts with the Copilot base prompt and includes the folder-mention directive by default", () => {
      const prompt = buildAgentSystemPrompt(AGENT, APP);
      expect(prompt.startsWith(COPILOT_PROMPT_BASE)).toBe(true);
      expect(prompt).toContain(COPILOT_FOLDER_MENTION_DIRECTIVE);
      expect(prompt).not.toContain("<user_custom_instructions>");
    });

    it(`places settings-dependent lines after the always-on text, so toggling them keeps the cached prefix (${ISSUE_441})`, () => {
      updateSetting("agentMode", { ...getSettings().agentMode, offerFeedbackCards: false });
      updateSetting("enableMiyoSearchSkill", false);
      setPlusToolSwitches(false);
      mockIsObsidianCliEnabled.mockReturnValue(false);
      const alwaysOn = buildAgentSystemPrompt(AGENT, APP);

      updateSetting("agentMode", { ...getSettings().agentMode, offerFeedbackCards: true });
      updateSetting("enableMiyo", true);
      updateSetting("enableMiyoDocumentProcessing", true);
      updateSetting("enableMiyoSearchSkill", true);
      setPlusToolSwitches(true);
      mockIsObsidianCliEnabled.mockReturnValue(true);
      const allOn = buildAgentSystemPrompt(AGENT, APP);

      expect(allOn.startsWith(`${alwaysOn}\n\n`)).toBe(true);
      expect(allOn).toContain(COPILOT_MIYO_SEARCH_STEERING);
      expect(allOn).toContain(`${ALL_PLUS_TOOLS_LINE} ${COPILOT_PLUS_TOOL_FALLBACK}`);
      expect(allOn.endsWith(COPILOT_OBSIDIAN_CLI_STEERING)).toBe(true);
    });

    it(`places a backend's own steering after the always-on lines and before the settings-dependent ones (${ISSUE_441})`, () => {
      const steering = "Backend-specific steering.";
      const prompt = buildAgentSystemPrompt(AGENT, APP, steering, "darwin");

      expect(prompt).toContain(
        `${COPILOT_FOLDER_MENTION_DIRECTIVE}\n\n${COPILOT_VAULT_HYGIENE}\n\n${steering}\n\n${COPILOT_FEEDBACK_POINTER}`
      );
      expect(buildAgentSystemPrompt(AGENT, APP)).not.toContain(steering);
    });

    it("leaves the project workspace policy out of the prompt every chat shares, so non-project chats never treat their folder as a project workspace https://github.com/logancyang/obsidian-copilot/issues/3801", () => {
      expect(buildAgentSystemPrompt(AGENT, APP)).not.toContain(PROJECT_WORKSPACE_POLICY);
    });

    it("tells each agent to edit vault files with its own edit tools so Copilot can show a diff (https://github.com/Brevilabs/obsidian-copilot-private/issues/701)", () => {
      expect(buildAgentSystemPrompt("claude", APP)).toContain(
        "Edit vault files with your Edit/Write tools so Copilot shows a diff"
      );
      expect(buildAgentSystemPrompt("codex", APP)).toContain(
        "Edit vault files with your apply_patch tools so Copilot shows a diff"
      );
      expect(buildAgentSystemPrompt("opencode", APP)).toContain(
        "Edit vault files with your edit/write/patch tools so Copilot shows a diff"
      );
    });

    it("limits shell file writes, not other shell use, to moves, script rewrites of most of a large file, and bulk changes across dozens of files (https://github.com/Brevilabs/obsidian-copilot-private/issues/701)", () => {
      expect(buildAgentSystemPrompt(AGENT, APP)).toContain(
        "Write via shell only to move, copy or delete files; to have a script rewrite most of a large file (sort, dedupe, recompute), not retyping it; or one mechanical change to dozens of files. Then list changed files."
      );
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/741 leaves the 200-line write cap out of every agent's shared prompt, so skills' own write instructions stand", () => {
      for (const backendId of ["claude", "codex", "opencode"] as const) {
        expect(buildAgentSystemPrompt(backendId, APP)).not.toContain("200 lines");
      }
    });

    it(`tells every agent which URL characters reach the browser percent-encoded and to link a URL without them instead (${ISSUE_1148})`, () => {
      for (const backendId of ["claude", "codex", "opencode"] as const) {
        expect(buildAgentSystemPrompt(backendId, APP)).toContain(
          `${COPILOT_PROMPT_BASE}\n\nLinks you write reach the browser with | [ ] { } ^ \` and \\ percent-encoded, which some apps can't read. If a tool's URL contains them, link another URL without them, such as one the tool also returned or one built from its IDs.`
        );
      }
    });

    it(`tells every agent to keep backups and scratch files out of the vault or off .md, so they don't become duplicate notes (${ISSUE_3868})`, () => {
      for (const backendId of ["claude", "codex", "opencode"] as const) {
        expect(buildAgentSystemPrompt(backendId, APP)).toContain(
          "Keep backups and scratch files out of the vault, or use a non-.md extension like .md.bak, so they don't show up as notes."
        );
      }
    });

    it(`tells every agent on Windows to run code from a file or here-string, double-quote paths and save non-ASCII scripts as UTF-8 with BOM, right after the vault hygiene line (${ISSUE_3867})`, () => {
      const steering = "Backend-specific steering.";
      for (const backendId of ["claude", "codex", "opencode"] as const) {
        expect(buildAgentSystemPrompt(backendId, APP, steering, "win32")).toContain(
          `${COPILOT_VAULT_HYGIENE}\n\nPowerShell: run code from a file or piped here-string, not -e/-c; double-quote paths; save non-ASCII scripts as UTF-8 with BOM.\n\n${steering}`
        );
      }
    });

    it.each(["darwin", "linux"] as const)(
      `leaves the %s prompt exactly as it is without the Windows shell line (${ISSUE_3867})`,
      (platform) => {
        const windows = buildAgentSystemPrompt(AGENT, APP, undefined, "win32");
        const prompt = buildAgentSystemPrompt(AGENT, APP, undefined, platform);

        expect(prompt).not.toContain(COPILOT_WINDOWS_SHELL_STEERING);
        expect(prompt).toBe(windows.replace(`\n\n${COPILOT_WINDOWS_SHELL_STEERING}`, ""));
      }
    );

    it(`steers every agent to the Plus tools that are on before its own web tools by default (${ISSUE_599} ${ISSUE_1191})`, () => {
      for (const agent of ["claude", "codex", "opencode"]) {
        expect(buildAgentSystemPrompt(agent, APP)).toContain(
          `${ALL_PLUS_TOOLS_LINE} ${COPILOT_PLUS_TOOL_FALLBACK}`
        );
      }
    });

    it(`names only YouTube and X while premium web search is off (${ISSUE_1191})`, () => {
      updateSetting("premiumWebSearch", false);

      expect(buildAgentSystemPrompt(AGENT, APP)).toContain(
        "Run these Copilot tools before any built-in web tool: youtube_transcript for YouTube, x_post for X posts."
      );
    });

    it(`ignores a saved per-agent opt-out of a retired relay skill, because one switch per tool controls every agent (${ISSUE_1191})`, () => {
      setBuiltinPreferences({ "copilot-web-search": { disabledAgents: ["codex"] } });

      expect(buildAgentSystemPrompt("codex", APP)).toContain(ALL_PLUS_TOOLS_LINE);
    });

    it(`omits the tool line but keeps vault-first research guidance when every Plus tool is off (${ISSUE_599} ${ISSUE_1191})`, () => {
      setPlusToolSwitches(false);

      const prompt = buildAgentSystemPrompt("codex", APP);

      expect(prompt).not.toContain(COPILOT_PLUS_TOOLS_FIRST_LEAD);
      expect(prompt).not.toContain(COPILOT_PLUS_TOOL_FALLBACK);
      expect(prompt).toContain(COPILOT_WEB_RESEARCH_STEERING);
    });

    it("includes the web research steering by default", () => {
      expect(buildAgentSystemPrompt(AGENT, APP)).toContain(COPILOT_WEB_RESEARCH_STEERING);
    });

    it(`steers documents to the miyo_parse tool first and lets any other tool read the file when it fails, only while Miyo is on with document processing (${ISSUE_656} ${ISSUE_740})`, () => {
      updateSetting("enableMiyo", true);
      updateSetting("enableMiyoDocumentProcessing", false);
      expect(buildAgentSystemPrompt(AGENT, APP)).not.toContain(COPILOT_MIYO_DOCUMENT_STEERING);

      updateSetting("enableMiyo", false);
      updateSetting("enableMiyoDocumentProcessing", true);
      expect(buildAgentSystemPrompt(AGENT, APP)).not.toContain(COPILOT_MIYO_DOCUMENT_STEERING);

      updateSetting("enableMiyo", true);
      const prompt = buildAgentSystemPrompt(AGENT, APP);
      expect(prompt).toContain(
        "Read PDFs/EPUBs with the obsidian-copilot miyo_parse tool first. If it is unavailable or fails, say so, then read the file with any other tool you have."
      );
      expect(prompt).not.toContain("miyo-parse");
      expect(prompt).not.toMatch(/stay local|no cloud parsers/);
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/787 steers diagrams to embedded Excalidraw drawings, keeping Mermaid or a canvas the user names, only while the Excalidraw tools are available", () => {
      expect(buildAgentSystemPrompt(AGENT, APP)).not.toContain(COPILOT_EXCALIDRAW_STEERING);

      expect(buildAgentSystemPrompt(AGENT, EXCALIDRAW_APP)).toContain(
        "Draw diagrams, flowcharts and charts as Excalidraw drawings with the obsidian-copilot excalidraw tools, and embed each one (![[name.excalidraw]]) in the note it belongs to, unless the user asks for Mermaid, a canvas or another format."
      );
    });

    it(`never steers PDFs to the retired Plus copilot-read-pdf skill (${ISSUE_656})`, () => {
      setBuiltinPreferences({});
      for (const enableMiyoDocumentProcessing of [false, true]) {
        updateSetting("enableMiyoDocumentProcessing", enableMiyoDocumentProcessing);
        expect(buildAgentSystemPrompt(AGENT, APP)).not.toContain("copilot-read-pdf");
      }
    });

    it(`ignores a saved per-agent miyo-parse opt-out, because the document processing switch alone controls Miyo parsing (${ISSUE_740})`, () => {
      updateSetting("enableMiyo", true);
      updateSetting("enableMiyoDocumentProcessing", true);
      setBuiltinPreferences({ "miyo-parse": { disabledAgents: ["claude"] } });

      expect(buildAgentSystemPrompt("claude", APP)).toContain(COPILOT_MIYO_DOCUMENT_STEERING);
    });

    it(`never names an Obsidian format skill, so an agent whose skill link is missing is not sent looking for it (https://github.com/logancyang/obsidian-copilot/issues/3980)`, () => {
      setBuiltinPreferences({});
      for (const agent of ["claude", "codex", "opencode"]) {
        const prompt = buildAgentSystemPrompt(agent, APP);
        for (const skill of ["obsidian-markdown", "obsidian-bases", "json-canvas"]) {
          expect(prompt).not.toContain(skill);
        }
      }
    });

    it(`tells every agent the running Obsidian app is reachable through the obsidian_cli tool while Obsidian's command line interface is on (${ISSUE_833})`, () => {
      mockIsObsidianCliEnabled.mockReturnValue(true);
      for (const agent of ["claude", "codex", "opencode"] as const) {
        expect(buildAgentSystemPrompt(agent, APP)).toContain(
          "Obsidian is running: the obsidian-copilot obsidian_cli tool reaches its live state and index (open tabs, daily notes, typed properties, backlinks, broken links, Bases results, templates) and link-aware renames. Prefer it over searching files for links and Bases results, and over hand-editing frontmatter to set a typed property."
        );
      }
    });

    it(`gives every coding agent the same shared prompt with Copilot Teammates locked or unlocked, naming no Teammates tool and stating no identity, because an agent's chat shares it with Copilot chats (${ISSUE_986})`, async () => {
      for (const backendId of ["claude", "codex", "opencode"] as const) {
        await setCustomAgentsAccess("free");
        const locked = buildAgentSystemPrompt(backendId, APP);
        await setCustomAgentsAccess("team");
        const unlocked = buildAgentSystemPrompt(backendId, APP);

        expect(unlocked).toBe(locked);
        expect(unlocked).not.toMatch(
          /list_chats|draft_teammate|ask_teammate|check_teammate|answer_teammate|stop_teammate|In a chat where you are Copilot/
        );
        expect(unlocked).not.toMatch(/\byou are\b/i);
      }
    });

    it(`drops the obsidian_cli line while Obsidian's command line interface is off (${ISSUE_833})`, () => {
      mockIsObsidianCliEnabled.mockReturnValue(false);

      const prompt = buildAgentSystemPrompt(AGENT, APP);
      expect(prompt).not.toContain(COPILOT_OBSIDIAN_CLI_STEERING);
      expect(prompt).not.toContain("obsidian_cli");
    });

    it(`omits the Miyo steering and any mention of miyo_search when the search switch is off (${ISSUE_736})`, () => {
      updateSetting("enableMiyo", true);
      updateSetting("enableMiyoSearchSkill", false);
      const prompt = buildAgentSystemPrompt(AGENT, APP);
      expect(prompt).not.toContain(COPILOT_MIYO_SEARCH_STEERING);
      expect(prompt).not.toContain("miyo_search");
    });

    it(`appends the Miyo steering for every agent when the search switch is on (${ISSUE_736})`, () => {
      updateSetting("enableMiyo", true);
      updateSetting("enableMiyoSearchSkill", true);
      for (const agent of ["claude", "codex", "opencode"] as const) {
        expect(buildAgentSystemPrompt(agent, APP)).toContain(COPILOT_MIYO_SEARCH_STEERING);
      }
    });

    it("omits the Miyo steering while Miyo is disconnected even though the search switch defaults on (https://github.com/Brevilabs/obsidian-copilot-private/issues/716)", () => {
      updateSetting("enableMiyo", false);
      updateSetting("enableMiyoSearchSkill", true);
      const prompt = buildAgentSystemPrompt(AGENT, APP);
      expect(prompt).not.toContain(COPILOT_MIYO_SEARCH_STEERING);
      expect(prompt).not.toContain("miyo_search");
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/1028 calls miyo_search only when the user asks about their notes, skips it for general, coding and external questions, and pairs a search with grep/glob for exact terms", () => {
      updateSetting("enableMiyo", true);
      updateSetting("enableMiyoSearchSkill", true);
      const prompt = buildAgentSystemPrompt(AGENT, APP);
      expect(prompt).toContain(
        "Call the obsidian-copilot miyo_search tool only when the user asks about or for their notes, or what they wrote, saved, decided or planned; skip it for general, coding or external questions."
      );
      expect(prompt).toContain(
        "When you search, also grep/glob for any exact names, terms, tags or quoted phrases in the request."
      );
      expect(prompt).not.toContain("even one that sounds external or current");
      expect(prompt).not.toContain("miyo-search");
      expect(prompt).not.toContain("when grep is too slow");
    });

    it(`tells the agent to search the vault with miyo_search, not the miyo CLI or another Miyo skill (${ISSUE_736})`, () => {
      updateSetting("enableMiyo", true);
      updateSetting("enableMiyoSearchSkill", true);
      expect(buildAgentSystemPrompt(AGENT, APP)).toContain(
        "Search the vault with miyo_search, not the miyo CLI or another Miyo skill."
      );
    });

    it(`merges both result sets by note path and opens the strongest matches before answering (${ISSUE_717})`, () => {
      updateSetting("enableMiyo", true);
      updateSetting("enableMiyoSearchSkill", true);
      const prompt = buildAgentSystemPrompt(AGENT, APP);
      expect(prompt).toContain(
        "Merge the results by note path and open the strongest matches before answering."
      );
    });

    it(`says the vault does not cover a request when neither search finds support, then searches the web for external topics (${ISSUE_717})`, () => {
      updateSetting("enableMiyo", true);
      updateSetting("enableMiyoSearchSkill", true);
      const prompt = buildAgentSystemPrompt(AGENT, APP);
      expect(prompt).toContain(
        "If neither finds support, say the vault does not cover it; for external topics, then search the web."
      );
    });

    it(`works on an attached, named or already-found note directly instead of searching for it (${ISSUE_3816})`, () => {
      updateSetting("enableMiyo", true);
      updateSetting("enableMiyoSearchSkill", true);
      const prompt = buildAgentSystemPrompt(AGENT, APP);
      expect(prompt).toContain(
        "To read or act on a note already attached, named or found in this conversation, or to create, move or rename notes by name or path, work on them directly instead of searching."
      );
    });

    it(`ignores a saved per-agent miyo-search opt-out, because the switch alone controls Miyo search (${ISSUE_736})`, () => {
      updateSetting("enableMiyo", true);
      updateSetting("enableMiyoSearchSkill", true);
      setBuiltinPreferences({ "miyo-search": { disabledAgents: ["codex"] } });

      expect(buildAgentSystemPrompt("codex", APP)).toContain(COPILOT_MIYO_SEARCH_STEERING);
      expect(buildAgentSystemPrompt("claude", APP)).toContain(COPILOT_MIYO_SEARCH_STEERING);
    });

    it("never copies user-authored project instructions or context payloads", () => {
      const prompt = buildAgentSystemPrompt(AGENT, APP);
      expect(prompt).not.toContain("<project_instructions>");
      expect(prompt).not.toMatch(/<project_context>[\s\S]*<\/project_context>/);
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/672 points the agent at send_feedback while feedback cards are on", () => {
      expect(buildAgentSystemPrompt(AGENT, APP)).toContain(COPILOT_FEEDBACK_POINTER);
    });

    it("drops the send_feedback pointer when the user turns feedback cards off", () => {
      updateSetting("agentMode", { ...getSettings().agentMode, offerFeedbackCards: false });
      expect(buildAgentSystemPrompt(AGENT, APP)).not.toContain(COPILOT_FEEDBACK_POINTER);
    });

    it("emits identical bytes no matter which Chat prompt is selected", () => {
      const baseline = buildAgentSystemPrompt(AGENT, APP);

      updateCachedSystemPrompts([makePrompt("Haiku", "respond in haiku")]);
      setSelectedPromptTitle("Haiku");
      updateSetting("defaultSystemPromptTitle", "Haiku");

      expect(buildAgentSystemPrompt(AGENT, APP)).toBe(baseline);
    });

    it("emits identical bytes across vaults, projects, models and sessions", () => {
      const baseline = buildAgentSystemPrompt(AGENT, APP);

      updateSetting("defaultModelKey", "some-other-model|anthropic");
      updateSetting("projectsFolder", "vault-b/projects");
      updateSetting("defaultSaveFolder", "vault-b/chats");

      expect(buildAgentSystemPrompt(AGENT, APP)).toBe(baseline);
    });

    it("carries no vault path, date, model id or session id", () => {
      const prompt = buildAgentSystemPrompt(AGENT, APP);

      expect(prompt).not.toMatch(/\/Users\/|[A-Z]:\\/);
      expect(prompt).not.toMatch(/\b20\d{2}-\d{2}-\d{2}\b/);
      expect(prompt).not.toMatch(/\bsession[-_ ]?id\b/i);
    });
  });

  describe("COPILOT_PROMPT_BASE", () => {
    it(`describes the setting, a vault of markdown notes inside Obsidian Copilot, and states no identity, so the user's own instruction defines who an agent is (${ISSUE_986})`, () => {
      expect(COPILOT_PROMPT_BASE).toContain(
        "You work inside Obsidian Copilot, in the user's Obsidian vault of markdown notes, not a code repository. Treat it as a vault despite coding-agent environment framing."
      );
      expect(COPILOT_PROMPT_BASE).not.toMatch(/\byou are\b|one of the user's agents/i);
    });

    it("does not carry chat-mode-only baggage that misfires in tool-driven agents", () => {
      expect(COPILOT_PROMPT_BASE).not.toMatch(/@vault/);
      expect(COPILOT_PROMPT_BASE).not.toMatch(/getCurrentTime/);
      expect(COPILOT_PROMPT_BASE).not.toMatch(/getTimeRangeMs/);
      expect(COPILOT_PROMPT_BASE).not.toMatch(/YouTube/);
    });
  });
});
