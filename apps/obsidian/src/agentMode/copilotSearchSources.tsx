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
import type { AgentSessionManager } from "@/agentMode/session/AgentSessionManager";
import { GLOBAL_SCOPE } from "@/agentMode/session/scope";
import { EVERY_CHAT_SCOPE } from "@/agentMode/session/types";
import { buildAgentModelChoices } from "@/agentMode/ui/agentModelPickerHelpers";
import { chatLastMessageAt, homeChatStatus, needsYou } from "@/agentMode/ui/home/homeChatGroups";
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
import { formatCompactRelativeTime, formatRelativeTime } from "@/utils/formatRelativeTime";
import { Folder, MessageSquarePlus, Plus, Settings, Waypoints } from "lucide-react";
import { type App, Notice } from "obsidian";
import React, { type ReactElement } from "react";

export const NO_CHAT_PREVIEW =
  "No preview for this chat. It was last answered in an older version of Copilot.";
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

function reported(
  what: string,
  run: (ownerWindow: Window) => unknown
): (ownerWindow: Window) => void {
  return (ownerWindow) => void (async () => run(ownerWindow))().catch(reportFailure(what));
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
    project: null,
    archived: false,
    time: null,
    meta: "Action",
    body,
    run: reported(`run ${title}`, run),
  };
}

export function openNewTeammateDialog(
  plugin: Pick<CopilotPlugin, "app" | "activateAgentView">,
  manager: AgentSessionManager,
  teammates: CustomAgentStore
): void {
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
  // Archived chats are listed in time order with the others, and only a tie in time puts the archived one after.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1142
  const chats = [...(await manager.getChatHistoryItems(EVERY_CHAT_SCOPE))].sort(
    (a, b) =>
      chatLastMessageAt(b) - chatLastMessageAt(a) ||
      Number(isArchived(a)) - Number(isArchived(b)) ||
      a.id.localeCompare(b.id)
  );
  const settings = getSettings();
  const { agentMode } = settings;
  const agents = teammates.getAgents();
  const teammateBySlug = new Map(agents.map((agent) => [agent.slug, agent]));
  // A new chat from the window starts where the home starts its next one: with the default teammate when it can run here, else Copilot, in the project of the last chat started.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1188
  const savedDefault = teammateBySlug.get(defaultTeammate(agentMode, agents) ?? "");
  const homeTeammate =
    getCustomAgentsGate() === "full" &&
    savedDefault &&
    !agentSetupProblem(settings, savedDefault.model)
      ? savedDefault
      : undefined;
  const homeProjectId = projects.find(({ id }) => id === agentMode.lastProject)?.id ?? GLOBAL_SCOPE;
  // On the home's empty chat the teammate and project above its input are already picked, so a new chat from the window starts with them.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1142
  const active = manager.getActiveSession();
  const homeChat = active?.hasUserVisibleMessages() === false ? active : null;
  const homeWho = homeChat ? teammateBySlug.get(homeChat.agentSlug ?? "") : homeTeammate;
  const homeWhere = homeChat?.projectId ?? homeProjectId;
  // New chat and a teammate or project pick show a new chat on the home, from All chats too, with the cursor in its input, and the home's own empty chat gives way to it.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1142
  const startOnHome = async (teammate: CustomAgent | undefined, projectId: string) => {
    await plugin.activateAgentView(false, true);
    const { backendId, seed } = teammate ? agentBackend(manager, teammate) : {};
    const session = await manager.createSession(
      backendId,
      projectId,
      seed,
      undefined,
      teammate?.slug
    );
    // The home moves the new chat it shows to the remembered project, so the project is remembered in the same step the new chat is shown, after the home's previous chat stops being shown.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/1142
    rememberLastProject(projectId);
    manager.setActiveSession(session.internalId);
    if (homeChat) await manager.closeSession(homeChat.internalId);
  };
  const homeWhereProject = getCachedProjectRecordById(homeWhere)?.project.name;
  const newChatWhere = `${homeWho?.name ?? "Copilot"}${homeWhereProject ? ` in ${homeWhereProject}` : ""}`;
  const live = {
    waiting: manager.getWaitingChatIds(),
    running: manager.getRunningChatIds(),
    attention: manager.getAttentionChatIds(),
  };

  const chatEntry = (chat: ChatHistoryItem): CopilotSearchEntry => {
    const teammate = chat.agent ? teammateBySlug.get(chat.agent) : undefined;
    const project = chat.projectId && getCachedProjectRecordById(chat.projectId)?.project.name;
    const lastMessageAt = chatLastMessageAt(chat);
    const status = homeChatStatus(chat, live);
    // A saved request outlives the agent that asked it, so as on the home's chat card it shows only while the chat still waits.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/1142
    const reply = chat.reply?.kind === "waiting" && status !== "waiting" ? undefined : chat.reply;
    return {
      id: chat.id,
      icon: teammate ? (
        <AgentFace src={teammate.faceSrc} size="s" />
      ) : (
        <CopilotBrandIcon className={ICON_CLASS} />
      ),
      title: chat.title,
      project: project || null,
      archived: isArchived(chat),
      time: formatCompactRelativeTime(lastMessageAt),
      meta: [
        teammate?.name ?? "Copilot",
        ...(project ? [project] : []),
        // The row's short age and the preview's long one read the same number, so a 60-day-old chat is not 2mo and 1 month ago at once.
        // https://github.com/Brevilabs/obsidian-copilot-private/issues/1142
        formatRelativeTime(lastMessageAt),
        ...(needsYou(chat, live) ? ["needs you"] : []),
      ].join(" · "),
      // A chat last answered before Copilot saved each chat's last message has none to show, and the window never loads the chat to find one.
      // https://github.com/Brevilabs/obsidian-copilot-private/issues/1142
      body: chat.reply ? reply?.text || null : NO_CHAT_PREVIEW,
      bodyFaded: !chat.reply,
      // The window closes onto the input of the chat it was opened from, which the picked chat replaces.
      // https://github.com/Brevilabs/obsidian-copilot-private/issues/1142
      run: () =>
        void plugin
          .activateAgentView(false, true)
          .then(() => plugin.loadChatById(chat.id))
          .catch(reportFailure("open the chat")),
    };
  };

  const ownActions = [
    action(
      "new-chat",
      <MessageSquarePlus className={ICON_CLASS} />,
      "New chat",
      `Starts a chat with ${newChatWhere}.`,
      () => startOnHome(homeWho, homeWhere)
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
            () => openNewTeammateDialog(plugin, manager, teammates)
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
          await manager.startNewProjectChat(projectId);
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

  const teammateEntries = (getCustomAgentsGate() === "full" ? agents : []).map(
    (agent): CopilotSearchEntry => ({
      id: `teammate:${agent.slug}`,
      icon: <AgentFace src={agent.faceSrc} size="s" />,
      title: agent.name,
      subtitle: agent.title || undefined,
      project: null,
      archived: false,
      time: null,
      meta: ["Teammate", agent.title].filter(Boolean).join(" · "),
      body: `Starts a new chat with ${agent.name}.`,
      run: reported(`start a chat with ${agent.name}`, () => startOnHome(agent, homeWhere)),
    })
  );
  const projectEntries = [...projects]
    .sort((a, b) => a.created - b.created)
    .map(
      (project): CopilotSearchEntry => ({
        id: `project:${project.id}`,
        icon: <Folder className={ICON_CLASS} />,
        title: project.name,
        project: null,
        archived: false,
        time: null,
        meta: "Project",
        body: `Starts a new chat in ${project.name} with ${homeWho?.name ?? "Copilot"}.`,
        run: reported(`start a chat in ${project.name}`, () => startOnHome(homeWho, project.id)),
      })
    );

  const chatEntries = chats.map(chatEntry);

  return {
    chats: (query) =>
      chatEntries.filter((entry) => (query ? includes(entry.title, query) : !entry.archived)),
    actions: (query) => ownActions.filter(({ title }) => includes(title, query)),
    teammates: (query) => teammateEntries.filter(({ title }) => includes(title, query)),
    projects: (query) => projectEntries.filter(({ title }) => includes(title, query)),
  };
}
