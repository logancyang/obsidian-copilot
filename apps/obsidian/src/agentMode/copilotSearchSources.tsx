import {
  agentBackend,
  agentSetupProblem,
  startCustomAgentChat,
} from "@/agents/agentMode/agentChats";
import type { CustomAgent, CustomAgentStore } from "@/agents/CustomAgentStore";
import { getCustomAgentsGate } from "@/agents/customAgentsGate";
import { AgentFace } from "@/agents/ui/AgentFace";
import { CreateAgentModal } from "@/agents/ui/CreateAgentModal";
import { defaultTeammate } from "@/agents/ui/useAgentHomeSelection";
import { listBackendDescriptors } from "@/agentMode/backends/registry";
import type { AgentSession } from "@/agentMode/session/AgentSession";
import type { AgentSessionManager } from "@/agentMode/session/AgentSessionManager";
import { GLOBAL_SCOPE } from "@/agentMode/session/scope";
import { EVERY_CHAT_SCOPE } from "@/agentMode/session/types";
import { buildAgentModelChoices } from "@/agentMode/ui/agentModelPickerHelpers";
import { splitQuietChats } from "@/agentMode/ui/home/homeChatGroups";
import { bookmarkedChatIds } from "@/agentMode/ui/hooks/useBookmarkedChatIds";
import type { ProjectConfig } from "@/aiParams";
import type { ChatHistoryItem } from "@/components/chat-components/ChatHistoryPopover";
import { ReactModal } from "@/components/modals/ReactModal";
import { CopilotBrandIcon } from "@/components/ui/CopilotBrandIcon";
import { logError } from "@/logger";
import type CopilotPlugin from "@/main";
import type { CopilotSearchHome } from "@/miyo/CopilotSearchModal";
import type { CopilotSearchEntry } from "@/miyo/ui/CopilotSearchDialog";
import { rememberLastProject } from "@/projects/newChatProject";
import { getCachedProjectRecordById, getCachedProjectRecords } from "@/projects/state";
import {
  AgentProjectCreateForm,
  createProjectAndEnter,
} from "@/projects/ui/AgentProjectCreateForm";
import { autoArchiveMs, getSettings } from "@/settings/model";
import { formatCompactRelativeTime } from "@/utils/formatRelativeTime";
import { Folder, MessageSquarePlus, Plus, Settings, Waypoints } from "lucide-react";
import { DateTime } from "luxon";
import { type App, Notice } from "obsidian";
import React, { type ReactElement } from "react";

export const ARCHIVED_CHAT_TAG = "Archived";
const RECENT_CHATS_SHOWN = 5;
// A one-letter query can match thousands of chats and every listed row renders, so the window lists the newest matches only.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/1142
const MATCHING_CHATS_SHOWN = 20;
const NO_TAGS: readonly string[] = Object.freeze([]);
const ICON_CLASS = "tw-size-4";

type SearchPlugin = Pick<
  CopilotPlugin,
  "app" | "activateAgentView" | "activateRelevantNotesView" | "openCopilotSettings" | "loadChatById"
>;

class NewProjectModal extends ReactModal {
  constructor(
    app: App,
    private readonly create: (name: string) => Promise<void>
  ) {
    super(app, "New project");
  }

  protected renderContent(close: () => void): ReactElement {
    return (
      <AgentProjectCreateForm
        onSave={async ({ name }) => {
          await this.create(name);
          close();
        }}
        onCancel={close}
      />
    );
  }
}

function reportFailure(what: string): (error: unknown) => void {
  return (error) => {
    logError(`[Copilot search] Could not ${what}`, error);
    new Notice(`Could not ${what}. Check the Copilot log.`);
  };
}

function action(
  id: string,
  icon: React.ReactNode,
  title: string,
  body: string,
  run: (ownerWindow: Window) => unknown
): CopilotSearchEntry {
  return {
    id,
    icon,
    title,
    tags: NO_TAGS,
    time: null,
    meta: "Action",
    body,
    run: (ownerWindow) =>
      void (async () => run(ownerWindow))().catch(reportFailure(`run ${title}`)),
  };
}

function includes(name: string, query: string): boolean {
  return name.toLowerCase().includes(query.toLowerCase());
}

export async function createCopilotSearchHome(
  plugin: SearchPlugin,
  manager: AgentSessionManager,
  teammates: CustomAgentStore
): Promise<CopilotSearchHome> {
  const projects = getCachedProjectRecords()
    .map(({ project }) => project)
    .filter((project) => project.archivedAt === undefined);
  const chats = [...(await manager.getChatHistoryItems(EVERY_CHAT_SCOPE))].sort(
    (a, b) => b.lastAccessedAt.getTime() - a.lastAccessedAt.getTime() || a.id.localeCompare(b.id)
  );
  const settings = getSettings();
  const { agentMode } = settings;
  // A chat counts as archived wherever the home lists it under History, so one quiet for the auto-archive duration does too.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1142
  const aged = new Set(
    splitQuietChats(
      chats,
      Date.now(),
      manager.getRunningChatIds(),
      bookmarkedChatIds(plugin.app, chats),
      autoArchiveMs(agentMode)
    ).aged.map(({ id }) => id)
  );
  const isArchived = (chat: ChatHistoryItem) => chat.archivedAt !== undefined || aged.has(chat.id);
  const agents = teammates.getAgents();
  const teammateBySlug = new Map(agents.map((agent) => [agent.slug, agent]));
  // A new chat from the window starts where the home starts its next one: with the default teammate, or the next that can run here, in the project of the last chat started.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1142
  const homeTeammate =
    getCustomAgentsGate() === "full"
      ? [teammateBySlug.get(defaultTeammate(agentMode, agents) ?? ""), ...agents].find(
          (agent) => agent && !agentSetupProblem(settings, agent.model)
        )
      : undefined;
  const homeProjectId = projects.find(({ id }) => id === agentMode.lastProject)?.id ?? GLOBAL_SCOPE;
  // On the home's empty chat the teammate and project above its input are already picked, so the window keeps that chat.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1142
  const active = manager.getActiveSession();
  const homeChat = active?.hasUserVisibleMessages() === false ? active : null;
  const startNewChat = async (): Promise<AgentSession> => {
    await plugin.activateAgentView(false, !homeChat);
    if (homeChat) return homeChat;
    const { backendId, seed } = homeTeammate ? agentBackend(manager, homeTeammate) : {};
    const session = await manager.createSession(
      backendId,
      homeProjectId,
      seed,
      undefined,
      homeTeammate?.slug
    );
    manager.setActiveSession(session.internalId);
    return session;
  };
  const newChatWho = (teammate: CustomAgent | undefined, projectId: string) => {
    const project = getCachedProjectRecordById(projectId)?.project.name;
    return `${teammate?.name ?? "Copilot"}${project ? ` in ${project}` : ""}`;
  };
  const newChatWhere = homeChat
    ? newChatWho(teammateBySlug.get(homeChat.agentSlug ?? ""), homeChat.projectId)
    : newChatWho(homeTeammate, homeProjectId);

  const chatEntry = (chat: ChatHistoryItem): CopilotSearchEntry => {
    const teammate = chat.agent ? teammateBySlug.get(chat.agent) : undefined;
    const project = chat.projectId && getCachedProjectRecordById(chat.projectId)?.project.name;
    return {
      id: chat.id,
      icon: teammate ? (
        <AgentFace src={teammate.faceSrc} size="s" />
      ) : (
        <CopilotBrandIcon className={ICON_CLASS} />
      ),
      title: chat.title,
      tags: [...(project ? [project] : []), ...(isArchived(chat) ? [ARCHIVED_CHAT_TAG] : [])],
      time: formatCompactRelativeTime(chat.lastAccessedAt.getTime()),
      meta: [
        teammate?.name ?? "Copilot",
        DateTime.fromJSDate(chat.lastAccessedAt).toRelative(),
        ...(chat.needsAttention ? ["needs you"] : []),
      ].join(" · "),
      body: chat.reply?.text || null,
      run: () => void plugin.loadChatById(chat.id).catch(reportFailure("open the chat")),
    };
  };

  const openNewTeammate = () =>
    new CreateAgentModal(plugin.app, {
      store: teammates,
      models: buildAgentModelChoices({
        manager,
        descriptors: listBackendDescriptors(),
        settings: getSettings(),
      }),
      onCreated: (slug) => {
        const agent = teammates.getAgents().find((candidate) => candidate.slug === slug);
        if (!agent) return;
        void plugin
          .activateAgentView()
          .then(() => startCustomAgentChat(manager, agent))
          .catch(reportFailure(`start a chat with ${agent.name}`));
      },
    }).open();

  const ownActions = [
    action(
      "new-chat",
      <MessageSquarePlus className={ICON_CLASS} />,
      "New chat",
      `Starts a chat with ${newChatWhere}. Type a message here to send it as the chat's first message.`,
      startNewChat
    ),
    // A license without Copilot Teammates cannot make a teammate, so the window offers New teammate only when the feature is there.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/1142
    ...(getCustomAgentsGate() === "full"
      ? [
          action(
            "new-teammate",
            <Plus className={ICON_CLASS} />,
            "New teammate",
            "Makes a teammate with its own name, face and instruction, then starts a chat with it.",
            openNewTeammate
          ),
        ]
      : []),
    action(
      "new-project",
      <Folder className={ICON_CLASS} />,
      "New project",
      "Makes a project and starts a chat in it.",
      () =>
        new NewProjectModal(plugin.app, async (name) => {
          await createProjectAndEnter(plugin.app, manager, name);
          await plugin.activateAgentView();
        }).open()
    ),
    action(
      "open-relevant-notes",
      <Waypoints className={ICON_CLASS} />,
      "Open Relevant Notes",
      "Shows the notes related to the note you have open.",
      () => plugin.activateRelevantNotesView()
    ),
    action(
      "copilot-settings",
      <Settings className={ICON_CLASS} />,
      "Copilot settings",
      "Opens Copilot settings.",
      (ownerWindow) => plugin.openCopilotSettings(ownerWindow)
    ),
  ];

  const newChatWith = (words: string) =>
    action(
      `new-chat:${words}`,
      <MessageSquarePlus className={ICON_CLASS} />,
      `New chat: ${words}`,
      `Starts a chat with ${newChatWhere} and sends “${words}”.`,
      async () => {
        const session = await startNewChat();
        await session.ready;
        manager.getChatUIState(session.internalId)?.sendMessage(words);
      }
    );

  const newChatIn = (project: ProjectConfig) =>
    action(
      `new-chat-in:${project.id}`,
      <Folder className={ICON_CLASS} />,
      `New chat in ${project.name}`,
      `Starts a chat with ${newChatWho(homeTeammate, project.id)}.`,
      async () => {
        await plugin.activateAgentView(false, true);
        // The home moves a new chat to the project its next chat starts in, so the project is made that one first.
        // https://github.com/Brevilabs/obsidian-copilot-private/issues/1142
        rememberLastProject(project.id);
        await manager.openProjectLanding(project.id);
      }
    );

  const current = chats.filter((chat) => !isArchived(chat));
  const archived = chats.filter(isArchived);
  const matching = (query: string) =>
    [...current, ...archived].filter(({ title }) => includes(title, query));

  return {
    chats: (query) =>
      (query
        ? matching(query).slice(0, MATCHING_CHATS_SHOWN)
        : current.slice(0, RECENT_CHATS_SHOWN)
      ).map(chatEntry),
    actions: (query) =>
      query
        ? [
            ...ownActions.filter(({ title }) => includes(title, query)),
            newChatWith(query),
            ...projects.filter(({ name }) => includes(name, query)).map(newChatIn),
          ]
        : ownActions,
  };
}
