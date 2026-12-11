import { startCustomAgentChat } from "@/agents/agentMode/agentChats";
import type { CustomAgentStore } from "@/agents/CustomAgentStore";
import { getCustomAgentsGate } from "@/agents/customAgentsGate";
import { AgentFace } from "@/agents/ui/AgentFace";
import { CreateAgentModal } from "@/agents/ui/CreateAgentModal";
import { listBackendDescriptors } from "@/agentMode/backends/registry";
import type { AgentSessionManager } from "@/agentMode/session/AgentSessionManager";
import { EVERY_CHAT_SCOPE } from "@/agentMode/session/types";
import { buildAgentModelChoices } from "@/agentMode/ui/agentModelPickerHelpers";
import { needsYou } from "@/agentMode/ui/home/homeChatGroups";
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
import { AgentProjectCreateForm, createNamedProject } from "@/projects/ui/AgentProjectCreateForm";
import { getSettings } from "@/settings/model";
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
  | "app"
  | "newAgentChat"
  | "activateAgentView"
  | "activateRelevantNotesView"
  | "openCopilotSettings"
  | "loadChatById"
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

function isArchived(chat: ChatHistoryItem): boolean {
  return chat.archivedAt !== undefined;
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
  // A new chat starts in the project the home has open, so New chat's previews name it.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1142
  const openProject = getCachedProjectRecordById(manager.getActiveProjectId())?.project.name;
  const newChatWho = openProject ? `Copilot in ${openProject}` : "Copilot";
  const teammateBySlug = new Map(teammates.getAgents().map((agent) => [agent.slug, agent]));
  const live = {
    waiting: manager.getWaitingChatIds(),
    running: manager.getRunningChatIds(),
    attention: manager.getAttentionChatIds(),
  };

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
        ...(needsYou(chat, live) ? ["needs you"] : []),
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
      `Starts a chat with ${newChatWho}. Type a message here to send it as the chat's first message.`,
      () => plugin.newAgentChat()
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
          const projectId = await createNamedProject(plugin.app, name);
          // The home moves its empty chat to the project its next chat starts in, so the new project is made that one first.
          // https://github.com/Brevilabs/obsidian-copilot-private/issues/1142
          rememberLastProject(projectId);
          await manager.enterProject(projectId);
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
      `Starts a chat with ${newChatWho} and sends “${words}”.`,
      async () => {
        await plugin.activateAgentView(false, true);
        const session = await manager.createSession();
        await session.ready;
        manager.getChatUIState(session.internalId)?.sendMessage(words);
      }
    );

  const newChatIn = (project: ProjectConfig) =>
    action(
      `new-chat-in:${project.id}`,
      <Folder className={ICON_CLASS} />,
      `New chat in ${project.name}`,
      `Starts a chat with Copilot in ${project.name}.`,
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
