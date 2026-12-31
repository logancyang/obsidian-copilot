import { err2String } from "@/errorFormat";
import type { PlusToolSetting } from "@/settings/migrations/plusToolsMigration";
import type { CopilotSettings } from "@/settings/model";

export const COPILOT_WEB_SEARCH_TOOL_NAME = "copilot_web_search";
export const COPILOT_WEB_FETCH_TOOL_NAME = "copilot_web_fetch";
export const YOUTUBE_TRANSCRIPT_TOOL_NAME = "youtube_transcript";
export const X_POST_TOOL_NAME = "x_post";

const PLUS_TOOL_SWITCHES = Object.freeze({
  [COPILOT_WEB_SEARCH_TOOL_NAME]: "premiumWebSearch",
  [COPILOT_WEB_FETCH_TOOL_NAME]: "premiumWebSearch",
  [YOUTUBE_TRANSCRIPT_TOOL_NAME]: "youtubeTranscripts",
  [X_POST_TOOL_NAME]: "xPosts",
} satisfies Record<string, PlusToolSetting>);

export type PlusToolName = keyof typeof PLUS_TOOL_SWITCHES;

const PLUS_TOOL_NAMES = Object.freeze(Object.keys(PLUS_TOOL_SWITCHES) as PlusToolName[]);

type PlusSwitch = PlusToolSetting | "openArtifacts";

const PLUS_TAB_SWITCHES = Object.freeze([
  "premiumWebSearch",
  "youtubeTranscripts",
  "xPosts",
  "openArtifacts",
  "flagChatsWaitingOnYou",
  "aiBoostSearch",
] as const);

export type PlusTabSwitch = (typeof PLUS_TAB_SWITCHES)[number];

type PlusToolGate = Pick<CopilotSettings, "isPaidUser" | "plusLicenseKey" | PlusSwitch>;

export function allPlusSwitchesOn(settings: Pick<CopilotSettings, PlusTabSwitch>): boolean {
  return PLUS_TAB_SWITCHES.every((setting) => settings[setting]);
}

export function isPlusTool(toolName: string): toolName is PlusToolName {
  return (PLUS_TOOL_NAMES as readonly string[]).includes(toolName);
}

// Free users' agents spent calls on tools that could only refuse, so only a licensed user's agents see them, OpenArtifacts included.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/1191
// https://github.com/Brevilabs/obsidian-copilot-private/issues/1193
export function isPlusSwitchOn(setting: PlusSwitch, settings: PlusToolGate): boolean {
  return settings.isPaidUser === true && !!settings.plusLicenseKey && settings[setting] === true;
}

export function isPlusToolOn(toolName: PlusToolName, settings: PlusToolGate): boolean {
  return isPlusSwitchOn(PLUS_TOOL_SWITCHES[toolName], settings);
}

export function plusToolsChanged(prev: PlusToolGate, next: PlusToolGate): boolean {
  return (
    PLUS_TOOL_NAMES.some((name) => isPlusToolOn(name, prev) !== isPlusToolOn(name, next)) ||
    isPlusSwitchOn("openArtifacts", prev) !== isPlusSwitchOn("openArtifacts", next)
  );
}

export function plusToolTurnedOffText(toolName: string): string {
  return `${toolName} is not available in this chat. Don't call it again; use your own equivalent built-in tool if you have one, otherwise tell the user it's unavailable.`;
}

interface WebSearchAnswer {
  content: string;
  citations: readonly string[];
}

interface TranscriptResponse {
  response: { transcript: string };
}

export interface PlusToolServices {
  brevilabs: {
    webSearch(query: string): Promise<{
      response: {
        choices: ReadonlyArray<{ message: { content: string } }>;
        citations?: readonly string[];
      };
    }>;
    url4llm(url: string): Promise<{ response: string }>;
    youtube4llm(url: string): Promise<TranscriptResponse>;
    twitter4llm(url: string): Promise<{ response: string }>;
  };
  customServices: {
    isOn(): boolean;
    hasSearchKey(): boolean;
    hasYoutubeKey(): boolean;
    webSearch(query: string): Promise<WebSearchAnswer>;
    youtube4llm(url: string): Promise<TranscriptResponse>;
  };
}

export interface PlusToolResult {
  text: string;
  isError: boolean;
}

export interface PlusTool {
  definition: {
    name: PlusToolName;
    description: string;
    inputSchema: object;
    annotations: { readOnlyHint: boolean; destructiveHint: boolean; openWorldHint: boolean };
    _meta: { "anthropic/alwaysLoad": boolean };
  };
  turnedOffText: string;
  listedAs?: () => PlusTool["definition"];
  runsOnUserService(): boolean;
  call(args: unknown): Promise<PlusToolResult>;
}

const RELAY_FAILED_FALLBACK =
  "If you have your own equivalent built-in tool for this, use it to complete the request; otherwise tell the user it could not be completed.";

// An agent that answered from search results left users unaware the page was never read, so the user is always told.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/1191
const PAGE_READING_REFUSED = `Reading a page isn't available while custom services are on. Don't use a native web-fetch tool. Tell the user you couldn't read the page because custom services are on, and that they can turn custom services off in Copilot's Self-Host settings. If search results can answer the request, use ${COPILOT_WEB_SEARCH_TOOL_NAME} and say the answer comes from search results.`;

function plusTool(
  name: PlusToolName,
  description: string,
  argument: "query" | "url",
  runsOnUserService: () => boolean,
  run: (value: string) => Promise<PlusToolResult>
): PlusTool {
  return Object.freeze({
    definition: Object.freeze({
      name,
      description,
      inputSchema: {
        type: "object",
        properties: { [argument]: { type: "string" } },
        required: [argument],
      },
      // Codex asks the user to approve MCP calls unless the tool is read-only, and these only read the web.
      // https://github.com/Brevilabs/obsidian-copilot-private/issues/1191
      annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: true },
      // Claude Code defers MCP tools behind tool search, where its own web tools win; the skills' descriptions were always loaded.
      // https://github.com/Brevilabs/obsidian-copilot-private/issues/1191
      _meta: { "anthropic/alwaysLoad": true },
    }),
    turnedOffText: plusToolTurnedOffText(name),
    runsOnUserService,
    call: async (args: unknown) => {
      const raw = (args as Record<string, unknown> | null | undefined)?.[argument];
      const value = typeof raw === "string" ? raw.trim() : "";
      if (!value) return { text: `${argument} must be a non-empty string.`, isError: true };
      try {
        return await run(value);
      } catch (error) {
        return {
          text: `${name} failed: ${err2String(error)}. ${RELAY_FAILED_FALLBACK}`,
          isError: true,
        };
      }
    },
  });
}

// Every agent read Self-Host rules that apply to few users, which spent tokens and confused the model, so they are listed only while custom services are on.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/1191
function describedWhile(isOn: () => boolean, description: string, tool: PlusTool): PlusTool {
  const definition = Object.freeze({ ...tool.definition, description });
  return Object.freeze({ ...tool, listedAs: () => (isOn() ? definition : tool.definition) });
}

function searchResult({ content, citations }: WebSearchAnswer): PlusToolResult {
  const sources = citations.map((url, index) => `[${index + 1}] ${url}`).join("\n");
  const text = [content.trim(), sources && `Sources:\n${sources}`].filter(Boolean).join("\n\n");
  return { text: text || "No results.", isError: false };
}

function transcriptResult({ response }: TranscriptResponse): PlusToolResult {
  return response.transcript
    ? { text: response.transcript, isError: false }
    : { text: "No transcript is available for this video.", isError: true };
}

const webSearchDescription = (service: string): string =>
  `Search the web for current information using ${service}. Use when the user asks to search online, look something up on the internet, or needs up-to-date facts beyond the vault. Prefer reading the vault for anything about the user's own notes.`;

const WEB_FETCH_DESCRIPTION =
  "Fetch and read the full contents of a specific web page (URL) as clean Markdown using Copilot Plus. Use when the user shares a link or asks you to open, read, or summarize a particular page — not for an open-ended web search. Requires an active Copilot Plus license; without it, use your own fetch tool instead.";

const RUNS_ON_BREVILABS = (): boolean => false;

export function createPlusTools({
  brevilabs,
  customServices,
}: PlusToolServices): readonly PlusTool[] {
  const areCustomServicesOn = () => customServices.isOn();
  const searchesOnUserService = () => areCustomServicesOn() && customServices.hasSearchKey();
  const transcribesOnUserService = () => areCustomServicesOn() && customServices.hasYoutubeKey();
  return Object.freeze([
    describedWhile(
      areCustomServicesOn,
      webSearchDescription("Copilot Plus or the configured Self-Host search provider"),
      plusTool(
        COPILOT_WEB_SEARCH_TOOL_NAME,
        webSearchDescription("Copilot Plus"),
        "query",
        searchesOnUserService,
        async (query) => {
          // Custom services keep searches on the user's own provider in every agent, as in Copilot Chat.
          // https://github.com/Brevilabs/obsidian-copilot-private/issues/1191
          if (searchesOnUserService()) {
            return searchResult(await customServices.webSearch(query));
          }
          const { response } = await brevilabs.webSearch(query);
          return searchResult({
            content: response.choices[0]?.message.content ?? "",
            citations: response.citations ?? [],
          });
        }
      )
    ),
    describedWhile(
      areCustomServicesOn,
      `${WEB_FETCH_DESCRIPTION}

Self-Host search providers do not provide a common full-page fetch contract. If this tool reports that custom services are on, never use an agent-native web fetch tool. Use ${COPILOT_WEB_SEARCH_TOOL_NAME} when search results can answer the request; otherwise tell the user that fetching the page is unavailable.`,
      plusTool(
        COPILOT_WEB_FETCH_TOOL_NAME,
        WEB_FETCH_DESCRIPTION,
        "url",
        RUNS_ON_BREVILABS,
        async (url) => {
          // Custom-services providers have no common page-reading service, so a page address never leaves for Brevilabs.
          // https://github.com/Brevilabs/obsidian-copilot-private/issues/1191
          if (areCustomServicesOn()) return { text: PAGE_READING_REFUSED, isError: false };
          return { text: (await brevilabs.url4llm(url)).response, isError: false };
        }
      )
    ),
    plusTool(
      YOUTUBE_TRANSCRIPT_TOOL_NAME,
      "Fetch the transcript of a YouTube video using Copilot Plus. Use when the user shares a YouTube URL and wants its contents, a summary, or quotes. Requires an active Copilot Plus license.",
      "url",
      transcribesOnUserService,
      // Custom services fetch transcripts with the user's Supadata key, as in Copilot Chat.
      // https://github.com/Brevilabs/obsidian-copilot-private/issues/1191
      async (url) =>
        transcriptResult(
          transcribesOnUserService()
            ? await customServices.youtube4llm(url)
            : await brevilabs.youtube4llm(url)
        )
    ),
    plusTool(
      X_POST_TOOL_NAME,
      "Fetch the content of an X (Twitter) post using Copilot Plus. Use when the user shares an x.com or twitter.com URL and wants its text or context. Requires an active Copilot Plus license.",
      "url",
      RUNS_ON_BREVILABS,
      async (url) => ({ text: (await brevilabs.twitter4llm(url)).response, isError: false })
    ),
  ]);
}
