import { registerCommands } from "@/commands";
import { COMMAND_ICONS, COMMAND_IDS, COMMAND_NAMES } from "@/constants";
import type CopilotPlugin from "@/main";
import { MiyoRequestError } from "@/miyo/MiyoClient";
import { getSettings } from "@/settings/model";
import { isDesktopRuntime } from "@/utils/desktopRuntime";
import { waitFor } from "@testing-library/react";
import { Notice, TFile, type Command } from "obsidian";

const mockRequestMiyoIndexRefresh = jest.fn();

jest.mock("@/commands/CustomCommandChatModal", () => ({
  CustomCommandChatModal: jest.fn(),
}));
jest.mock("@/utils/desktopRuntime", () => ({
  isDesktopRuntime: jest.fn(() => false),
}));
jest.mock("@/settings/model", () => ({
  ...jest.requireActual<typeof import("@/settings/model")>("@/settings/model"),
  getSettings: jest.fn(),
}));
jest.mock("@/miyo/miyoUtils", () => ({
  getMiyoCustomUrl: jest.fn((settings: { miyoServerUrl?: string }) => settings.miyoServerUrl ?? ""),
}));
jest.mock("@/miyo/miyoIndex", () => ({
  requestMiyoIndexRefresh: async (app: unknown): Promise<void> => {
    await mockRequestMiyoIndexRefresh(app);
  },
}));
jest.mock("@/miyo/MiyoClient", () => {
  class MockMiyoRequestError extends Error {
    public constructor(
      public readonly status: number,
      public readonly detail: string
    ) {
      super(detail);
    }
  }
  return {
    MiyoRequestError: MockMiyoRequestError,
  };
});

function markdownFile(path: string): TFile {
  const TFileConstructor = TFile as unknown as new (path: string) => TFile;
  return new TFileConstructor(path);
}

describe("commands", () => {
  describe("registerCommands()", () => {
    beforeEach(() => {
      jest.clearAllMocks();
      jest.mocked(getSettings).mockReturnValue({
        enableMiyo: false,
        miyoServerUrl: "",
      } as ReturnType<typeof getSettings>);
      mockRequestMiyoIndexRefresh.mockResolvedValue(undefined);
    });

    it("registers the new Quick Chat command with a name distinct from Agent Chat", () => {
      const commands: Command[] = [];
      const plugin = {
        addCommand: jest.fn((command: Command) => commands.push(command)),
        app: { workspace: { getActiveFile: jest.fn(() => null) } },
      } as unknown as CopilotPlugin;

      registerCommands(plugin, jest.fn());

      const command = commands.find(({ id }) => id === COMMAND_IDS.NEW_CHAT);
      expect(command?.name).toBe("New Copilot Quick Chat");
      expect(command?.name).not.toBe(COMMAND_NAMES[COMMAND_IDS.NEW_AGENT_CHAT]);
    });

    it("registers separate next, previous and open Chats commands on desktop https://github.com/Brevilabs/obsidian-copilot-private/issues/1161", () => {
      jest.mocked(isDesktopRuntime).mockReturnValueOnce(true);
      const commands: Command[] = [];
      const navigateChat = jest.fn(() => true);
      const plugin = { addCommand: (command: Command) => commands.push(command), navigateChat };

      registerCommands(plugin as unknown as CopilotPlugin, jest.fn());

      const next = commands.find(({ name }) => name === "Move to the next chat");
      const previous = commands.find(({ name }) => name === "Move to the previous chat");
      const open = commands.find(({ name }) => name === "Open Chats");
      expect(open?.checkCallback?.(false)).toBe(true);
      expect(next?.checkCallback?.(true)).toBe(true);
      expect(next?.checkCallback?.(false)).toBe(true);
      expect(previous?.checkCallback?.(false)).toBe(true);
      expect(navigateChat.mock.calls).toEqual([
        ["open", false],
        ["next", true],
        ["next", false],
        ["previous", false],
      ]);
    });

    it("registers no Open Copilot Navigator command on desktop, since the Navigator is gone, for https://github.com/Brevilabs/obsidian-copilot-private/issues/1133", () => {
      jest.mocked(isDesktopRuntime).mockReturnValue(true);
      const commands: Command[] = [];
      const plugin = {
        addCommand: jest.fn((command: Command) => commands.push(command)),
        app: { workspace: { getActiveFile: jest.fn(() => null) } },
      } as unknown as CopilotPlugin;

      registerCommands(plugin, jest.fn());

      expect(commands.map(({ name }) => name)).toContain("Open Copilot Chat window");
      expect(commands.map(({ name }) => name)).not.toContain("Open Copilot Navigator");
      expect(commands.map(({ id }) => id)).not.toContain("agent-sessions-sidebar-open");
    });

    it("registers Open Relevant Notes with the Waypoints icon from Copilot home", () => {
      const addCommand = jest.fn();
      registerCommands({ addCommand } as unknown as CopilotPlugin, jest.fn());

      expect(addCommand).toHaveBeenCalledWith(
        expect.objectContaining({ id: COMMAND_IDS.OPEN_RELEVANT_NOTES_VIEW, icon: "waypoints" })
      );
    });

    it("registers the OpenArtifacts palette command and publishes the active Markdown file", () => {
      const activeFile = markdownFile("Notes/Active.md");
      const commands: Command[] = [];
      const plugin = {
        addCommand: jest.fn((command: Command) => commands.push(command)),
        app: {
          workspace: {
            getActiveFile: jest.fn(() => activeFile),
          },
        },
      } as unknown as CopilotPlugin;
      const publish = jest.fn().mockResolvedValue(undefined);

      registerCommands(plugin, publish);

      const command = commands.find(({ id }) => id === COMMAND_IDS.PUBLISH_FILE_TO_OPENARTIFACTS);
      expect(COMMAND_IDS.PUBLISH_FILE_TO_OPENARTIFACTS).toBe("publish-file-to-symposium");
      expect(command).toMatchObject({
        name: COMMAND_NAMES[COMMAND_IDS.PUBLISH_FILE_TO_OPENARTIFACTS],
        icon: COMMAND_ICONS[COMMAND_IDS.PUBLISH_FILE_TO_OPENARTIFACTS],
      });
      expect(command?.checkCallback?.(true)).toBe(true);
      expect(publish).not.toHaveBeenCalled();

      expect(command?.checkCallback?.(false)).toBe(true);
      expect(publish).toHaveBeenCalledWith(activeFile);
    });

    it.each([
      ["no active file", null],
      ["a non-Markdown active file", markdownFile("Notes/Diagram.canvas")],
    ])("hides the OpenArtifacts palette command for %s", (_case, activeFile) => {
      const commands: Command[] = [];
      const plugin = {
        addCommand: jest.fn((command: Command) => commands.push(command)),
        app: {
          workspace: {
            getActiveFile: jest.fn(() => activeFile),
          },
        },
      } as unknown as CopilotPlugin;
      const publish = jest.fn().mockResolvedValue(undefined);

      registerCommands(plugin, publish);

      const command = commands.find(({ id }) => id === COMMAND_IDS.PUBLISH_FILE_TO_OPENARTIFACTS);
      expect(command?.checkCallback?.(true)).toBe(false);
      expect(command?.checkCallback?.(false)).toBe(false);
      expect(publish).not.toHaveBeenCalled();
    });

    it("registers no index command when Miyo is disabled (https://github.com/Brevilabs/obsidian-copilot-private/issues/282)", () => {
      const commands: Command[] = [];
      const plugin = {
        addCommand: jest.fn((command: Command) => commands.push(command)),
        app: { workspace: { getActiveFile: jest.fn(() => null) } },
      } as unknown as CopilotPlugin;

      registerCommands(plugin, jest.fn());

      expect(commands.filter(({ id }) => id.includes("index"))).toEqual([]);
    });

    it("registers exactly one Miyo refresh command and starts a folder scan (https://github.com/Brevilabs/obsidian-copilot-private/issues/282)", async () => {
      jest.mocked(getSettings).mockReturnValue({
        enableMiyo: true,
        miyoServerUrl: "http://miyo.local",
        plusLicenseKey: "license",
      } as ReturnType<typeof getSettings>);
      const commands: Command[] = [];
      const plugin = {
        addCommand: jest.fn((command: Command) => commands.push(command)),
        app: { workspace: { getActiveFile: jest.fn(() => null) } },
      } as unknown as CopilotPlugin;

      registerCommands(plugin, jest.fn());
      const indexCommands = commands.filter(({ id }) => id.includes("index"));
      expect(indexCommands).toHaveLength(1);
      expect(indexCommands[0]).toMatchObject({
        id: COMMAND_IDS.REFRESH_MIYO_INDEX,
        name: "Refresh Miyo index",
        icon: "refresh-cw",
      });
      expect(COMMAND_IDS.REFRESH_MIYO_INDEX).toBe("index-vault-to-copilot-index");

      indexCommands[0].callback?.();

      await waitFor(() => expect(mockRequestMiyoIndexRefresh).toHaveBeenCalledWith(plugin.app));
      expect(Notice).toHaveBeenCalledWith(
        "Miyo vault scan started. Open Miyo to check indexing progress."
      );
    });

    it("requires a remote Miyo connection before refreshing on mobile (https://github.com/Brevilabs/obsidian-copilot-private/issues/282)", async () => {
      jest.mocked(getSettings).mockReturnValue({
        enableMiyo: true,
        miyoServerUrl: "",
      } as ReturnType<typeof getSettings>);
      jest.mocked(isDesktopRuntime).mockReturnValue(false);
      const commands: Command[] = [];
      const plugin = {
        addCommand: jest.fn((command: Command) => commands.push(command)),
        app: { workspace: { getActiveFile: jest.fn(() => null) } },
      } as unknown as CopilotPlugin;

      registerCommands(plugin, jest.fn());
      commands.find(({ id }) => id === COMMAND_IDS.REFRESH_MIYO_INDEX)?.callback?.();

      await waitFor(() =>
        expect(Notice).toHaveBeenCalledWith("A remote Miyo connection is required on mobile.")
      );
      expect(mockRequestMiyoIndexRefresh).not.toHaveBeenCalled();
    });

    it("refuses to scan after Miyo is disconnected while the palette entry survives (https://github.com/logancyang/obsidian-copilot/pull/3091#discussion_r3926747283)", async () => {
      jest.mocked(getSettings).mockReturnValue({
        enableMiyo: true,
        miyoServerUrl: "http://miyo.local",
      } as ReturnType<typeof getSettings>);
      const commands: Command[] = [];
      const plugin = {
        addCommand: jest.fn((command: Command) => commands.push(command)),
        app: { workspace: { getActiveFile: jest.fn(() => null) } },
      } as unknown as CopilotPlugin;

      registerCommands(plugin, jest.fn());
      jest.mocked(getSettings).mockReturnValue({
        enableMiyo: false,
        miyoServerUrl: "http://miyo.local",
      } as ReturnType<typeof getSettings>);
      commands.find(({ id }) => id === COMMAND_IDS.REFRESH_MIYO_INDEX)?.callback?.();

      await waitFor(() =>
        expect(Notice).toHaveBeenCalledWith(
          "Miyo is disconnected. Connect it in Copilot settings, then retry."
        )
      );
      expect(mockRequestMiyoIndexRefresh).not.toHaveBeenCalled();
    });

    it.each([
      [new Error("connection refused"), "Miyo is unavailable. Open Miyo, then retry the refresh."],
      [
        new MiyoRequestError(404, "folder not registered"),
        "This vault is not registered with Miyo. Register it in Miyo, then retry.",
      ],
    ])(
      "reports a failed Miyo refresh without silently succeeding (https://github.com/Brevilabs/obsidian-copilot-private/issues/282)",
      async (error, expectedNotice) => {
        jest.mocked(getSettings).mockReturnValue({
          enableMiyo: true,
          miyoServerUrl: "http://miyo.local",
        } as ReturnType<typeof getSettings>);
        mockRequestMiyoIndexRefresh.mockRejectedValue(error);
        const commands: Command[] = [];
        const plugin = {
          addCommand: jest.fn((command: Command) => commands.push(command)),
          app: { workspace: { getActiveFile: jest.fn(() => null) } },
        } as unknown as CopilotPlugin;

        registerCommands(plugin, jest.fn());
        commands.find(({ id }) => id === COMMAND_IDS.REFRESH_MIYO_INDEX)?.callback?.();

        await waitFor(() => expect(Notice).toHaveBeenCalledWith(expectedNotice));
      }
    );

    it("registers Open Copilot search under open-copilot-search, also while Miyo is not connected, so it can open on the Miyo setup guidance (https://github.com/Brevilabs/obsidian-copilot-private/issues/1113)", () => {
      const commands: Command[] = [];
      const plugin = {
        addCommand: jest.fn((command: Command) => commands.push(command)),
        openCopilotSearch: jest.fn(),
      } as unknown as CopilotPlugin;

      registerCommands(plugin, jest.fn());
      const command = commands.find(({ id }) => id === COMMAND_IDS.OPEN_COPILOT_SEARCH);
      command?.callback?.();

      expect(command).toMatchObject({
        id: "open-copilot-search",
        name: "Open Copilot search",
        icon: "search",
      });
      expect(commands.map(({ id }) => id)).not.toContain(COMMAND_IDS.REFRESH_MIYO_INDEX);
      expect(plugin.openCopilotSearch).toHaveBeenCalledTimes(1);
    });
  });
});
