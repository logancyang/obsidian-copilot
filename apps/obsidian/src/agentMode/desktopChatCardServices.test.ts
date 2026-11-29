import { desktopChatCardServices } from "@/agentMode/desktopChatCardServices";
import type { AgentSessionManager } from "@/agentMode/session/AgentSessionManager";
import type { ViewId } from "@/agentMode/session/types";
import { openReportIssueModal } from "@/agentMode/ui/ReportIssueModal";
import { startCustomAgentChat } from "@/agents/agentMode/agentChats";
import type { CustomAgent } from "@/agents/CustomAgentStore";
import { CreateAgentModal, type CreateAgentDialogOptions } from "@/agents/ui/CreateAgentModal";
import type CopilotPlugin from "@/main";
import { setSettings } from "@/settings/model";

jest.mock("@/agentMode/ui/ReportIssueModal", () => ({ openReportIssueModal: jest.fn() }));
jest.mock("@/agents/agentMode/agentChats", () => ({ startCustomAgentChat: jest.fn() }));
const mockOpenCreateAgentModal = jest.fn();
jest.mock("@/agents/ui/CreateAgentModal", () => ({
  CreateAgentModal: jest.fn(() => ({ open: mockOpenCreateAgentModal })),
}));
jest.mock("@/settings/model", () => ({ setSettings: jest.fn() }));

const CONNECTION_MANAGER = { getSnapshot: jest.fn() };
const PLUGIN = {
  app: { vault: {} },
  manifest: { version: "4.1.0" },
  connectionManager: CONNECTION_MANAGER,
} as unknown as CopilotPlugin;
const CHATS = {} as AgentSessionManager;
const VIEW = "desktop" as ViewId;

describe("desktopChatCardServices", () => {
  describe("desktopChatCardServices()", () => {
    beforeEach(() => jest.clearAllMocks());

    it("hands the cards the plugin's connection manager", () => {
      expect(desktopChatCardServices(PLUGIN, CHATS, VIEW).connections).toBe(CONNECTION_MANAGER);
    });

    it("opens the report dialog for the plugin with the card's options", () => {
      const options = {
        activeBackend: "codex",
        initialNote: "note",
        preselectAllSources: true,
        onReported: jest.fn(),
      };

      desktopChatCardServices(PLUGIN, CHATS, VIEW).openReportIssue(options);

      expect(openReportIssueModal).toHaveBeenCalledWith(PLUGIN, options);
    });

    it("turns feedback cards off in the agent settings and keeps the other agent settings", () => {
      desktopChatCardServices(PLUGIN, CHATS, VIEW).turnOffFeedbackOffers();

      const update = jest.mocked(setSettings).mock.calls[0][0] as (cur: {
        agentMode: Record<string, unknown>;
      }) => { agentMode: Record<string, unknown> };
      expect(update({ agentMode: { debugFullFrames: true } }).agentMode).toEqual({
        debugFullFrames: true,
        offerFeedbackCards: false,
      });
    });

    it("opens the New teammate dialog in the plugin's app with the card's options", () => {
      const options = { onCreated: jest.fn() } as unknown as CreateAgentDialogOptions;

      desktopChatCardServices(PLUGIN, CHATS, VIEW).openCreateTeammate(options);

      expect(CreateAgentModal).toHaveBeenCalledWith(PLUGIN.app, options);
      expect(mockOpenCreateAgentModal).toHaveBeenCalledTimes(1);
    });

    it("starts a chat with a teammate in the plugin's chats, shown in the desktop's view", async () => {
      const agent = { slug: "nora", name: "Nora", model: null } as unknown as CustomAgent;
      const session = {};
      jest.mocked(startCustomAgentChat).mockResolvedValueOnce(session as never);

      await expect(
        desktopChatCardServices(PLUGIN, CHATS, VIEW).startTeammateChat(agent)
      ).resolves.toBe(session);
      expect(startCustomAgentChat).toHaveBeenCalledWith(CHATS, VIEW, agent);
    });
  });
});
