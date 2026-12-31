import type { CopilotSettings } from "@/settings/model";
import {
  allPlusSwitchesOn,
  COPILOT_WEB_FETCH_TOOL_NAME,
  COPILOT_WEB_SEARCH_TOOL_NAME,
  createPlusTools,
  isPlusSwitchOn,
  isPlusTool,
  isPlusToolOn,
  plusToolsChanged,
  type PlusToolName,
  type PlusToolServices,
  X_POST_TOOL_NAME,
  YOUTUBE_TRANSCRIPT_TOOL_NAME,
} from "@/services/plusTools/plusTools";

const ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1191";
const OPENARTIFACTS_ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1193";
const WELCOME_ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1195";
const TOOL_NAMES: PlusToolName[] = [
  COPILOT_WEB_SEARCH_TOOL_NAME,
  COPILOT_WEB_FETCH_TOOL_NAME,
  YOUTUBE_TRANSCRIPT_TOOL_NAME,
  X_POST_TOOL_NAME,
];

function settings(update: Partial<CopilotSettings> = {}): CopilotSettings {
  return {
    isPaidUser: true,
    plusLicenseKey: "plus-key",
    premiumWebSearch: true,
    youtubeTranscripts: true,
    xPosts: true,
    openArtifacts: true,
    flagChatsWaitingOnYou: true,
    aiBoostSearch: true,
    ...update,
  } as CopilotSettings;
}

function setup(customServices: Partial<PlusToolServices["customServices"]> = {}) {
  const services = {
    brevilabs: {
      webSearch: jest.fn(async (_query: string) => ({
        response: {
          choices: [{ message: { content: "Obsidian 1.9 shipped Bases [1]." } }],
          citations: ["https://obsidian.md/changelog", "https://forum.obsidian.md/t/1"],
        },
      })),
      url4llm: jest.fn(async (_url: string) => ({ response: "# Changelog\n\nBases shipped." })),
      youtube4llm: jest.fn(async (_url: string) => ({
        response: { transcript: "Welcome to the video." },
      })),
      twitter4llm: jest.fn(async (_url: string) => ({ response: "Bases are here!" })),
    },
    customServices: {
      isOn: jest.fn(() => false),
      hasSearchKey: jest.fn(() => true),
      hasYoutubeKey: jest.fn(() => true),
      webSearch: jest.fn(async (_query: string) => ({
        content: "### Bases\nBases shipped.",
        citations: ["https://example.com/bases"],
      })),
      youtube4llm: jest.fn(async (_url: string) => ({
        response: { transcript: "Transcript from Supadata." },
      })),
      ...customServices,
    },
  };
  const tools = createPlusTools(services);
  const tool = (name: string) => tools.find((item) => item.definition.name === name)!;
  return { services, tools, tool };
}

describe("plusTools", () => {
  describe("isPlusTool()", () => {
    it("names web search, page reading, YouTube and X as Plus tools and nothing else", () => {
      expect(TOOL_NAMES.every(isPlusTool)).toBe(true);
      expect(isPlusTool("miyo_search")).toBe(false);
      expect(isPlusTool("openartifacts_publish")).toBe(false);
    });
  });

  describe("isPlusToolOn()", () => {
    it(`offers every Plus tool to a licensed user whose switches are on ${ISSUE}`, () => {
      expect(TOOL_NAMES.filter((name) => isPlusToolOn(name, settings()))).toEqual(TOOL_NAMES);
    });

    it(`offers web search and page reading together, following the premium web search switch ${ISSUE}`, () => {
      expect(
        TOOL_NAMES.filter((name) => isPlusToolOn(name, settings({ premiumWebSearch: false })))
      ).toEqual([YOUTUBE_TRANSCRIPT_TOOL_NAME, X_POST_TOOL_NAME]);
    });

    it("follows the YouTube and X switches one tool each", () => {
      expect(
        TOOL_NAMES.filter((name) =>
          isPlusToolOn(name, settings({ youtubeTranscripts: false, xPosts: false }))
        )
      ).toEqual([COPILOT_WEB_SEARCH_TOOL_NAME, COPILOT_WEB_FETCH_TOOL_NAME]);
    });

    it.each([
      ["a free user", { isPaidUser: false }],
      ["a paid user whose license key was removed", { plusLicenseKey: "" }],
    ])(`offers no Plus tool to %s ${ISSUE}`, (_user, update) => {
      expect(TOOL_NAMES.some((name) => isPlusToolOn(name, settings(update)))).toBe(false);
    });
  });

  describe("isPlusSwitchOn()", () => {
    it(`turns a Plus switch on only for a licensed user whose switch is on ${OPENARTIFACTS_ISSUE}`, () => {
      expect(isPlusSwitchOn("openArtifacts", settings())).toBe(true);
      expect(isPlusSwitchOn("openArtifacts", settings({ openArtifacts: false }))).toBe(false);
      expect(isPlusSwitchOn("openArtifacts", settings({ isPaidUser: false }))).toBe(false);
      expect(isPlusSwitchOn("openArtifacts", settings({ plusLicenseKey: "" }))).toBe(false);
    });
  });

  describe("allPlusSwitchesOn()", () => {
    it(`reports every Plus tab switch on when none of the six is off ${WELCOME_ISSUE}`, () => {
      expect(allPlusSwitchesOn(settings())).toBe(true);
    });

    it.each([
      ["premium web search", { premiumWebSearch: false }],
      ["YouTube", { youtubeTranscripts: false }],
      ["X", { xPosts: false }],
      ["OpenArtifacts", { openArtifacts: false }],
      ["AI chat status", { flagChatsWaitingOnYou: false }],
      ["AI boost search", { aiBoostSearch: false }],
    ])(
      `reports not every Plus tab switch on when %s is off ${WELCOME_ISSUE}`,
      (_switch, update) => {
        expect(allPlusSwitchesOn(settings(update))).toBe(false);
      }
    );
  });

  describe("plusToolsChanged()", () => {
    it.each([
      ["premium web search is switched off", { premiumWebSearch: false }],
      ["YouTube is switched off", { youtubeTranscripts: false }],
      ["X is switched off", { xPosts: false }],
      [`OpenArtifacts is switched off ${OPENARTIFACTS_ISSUE}`, { openArtifacts: false }],
      ["the license turns inactive", { isPaidUser: false }],
      ["the license key is removed", { plusLicenseKey: "" }],
    ])(`reports a change in the offered Plus tools when %s ${ISSUE}`, (_change, update) => {
      expect(plusToolsChanged(settings(), settings(update))).toBe(true);
      expect(plusToolsChanged(settings(update), settings())).toBe(true);
    });

    it(`reports no change when an unrelated setting changes or a switch changes for an unlicensed user ${ISSUE}`, () => {
      expect(plusToolsChanged(settings(), settings({ debug: true }))).toBe(false);
      expect(
        plusToolsChanged(
          settings({ isPaidUser: false }),
          settings({ isPaidUser: false, xPosts: false })
        )
      ).toBe(false);
    });
  });

  describe("createPlusTools()", () => {
    it(`defines the four tools as read-only, always-loaded tools that carry the retired skills' descriptions ${ISSUE}`, () => {
      const { tools, tool } = setup();

      expect(tools.map(({ definition }) => definition.name)).toEqual(TOOL_NAMES);
      for (const { definition } of tools) {
        expect(definition.annotations).toEqual({
          readOnlyHint: true,
          destructiveHint: false,
          openWorldHint: true,
        });
        expect(definition._meta).toEqual({ "anthropic/alwaysLoad": true });
      }
      expect(tool(COPILOT_WEB_SEARCH_TOOL_NAME).definition.description).toBe(
        "Search the web for current information using Copilot Plus. Use when the user asks to search online, look something up on the internet, or needs up-to-date facts beyond the vault. Prefer reading the vault for anything about the user's own notes."
      );
      expect(tool(COPILOT_WEB_FETCH_TOOL_NAME).definition.description).toContain(
        "Use when the user shares a link or asks you to open, read, or summarize a particular page — not for an open-ended web search."
      );
      expect(tool(YOUTUBE_TRANSCRIPT_TOOL_NAME).definition.description).toBe(
        "Fetch the transcript of a YouTube video using Copilot Plus. Use when the user shares a YouTube URL and wants its contents, a summary, or quotes. Requires an active Copilot Plus license."
      );
      expect(tool(X_POST_TOOL_NAME).definition.description).toBe(
        "Fetch the content of an X (Twitter) post using Copilot Plus. Use when the user shares an x.com or twitter.com URL and wants its text or context. Requires an active Copilot Plus license."
      );
    });

    it(`mentions Self-Host and custom services to agents only while custom services are on, following the setting at each listing ${ISSUE}`, () => {
      const isOn = jest.fn(() => false);
      const { tools } = setup({ isOn });
      const listed = () =>
        tools.map((item) => (item.listedAs?.() ?? item.definition).description).join("\n");

      expect(listed()).not.toMatch(/self-host|custom services/i);

      isOn.mockReturnValue(true);
      expect(listed()).toContain("Copilot Plus or the configured Self-Host search provider");
      expect(listed()).toContain(
        "never use an agent-native web fetch tool. Use copilot_web_search when search results can answer the request"
      );

      isOn.mockReturnValue(false);
      expect(listed()).not.toMatch(/self-host|custom services/i);
    });

    it(`tells an agent that calls a tool switched off mid-chat not to call it again and to use its own tool ${ISSUE}`, () => {
      const { tools } = setup();

      for (const { definition, turnedOffText } of tools) {
        expect(turnedOffText).toBe(
          `${definition.name} is not available in this chat. Don't call it again; use your own equivalent built-in tool if you have one, otherwise tell the user it's unavailable.`
        );
      }
    });

    it(`answers a web search through Copilot Plus with the answer and its numbered sources ${ISSUE}`, async () => {
      const { services, tool } = setup();

      await expect(
        tool(COPILOT_WEB_SEARCH_TOOL_NAME).call({ query: " obsidian bases " })
      ).resolves.toEqual({
        text: "Obsidian 1.9 shipped Bases [1].\n\nSources:\n[1] https://obsidian.md/changelog\n[2] https://forum.obsidian.md/t/1",
        isError: false,
      });
      expect(services.brevilabs.webSearch).toHaveBeenCalledWith("obsidian bases");
    });

    it(`searches the web with the user's own search provider while custom services are on, never Copilot Plus ${ISSUE}`, async () => {
      const { services, tool } = setup({ isOn: () => true });

      await expect(tool(COPILOT_WEB_SEARCH_TOOL_NAME).call({ query: "bases" })).resolves.toEqual({
        text: "### Bases\nBases shipped.\n\nSources:\n[1] https://example.com/bases",
        isError: false,
      });
      expect(services.customServices.webSearch).toHaveBeenCalledWith("bases");
      expect(services.brevilabs.webSearch).not.toHaveBeenCalled();
    });

    it(`searches through Copilot Plus while custom services are on without a search provider key, as Copilot Chat does ${ISSUE}`, async () => {
      const { services, tool } = setup({ isOn: () => true, hasSearchKey: () => false });

      await tool(COPILOT_WEB_SEARCH_TOOL_NAME).call({ query: "bases" });

      expect(services.customServices.webSearch).not.toHaveBeenCalled();
      expect(services.brevilabs.webSearch).toHaveBeenCalledWith("bases");
    });

    it(`answers a search with no results and no sources with a plain note ${ISSUE}`, async () => {
      const { tool } = setup({
        isOn: () => true,
        webSearch: async () => ({ content: "", citations: [] }),
      });

      await expect(tool(COPILOT_WEB_SEARCH_TOOL_NAME).call({ query: "bases" })).resolves.toEqual({
        text: "No results.",
        isError: false,
      });
    });

    it.each([
      [COPILOT_WEB_SEARCH_TOOL_NAME, { query: "  " }, "query must be a non-empty string."],
      [COPILOT_WEB_FETCH_TOOL_NAME, {}, "url must be a non-empty string."],
      [YOUTUBE_TRANSCRIPT_TOOL_NAME, { url: 3 }, "url must be a non-empty string."],
      [X_POST_TOOL_NAME, null, "url must be a non-empty string."],
    ])(`rejects a %s call without its argument ${ISSUE}`, async (name, args, text) => {
      const { services, tool } = setup();

      await expect(tool(name).call(args)).resolves.toEqual({ text, isError: true });
      expect(services.brevilabs.webSearch).not.toHaveBeenCalled();
      expect(services.brevilabs.url4llm).not.toHaveBeenCalled();
    });

    it(`reads a page as Markdown through Copilot Plus ${ISSUE}`, async () => {
      const { services, tool } = setup();

      await expect(
        tool(COPILOT_WEB_FETCH_TOOL_NAME).call({ url: "https://obsidian.md/changelog" })
      ).resolves.toEqual({ text: "# Changelog\n\nBases shipped.", isError: false });
      expect(services.brevilabs.url4llm).toHaveBeenCalledWith("https://obsidian.md/changelog");
    });

    it(`refuses to read a page while custom services are on, tells the agent to let the user know even when it answers from search results, and sends the address nowhere ${ISSUE}`, async () => {
      const { services, tool } = setup({ isOn: () => true });

      await expect(
        tool(COPILOT_WEB_FETCH_TOOL_NAME).call({ url: "https://obsidian.md/changelog" })
      ).resolves.toEqual({
        text: "Reading a page isn't available while custom services are on. Don't use a native web-fetch tool. Tell the user you couldn't read the page because custom services are on, and that they can turn custom services off in Copilot's Self-Host settings. If search results can answer the request, use copilot_web_search and say the answer comes from search results.",
        isError: false,
      });
      expect(services.brevilabs.url4llm).not.toHaveBeenCalled();
    });

    it(`gets a YouTube transcript through Copilot Plus ${ISSUE}`, async () => {
      const { services, tool } = setup();

      await expect(
        tool(YOUTUBE_TRANSCRIPT_TOOL_NAME).call({ url: "https://youtu.be/abc" })
      ).resolves.toEqual({ text: "Welcome to the video.", isError: false });
      expect(services.brevilabs.youtube4llm).toHaveBeenCalledWith("https://youtu.be/abc");
    });

    it(`gets a YouTube transcript from Supadata while custom services are on with a Supadata key ${ISSUE}`, async () => {
      const { services, tool } = setup({ isOn: () => true });

      await expect(
        tool(YOUTUBE_TRANSCRIPT_TOOL_NAME).call({ url: "https://youtu.be/abc" })
      ).resolves.toEqual({ text: "Transcript from Supadata.", isError: false });
      expect(services.brevilabs.youtube4llm).not.toHaveBeenCalled();
    });

    it(`gets a YouTube transcript through Copilot Plus while custom services are on without a Supadata key ${ISSUE}`, async () => {
      const { services, tool } = setup({ isOn: () => true, hasYoutubeKey: () => false });

      await tool(YOUTUBE_TRANSCRIPT_TOOL_NAME).call({ url: "https://youtu.be/abc" });

      expect(services.customServices.youtube4llm).not.toHaveBeenCalled();
      expect(services.brevilabs.youtube4llm).toHaveBeenCalledWith("https://youtu.be/abc");
    });

    it(`reports a video without a transcript as an error ${ISSUE}`, async () => {
      const { services, tool } = setup();
      services.brevilabs.youtube4llm.mockResolvedValue({ response: { transcript: "" } });

      await expect(
        tool(YOUTUBE_TRANSCRIPT_TOOL_NAME).call({ url: "https://youtu.be/abc" })
      ).resolves.toEqual({ text: "No transcript is available for this video.", isError: true });
    });

    it(`reads an X post through Copilot Plus, also while custom services are on ${ISSUE}`, async () => {
      const { services, tool } = setup({ isOn: () => true });

      await expect(
        tool(X_POST_TOOL_NAME).call({ url: "https://x.com/obsdmd/status/1" })
      ).resolves.toEqual({ text: "Bases are here!", isError: false });
      expect(services.brevilabs.twitter4llm).toHaveBeenCalledWith("https://x.com/obsdmd/status/1");
    });

    it(`reports a failed request with its error and tells the agent to fall back to its own tool ${ISSUE}`, async () => {
      const { services, tool } = setup();
      services.brevilabs.twitter4llm.mockRejectedValue(new Error("HTTP error: 502"));

      await expect(
        tool(X_POST_TOOL_NAME).call({ url: "https://x.com/obsdmd/status/1" })
      ).resolves.toEqual({
        text: "x_post failed: HTTP error: 502. If you have your own equivalent built-in tool for this, use it to complete the request; otherwise tell the user it could not be completed.",
        isError: true,
      });
    });

    it.each<[string, Partial<PlusToolServices["customServices"]>, PlusToolName[]]>([
      ["custom services are off", {}, []],
      [
        "custom services are on with search and Supadata keys",
        { isOn: () => true },
        [COPILOT_WEB_SEARCH_TOOL_NAME, YOUTUBE_TRANSCRIPT_TOOL_NAME],
      ],
      [
        "custom services are on without search or Supadata keys",
        { isOn: () => true, hasSearchKey: () => false, hasYoutubeKey: () => false },
        [],
      ],
    ])(
      `${ISSUE} says a tool runs on the user's own service only while its calls go there: %s`,
      (_label, customServices, onUserService) => {
        const { tools } = setup(customServices);

        expect(
          tools.filter((item) => item.runsOnUserService()).map(({ definition }) => definition.name)
        ).toEqual(onUserService);
      }
    );
  });
});
