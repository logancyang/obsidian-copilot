import {
  agentBackend,
  agentSetupProblem,
  startCustomAgentChat,
} from "@/agents/agentMode/agentChats";
import type { CustomAgent, CustomAgentStore } from "@/agents/CustomAgentStore";
import { getCustomAgentsGate } from "@/agents/customAgentsGate";
import { CreateAgentModal } from "@/agents/ui/CreateAgentModal";
import { createCopilotSearchHome, openNewTeammateDialog } from "@/agentMode/copilotSearchSources";
import type { AgentSessionManager } from "@/agentMode/session/AgentSessionManager";
import { EVERY_CHAT_SCOPE } from "@/agentMode/session/types";
import type { ChatHistoryItem } from "@/components/chat-components/ChatHistoryPopover";
import type { CopilotSearchEntry } from "@/miyo/ui/CopilotSearchDialog";
import { rememberLastProject } from "@/projects/newChatProject";
import { getCachedProjectRecordById, getCachedProjectRecords } from "@/projects/state";
import type { ProjectFileRecord } from "@/projects/type";
import { createNamedProject } from "@/projects/ui/AgentProjectCreateForm";
import { getSettings, type CopilotSettings } from "@/settings/model";
import { act, fireEvent, render, screen } from "@testing-library/react";
import type { App } from "obsidian";
import React, { type ReactElement } from "react";

jest.mock("@/logger", () => ({ logError: jest.fn(), logInfo: jest.fn(), logWarn: jest.fn() }));
jest.mock("@/agents/agentMode/agentChats", () => ({
  agentBackend: jest.fn(),
  agentSetupProblem: jest.fn(),
  startCustomAgentChat: jest.fn(),
}));
jest.mock("@/agents/customAgentsGate", () => ({ getCustomAgentsGate: jest.fn() }));
jest.mock("@/agents/ui/CreateAgentModal", () => ({
  CreateAgentModal: jest.fn().mockImplementation(() => ({ open: jest.fn() })),
}));
jest.mock("@/agentMode/ui/agentModelPickerHelpers", () => ({
  buildAgentModelChoices: jest.fn(() => ({ groups: [] })),
}));
jest.mock("@/agentMode/backends/registry", () => ({ listBackendDescriptors: jest.fn(() => []) }));
jest.mock("@/settings/model", () => ({
  ...jest.requireActual("@/settings/model"),
  getSettings: jest.fn(),
}));
jest.mock("@/projects/state", () => ({
  getCachedProjectRecords: jest.fn(),
  getCachedProjectRecordById: jest.fn(),
}));
jest.mock("@/projects/newChatProject", () => ({ rememberLastProject: jest.fn() }));
jest.mock("@/projects/ui/AgentProjectCreateForm", () => ({
  ...jest.requireActual("@/projects/ui/AgentProjectCreateForm"),
  createNamedProject: jest.fn().mockResolvedValue("spring"),
}));

const openedModals: Array<{ renderContent: (close: () => void) => ReactElement }> = [];
jest.mock("@/components/modals/ReactModal", () => ({
  ReactModal: class {
    constructor(
      readonly app: unknown,
      readonly title: string
    ) {}
    open() {
      openedModals.push(this as never);
    }
  },
}));

const ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1142";
const COPILOT_DEFAULT_ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1188";
const NOW = new Date("2026-12-10T12:00:00Z").getTime();
const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const OWNER_WINDOW = window;

const MAYA = {
  slug: "maya",
  name: "Maya",
  title: "Plans launches",
  faceSrc: "app://maya.png",
} as CustomAgent;
const COCO = {
  slug: "coco",
  name: "Coco",
  title: "Writes launch posts and the newsletter",
  faceSrc: "app://coco.png",
} as CustomAgent;

function withAgentMode(agentMode: Partial<CopilotSettings["agentMode"]>): void {
  jest.mocked(getSettings).mockReturnValue({ agentMode } as CopilotSettings);
}
const FALL_LAUNCH = {
  project: { id: "fall", name: "Fall launch", created: 2 },
} as ProjectFileRecord;
const KYOTO = { project: { id: "kyoto", name: "Trip to Kyoto", created: 1 } } as ProjectFileRecord;
const ARCHIVED_PROJECT = {
  project: { id: "old", name: "Old launch", archivedAt: 1 },
} as ProjectFileRecord;

function chat(title: string, ageMs: number, extra: Partial<ChatHistoryItem> = {}) {
  return {
    id: `Chats/${title}.md`,
    title,
    createdAt: new Date(NOW - ageMs),
    lastAccessedAt: new Date(NOW - ageMs),
    ...extra,
  } satisfies ChatHistoryItem;
}

const CUT_VIDEO = chat("What to cut from the launch video", 12 * MINUTE, {
  agent: "maya",
  reply: { kind: "reply", text: "Cut the settings tour and the second demo.", images: [] },
});
const VIDEO_PLAN = chat("Launch video plan", DAY, { projectId: "fall" });
const EMAIL_DRAFT = chat("Launch email draft", 3 * DAY, { archivedAt: NOW - DAY });
const PRICING = chat("Pricing page copy", 2 * DAY);

function fakeSession(messages = false) {
  return {
    internalId: "new-session",
    ready: Promise.resolve(),
    hasUserVisibleMessages: () => messages,
  };
}

const HOME_EMPTY_CHAT = {
  internalId: "home-chat",
  projectId: "fall",
  agentSlug: "coco",
  ready: Promise.resolve(),
  hasUserVisibleMessages: () => false,
};

const OLD_PROJECT_CHAT = chat("Launch retro", 2 * DAY, { projectId: "old" });

function setUp(
  chats: ChatHistoryItem[] = [PRICING, EMAIL_DRAFT, CUT_VIDEO, VIDEO_PLAN],
  { agents = [MAYA] }: { agents?: CustomAgent[] } = {}
) {
  const session = fakeSession();
  jest.mocked(startCustomAgentChat).mockResolvedValue(session as never);
  const manager = {
    getChatHistoryItems: jest.fn(async (scope?: string) =>
      scope === EVERY_CHAT_SCOPE ? [...chats, OLD_PROJECT_CHAT] : []
    ),
    createSession: jest.fn().mockResolvedValue(session),
    getActiveSession: jest.fn((): object | null => fakeSession(true)),
    setActiveSession: jest.fn(),
    closeSession: jest.fn().mockResolvedValue(undefined),
    startNewProjectChat: jest.fn().mockResolvedValue(undefined),
    getWaitingChatIds: jest.fn((): ReadonlySet<string> => new Set()),
    getRunningChatIds: jest.fn((): ReadonlySet<string> => new Set()),
    getAttentionChatIds: jest.fn((): ReadonlySet<string> => new Set()),
  };
  const plugin = {
    app: {} as App,
    activateAgentView: jest.fn().mockResolvedValue(null),
    activateRelevantNotesView: jest.fn().mockResolvedValue(null),
    openCopilotSettings: jest.fn(),
    loadChatById: jest.fn().mockResolvedValue(undefined),
  };
  const teammates = { getAgents: () => agents } as unknown as CustomAgentStore;
  return {
    manager,
    plugin,
    teammates,
    load: () =>
      createCopilotSearchHome(plugin, manager as unknown as AgentSessionManager, teammates),
  };
}

function titles(entries: readonly CopilotSearchEntry[]): string[] {
  return entries.map(({ title }) => title);
}

function named(entries: readonly CopilotSearchEntry[], title: string): CopilotSearchEntry {
  const found = entries.find((entry) => entry.title === title);
  if (!found) throw new Error(`No entry ${title}`);
  return found;
}

async function run(entry: CopilotSearchEntry): Promise<void> {
  entry.run(OWNER_WINDOW);
  await jest.runAllTimersAsync();
}

describe("copilotSearchSources", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    openedModals.length = 0;
    jest.useFakeTimers({ now: NOW });
    jest.mocked(getCustomAgentsGate).mockReturnValue("full");
    jest.mocked(agentSetupProblem).mockReturnValue(null);
    jest.mocked(agentBackend).mockReturnValue({ backendId: "claude" });
    withAgentMode({ defaultTeammate: "maya" });
    jest.mocked(getCachedProjectRecords).mockReturnValue([FALL_LAUNCH, ARCHIVED_PROJECT, KYOTO]);
    jest
      .mocked(getCachedProjectRecordById)
      .mockImplementation((id) =>
        [FALL_LAUNCH, ARCHIVED_PROJECT, KYOTO].find((r) => r.project.id === id)
      );
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  describe("createCopilotSearchHome()", () => {
    it(`lists Copilot's five actions with nothing typed: New chat, New teammate, New project, Open Relevant Notes and Copilot settings (${ISSUE})`, async () => {
      const home = await setUp().load();

      expect(titles(home.actions(""))).toEqual([
        "New chat",
        "New teammate",
        "New project",
        "Open Relevant Notes",
        "Copilot settings",
      ]);
      expect(home.actions("")[0].meta).toBe("Action");
    });

    it(`lists every chat that is not archived with nothing typed, newest last message first, with no limit on how many (${ISSUE})`, async () => {
      const home = await setUp().load();

      expect(titles(home.chats(""))).toEqual([
        "What to cut from the launch video",
        "Launch video plan",
        "Launch retro",
        "Pricing page copy",
      ]);
    });

    it(`lists every matching chat and every chat with nothing typed, however many there are (${ISSUE})`, async () => {
      const many = Array.from({ length: 30 }, (_, i) => chat(`Note ${i}`, (i + 1) * MINUTE));
      const home = await setUp(many).load();

      expect(home.chats("note")).toHaveLength(30);
      expect(home.chats("")).toHaveLength(31);
    });

    it(`matches the typed words against every chat's title in one load of every chat, archived ones included, marking as archived only the chats the home lists under Archive, so an archived project's chats stay current as on the home (${ISSUE})`, async () => {
      const { manager, load } = setUp();
      const home = await load();

      const matches = home.chats("launch");

      expect(manager.getChatHistoryItems.mock.calls).toEqual([[EVERY_CHAT_SCOPE]]);
      expect(titles(matches)).toEqual([
        "What to cut from the launch video",
        "Launch video plan",
        "Launch retro",
        "Launch email draft",
      ]);
      expect(matches.map(({ project, archived }) => ({ project, archived }))).toEqual([
        { project: null, archived: false },
        { project: "Fall launch", archived: false },
        { project: "Old launch", archived: false },
        { project: null, archived: true },
      ]);
    });

    it(`orders matching chats by their last message from either side, newest first, with archived chats in time order among the others rather than after them, not by when a chat was last opened (${ISSUE})`, async () => {
      const recentArchived = chat("Zebra email", 3 * DAY, {
        archivedAt: NOW - DAY,
        lastMessageAt: NOW - MINUTE,
      });
      const openedToday = chat("Zebra notes", 5 * DAY, { lastAccessedAt: new Date(NOW) });
      const answered = chat("Zebra plan", 5 * DAY, { lastReplyAt: NOW - DAY });
      const home = await setUp([openedToday, answered, recentArchived]).load();

      expect(titles(home.chats("zebra"))).toEqual(["Zebra email", "Zebra plan", "Zebra notes"]);
    });

    it(`puts an archived chat after the other chats whose last message has the same time, and orders chats of the same time the same way every time (${ISSUE})`, async () => {
      const archived = chat("Zebra email", DAY, { archivedAt: NOW });
      const sameMomentB = chat("Zebra plan B", DAY);
      const sameMomentA = chat("Zebra plan A", DAY);
      const home = await setUp([archived, sameMomentB, sameMomentA]).load();

      expect(titles(home.chats("zebra"))).toEqual(["Zebra plan A", "Zebra plan B", "Zebra email"]);
    });

    it(`shows a chat with its teammate's face, its project, how long ago its last message was, and a preview naming the teammate, the project and that time over its saved last message (${ISSUE})`, async () => {
      const cutInFall = { ...CUT_VIDEO, projectId: "fall", lastMessageAt: NOW - 2 * MINUTE };
      const home = await setUp([cutInFall]).load();

      const [cut] = home.chats("cut");
      render(<>{cut.icon}</>);

      expect(screen.getByRole("img", { hidden: true }).getAttribute("src")).toBe(MAYA.faceSrc);
      expect(cut).toMatchObject({
        project: "Fall launch",
        time: "2m",
        meta: "Maya · Fall launch · 2 minutes ago",
        body: "Cut the settings tour and the second demo.",
        bodyFaded: false,
      });
    });

    it(`gives a chat's age by one rule on its row and in its preview, so 60 days reads 2mo and 2 months ago (${ISSUE})`, async () => {
      const old = chat("What to cut from the launch video", 60 * DAY, { agent: "maya" });
      const [cut] = (await setUp([old]).load()).chats("cut");

      expect(cut.time).toBe("2mo");
      expect(cut.meta).toBe("Maya · 2 months ago");
    });

    it(`says a chat needs the user in its preview while it waits for them (${ISSUE})`, async () => {
      const waiting = chat("Approve the edit", MINUTE);
      const { manager, load } = setUp([waiting]);
      manager.getWaitingChatIds.mockReturnValue(new Set([waiting.id]));

      expect((await load()).chats("approve")[0].meta).toBe("Copilot · 1 minute ago · needs you");
    });

    it(`says a chat that replied while the user was elsewhere needs them in its preview, as the home groups it (${ISSUE})`, async () => {
      const replied = chat("Ready reply check", MINUTE, { unread: true });
      const home = await setUp([replied]).load();

      expect(home.chats("ready")[0].meta).toBe("Copilot · 1 minute ago · needs you");
    });

    it(`names Copilot in the preview of a chat with no teammate, and for a chat with no saved last message says in a faded line that an older version of Copilot answered it last (${ISSUE})`, async () => {
      const home = await setUp().load();

      const [pricing] = home.chats("pricing");

      expect(pricing.meta).toBe("Copilot · 2 days ago");
      expect(pricing).toMatchObject({
        body: "No preview for this chat. It was last answered in an older version of Copilot.",
        bodyFaded: true,
      });
    });

    it(`shows a saved request for the user as the last message only while the chat still waits for them, as the home's chat card does, and no older-version line once it stops waiting (${ISSUE})`, async () => {
      const request = { kind: "waiting" as const, text: "May I edit Plan.md?", images: [] };
      const asked = chat("Approve the edit", MINUTE, { reply: request });
      const { manager, load } = setUp([asked]);

      expect((await load()).chats("approve")[0].body).toBeNull();
      manager.getWaitingChatIds.mockReturnValue(new Set([asked.id]));
      expect((await load()).chats("approve")[0].body).toBe("May I edit Plan.md?");
    });

    it(`shows no older-version line for a chat whose saved last message has no text, as a reply of images only (${ISSUE})`, async () => {
      const images = { kind: "reply" as const, text: "", images: ["Pictures/chart.png"] };
      const home = await setUp([chat("Draw the chart", MINUTE, { reply: images })]).load();

      expect(home.chats("chart")[0].body).toBeNull();
    });

    it(`opens a chosen chat in Copilot Chat with the cursor in its input, which the window would otherwise leave on the input of the chat it replaces (${ISSUE})`, async () => {
      const { plugin, load } = setUp();
      const home = await load();

      await run(home.chats("email")[0]);

      expect(plugin.activateAgentView).toHaveBeenCalledWith(false, true);
      expect(plugin.loadChatById).toHaveBeenCalledWith(EMAIL_DRAFT.id);
      expect(plugin.activateAgentView.mock.invocationCallOrder[0]).toBeLessThan(
        plugin.loadChatById.mock.invocationCallOrder[0]
      );
    });

    it(`for typed words lists only Copilot's own actions whose names match, with no action built from the words or from a project (${ISSUE})`, async () => {
      const home = await setUp().load();

      expect(home.actions("launch")).toEqual([]);
      expect(titles(home.actions("new"))).toEqual(["New chat", "New teammate", "New project"]);
      expect(home.actions("zebra crossing")).toEqual([]);
    });

    it(`describes each action in its preview, naming who a new chat is with: the default teammate for New chat (${ISSUE})`, async () => {
      const home = await setUp().load();
      const bodies = Object.fromEntries(home.actions("").map(({ title, body }) => [title, body]));

      expect(bodies).toEqual({
        "New chat": "Starts a chat with Maya.",
        "New teammate":
          "Makes a teammate with its own name, face and instruction, then starts a chat with it.",
        "New project": "Makes a project and starts a chat in it.",
        "Open Relevant Notes": "Shows the notes related to the note you have open.",
        "Copilot settings": "Opens Copilot settings.",
      });
    });

    it(`from inside a chat, names in New chat's preview and starts the chat where the home starts its next one: with the default teammate, in the project of the last chat started (${ISSUE})`, async () => {
      withAgentMode({ defaultTeammate: "maya", lastProject: "fall" });
      const { manager, load } = setUp();
      const home = await load();

      expect(named(home.actions(""), "New chat").body).toBe(
        "Starts a chat with Maya in Fall launch."
      );
      await run(named(home.actions(""), "New chat"));
      expect(manager.createSession).toHaveBeenCalledWith(
        "claude",
        "fall",
        undefined,
        undefined,
        "maya"
      );
      expect(manager.setActiveSession).toHaveBeenCalledWith("new-session");
    });

    it(`from inside a chat, names no project when the last chat's project has since been archived (${ISSUE})`, async () => {
      withAgentMode({ defaultTeammate: "maya", lastProject: "old" });
      const home = await setUp().load();

      expect(named(home.actions(""), "New chat").body).toBe("Starts a chat with Maya.");
    });

    it(`on the home's empty chat, names its teammate and project in New chat's preview and starts New chat there as a new chat shown in the empty chat's place, so the home shows it with the cursor in its input even from All chats (${ISSUE})`, async () => {
      const { plugin, manager, load } = setUp(undefined, { agents: [MAYA, COCO] });
      manager.getActiveSession.mockReturnValue(HOME_EMPTY_CHAT);
      const home = await load();

      expect(named(home.actions(""), "New chat").body).toBe(
        "Starts a chat with Coco in Fall launch."
      );
      await run(named(home.actions(""), "New chat"));

      expect(plugin.activateAgentView).toHaveBeenCalledWith(false, true);
      expect(manager.createSession).toHaveBeenCalledWith(
        "claude",
        "fall",
        undefined,
        undefined,
        "coco"
      );
      expect(manager.setActiveSession).toHaveBeenCalledWith("new-session");
      expect(manager.closeSession).toHaveBeenCalledWith("home-chat");
    });

    it(`starts New chat with Copilot when the default teammate cannot run on this device, as the home does (${COPILOT_DEFAULT_ISSUE})`, async () => {
      const gone = { ...MAYA, model: { baseModelId: "gone" } } as CustomAgent;
      jest
        .mocked(agentSetupProblem)
        .mockImplementation((_, model) =>
          model === gone.model ? { kind: "model", modelName: "gone" } : null
        );
      const { manager, load } = setUp(undefined, { agents: [gone, COCO] });
      const home = await load();

      expect(named(home.actions(""), "New chat").body).toBe("Starts a chat with Copilot.");
      await run(named(home.actions(""), "New chat"));
      expect(manager.createSession).toHaveBeenCalledWith(
        undefined,
        "__global__",
        undefined,
        undefined,
        undefined
      );
    });

    it(`names the default teammate, not the first one, in New chat's preview (${ISSUE})`, async () => {
      const home = await setUp(undefined, { agents: [COCO, MAYA] }).load();

      expect(named(home.actions(""), "New chat").body).toBe("Starts a chat with Maya.");
    });

    it(`names Copilot in New chat's preview with no default teammate saved, with no teammates, or while Copilot Teammates is not available to this license (${COPILOT_DEFAULT_ISSUE})`, async () => {
      withAgentMode({});
      const noDefault = await setUp().load();
      expect(named(noDefault.actions(""), "New chat").body).toBe("Starts a chat with Copilot.");

      withAgentMode({ defaultTeammate: "maya" });
      const none = await setUp(undefined, { agents: [] }).load();
      expect(named(none.actions(""), "New chat").body).toBe("Starts a chat with Copilot.");

      jest.mocked(getCustomAgentsGate).mockReturnValue("locked");
      const locked = await setUp().load();
      expect(named(locked.actions(""), "New chat").body).toBe("Starts a chat with Copilot.");
    });

    it("shows Open Relevant Notes with the Relevant notes icon", async () => {
      const home = await setUp().load();

      const { container } = render(<>{named(home.actions(""), "Open Relevant Notes").icon}</>);

      expect(container.querySelector("svg")?.classList).toContain("lucide-waypoints");
    });

    it(`leaves out New teammate while Copilot Teammates is not available to this license (${ISSUE})`, async () => {
      jest.mocked(getCustomAgentsGate).mockReturnValue("locked");

      const home = await setUp().load();

      expect(titles(home.actions(""))).not.toContain("New teammate");
    });

    it(`starts New chat with the default teammate, and with Copilot when there is no teammate, and has Copilot Chat focus its input (${ISSUE})`, async () => {
      const withMaya = setUp();
      await run(named((await withMaya.load()).actions(""), "New chat"));
      expect(withMaya.plugin.activateAgentView).toHaveBeenCalledWith(false, true);
      expect(withMaya.manager.createSession).toHaveBeenCalledWith(
        "claude",
        "__global__",
        undefined,
        undefined,
        "maya"
      );

      const alone = setUp(undefined, { agents: [] });
      await run(named((await alone.load()).actions(""), "New chat"));
      expect(alone.manager.createSession).toHaveBeenCalledWith(
        undefined,
        "__global__",
        undefined,
        undefined,
        undefined
      );
    });

    it(`lists every teammate with nothing typed and the teammates whose names match typed words, each as its face, its name and its description (${ISSUE})`, async () => {
      const home = await setUp(undefined, { agents: [MAYA, COCO] }).load();

      expect(titles(home.teammates(""))).toEqual(["Maya", "Coco"]);
      const [coco] = home.teammates("co");
      render(<>{coco.icon}</>);
      expect(screen.getByRole("img", { hidden: true }).getAttribute("src")).toBe(COCO.faceSrc);
      expect(coco).toMatchObject({
        title: "Coco",
        subtitle: "Writes launch posts and the newsletter",
        meta: "Teammate · Writes launch posts and the newsletter",
        body: "Starts a new chat with Coco.",
      });
    });

    it(`lists no teammates while Copilot Teammates is not available to this license (${ISSUE})`, async () => {
      jest.mocked(getCustomAgentsGate).mockReturnValue("locked");

      expect((await setUp(undefined, { agents: [MAYA, COCO] }).load()).teammates("")).toEqual([]);
    });

    it(`lists every active project, oldest first as the project picker does, and the projects whose names match typed words, naming in each preview the teammate a new chat there starts with (${ISSUE})`, async () => {
      const home = await setUp().load();

      expect(titles(home.projects(""))).toEqual(["Trip to Kyoto", "Fall launch"]);
      expect(home.projects("fall")).toEqual([
        expect.objectContaining({
          title: "Fall launch",
          meta: "Project",
          body: "Starts a new chat in Fall launch with Maya.",
        }),
      ]);
    });

    it(`starts a new chat with a picked teammate on the home, in the project the home starts chats in, and has Copilot Chat focus its input (${ISSUE})`, async () => {
      withAgentMode({ defaultTeammate: "maya", lastProject: "fall" });
      const { plugin, manager, load } = setUp(undefined, { agents: [MAYA, COCO] });
      const home = await load();

      await run(named(home.teammates(""), "Coco"));

      expect(plugin.activateAgentView).toHaveBeenCalledWith(false, true);
      expect(rememberLastProject).toHaveBeenCalledWith("fall");
      expect(manager.createSession).toHaveBeenCalledWith(
        "claude",
        "fall",
        undefined,
        undefined,
        "coco"
      );
      expect(manager.setActiveSession).toHaveBeenCalledWith("new-session");
      expect(manager.closeSession).not.toHaveBeenCalled();
    });

    it(`starts a new chat in a picked project with the teammate the home has picked, makes it the project the home starts new chats in only once the new chat is the one shown, so the home does not move its previous empty chat there too, and lets that chat go (${ISSUE})`, async () => {
      const { plugin, manager, load } = setUp(undefined, { agents: [MAYA, COCO] });
      manager.getActiveSession.mockReturnValue(HOME_EMPTY_CHAT);
      const home = await load();

      expect(named(home.projects(""), "Trip to Kyoto").body).toBe(
        "Starts a new chat in Trip to Kyoto with Coco."
      );
      await run(named(home.projects(""), "Trip to Kyoto"));

      expect(plugin.activateAgentView).toHaveBeenCalledWith(false, true);
      expect(rememberLastProject).toHaveBeenCalledWith("kyoto");
      expect(manager.createSession).toHaveBeenCalledWith(
        "claude",
        "kyoto",
        undefined,
        undefined,
        "coco"
      );
      const order = (mock: jest.Mock) => mock.mock.invocationCallOrder[0];
      expect(order(manager.createSession)).toBeLessThan(order(jest.mocked(rememberLastProject)));
      expect(order(jest.mocked(rememberLastProject))).toBeLessThan(order(manager.setActiveSession));
      expect(manager.closeSession).toHaveBeenCalledWith("home-chat");
    });

    it("runs Open Relevant Notes and Copilot settings through Copilot's own commands, opening settings in the window the search was in", async () => {
      const { plugin, load } = setUp();
      const actions = (await load()).actions("");

      await run(named(actions, "Open Relevant Notes"));
      await run(named(actions, "Copilot settings"));

      expect(plugin.activateRelevantNotesView).toHaveBeenCalled();
      expect(plugin.openCopilotSettings).toHaveBeenCalledWith(OWNER_WINDOW);
    });

    it("opens the New teammate dialog, and starts a chat with the teammate it creates", async () => {
      const { plugin, teammates, load } = setUp();

      await run(named((await load()).actions(""), "New teammate"));
      const options = jest.mocked(CreateAgentModal).mock.calls[0][1];
      expect(options.store).toBe(teammates);
      options.onCreated("maya");
      await jest.runAllTimersAsync();

      expect(plugin.activateAgentView).toHaveBeenCalled();
      expect(startCustomAgentChat).toHaveBeenCalledWith(expect.anything(), MAYA);
    });

    it(`asks for a project name from New project, then creates the project, makes it the project the home starts new chats in, enters it and shows Copilot Chat (${ISSUE})`, async () => {
      const { plugin, manager, load } = setUp();

      await run(named((await load()).actions(""), "New project"));
      const close = jest.fn();
      render(openedModals[0].renderContent(close));
      fireEvent.change(screen.getByPlaceholderText("Project name"), {
        target: { value: "Spring launch" },
      });
      fireEvent.click(screen.getByRole("button", { name: "Create" }));
      await act(() => jest.runAllTimersAsync());

      expect(createNamedProject).toHaveBeenCalledWith(plugin.app, "Spring launch");
      expect(rememberLastProject).toHaveBeenCalledWith("spring");
      expect(manager.startNewProjectChat).toHaveBeenCalledWith("spring");
      expect(jest.mocked(rememberLastProject).mock.invocationCallOrder[0]).toBeLessThan(
        manager.startNewProjectChat.mock.invocationCallOrder[0]
      );
      expect(plugin.activateAgentView).toHaveBeenCalled();
      expect(close).toHaveBeenCalled();
    });
  });
  describe("openNewTeammateDialog()", () => {
    it("opens the New teammate dialog on the teammate store, then shows Copilot Chat and starts a chat with the teammate it creates", async () => {
      const { plugin, manager, teammates } = setUp();

      openNewTeammateDialog(plugin, manager as unknown as AgentSessionManager, teammates);
      const options = jest.mocked(CreateAgentModal).mock.calls[0][1];
      expect(options.store).toBe(teammates);
      options.onCreated("maya");
      await jest.runAllTimersAsync();

      expect(plugin.activateAgentView).toHaveBeenCalled();
      expect(startCustomAgentChat).toHaveBeenCalledWith(manager, MAYA);
    });

    it("starts no chat when the created teammate can't be found", async () => {
      const { plugin, manager } = setUp();
      const empty = { getAgents: () => [] } as unknown as CustomAgentStore;

      openNewTeammateDialog(plugin, manager as unknown as AgentSessionManager, empty);
      jest.mocked(CreateAgentModal).mock.calls[0][1].onCreated("maya");
      await jest.runAllTimersAsync();

      expect(startCustomAgentChat).not.toHaveBeenCalled();
    });
  });
});
