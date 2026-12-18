import {
  agentSetupReason,
  agentToSetUpBeforeChat,
  deleteAgentAndArchiveChats,
  listAgentChatsToArchive,
  startCustomAgentChat,
  type AgentSetupProblem,
  type DeleteAgentResult,
} from "@/agents/agentMode/agentChats";
import type { HiddenAgentChats } from "@/agents/agentMode/hiddenAgentChats";
import { openAgentFile } from "@/agents/agentMode/memorySaveCards";
import { useAgentProfileFacts } from "@/agents/agentMode/ui/useAgentProfileFacts";
import type { CustomAgent, CustomAgentStore } from "@/agents/CustomAgentStore";
import { useCustomAgentsGate } from "@/agents/customAgentsGate";
import { findUsedPresetIds, readAgentFaces } from "@/agents/presetFaces";
import { AgentDeleteModal } from "@/agents/ui/AgentDeleteModal";
import { AgentFacePicker, type PickedFace } from "@/agents/ui/AgentFacePicker";
import {
  AgentProfileCover,
  useAgentProfileRoute,
  type AgentProfileRoute,
} from "@/agents/ui/AgentProfileCover";
import { AgentProfileView, countOf, type ProfileConnector } from "@/agents/ui/AgentProfileView";
import { unlockCustomAgents } from "@/agents/ui/LockedAgentNotices";
import type { AgentModelChoices } from "@/agents/ui/CreateAgentForm";
import { openLockedAgentProfile } from "@/agents/ui/lockedCustomAgents";
import type { AgentHomeTeammates } from "@/agents/ui/useAgentHomeSelection";
import { useCustomAgents } from "@/agents/ui/useCustomAgents";
import { usePresetFaces } from "@/agents/ui/usePresetFaces";
import { backendRegistry } from "@/agentMode/backends/registry";
import type { AgentSessionManager } from "@/agentMode/session/AgentSessionManager";
import type { BackendId } from "@/agentMode/session/types";
import type { AgentHistoryControls } from "@/agentMode/ui/hooks/useAgentHistoryControls";
import { useComposerFocusAfterTaskView } from "@/agentMode/ui/hooks/useComposerFocusAfterTaskView";
import { useApp } from "@/context";
import { logError } from "@/logger";
import { Notice, type App, type PluginManifest } from "obsidian";
import React, { useCallback, useEffect, useState } from "react";

export interface AgentProfileProps {
  agent: CustomAgent;
  app: App;
  manager: AgentSessionManager;
  store: CustomAgentStore;
  hiddenChats?: HiddenAgentChats;
  hostSessionId: string;
  getModels: () => AgentModelChoices;
  connectorsFor: ProfileConnectors;
  onBack: () => void;
  onNewChat: (agent: CustomAgent) => void;
  setupProblem?: AgentSetupProblem;
  onSetUp: (backendId: BackendId) => void;
}

export type ProfileConnectors = (agent: CustomAgent) => readonly ProfileConnector[];

export function agentDeleteNotice(
  name: string,
  { archivedChats, agentDeleted }: DeleteAgentResult
): string {
  if (!agentDeleted) return `Couldn't delete ${name}.`;
  return `Deleted ${name}${archivedChats > 0 ? ` and archived ${countOf(archivedChats, "chat")}` : ""}.`;
}

export function toggleAgentPin(
  store: CustomAgentStore,
  { slug, name, pinnedAt }: Pick<CustomAgent, "slug" | "name" | "pinnedAt">
): Promise<void> {
  const pin = pinnedAt === null;
  return store.updateAgent(slug, { pinnedAt: pin ? Date.now() : null }).catch((error: unknown) => {
    logError(`[Custom agents] ${pin ? "Pinning" : "Unpinning"} ${slug} failed`, error);
    new Notice(`Couldn't ${pin ? "pin" : "unpin"} ${name}.`);
  });
}

export function AgentProfile({
  agent,
  app,
  manager,
  store,
  hiddenChats,
  hostSessionId,
  getModels,
  connectorsFor,
  onBack,
  onNewChat,
  setupProblem,
  onSetUp,
}: AgentProfileProps) {
  const facts = useAgentProfileFacts(app, manager, agent);
  const agents = useCustomAgents(store);
  const locked = useCustomAgentsGate() === "locked";
  const [models] = useState(getModels);
  const { slug, name } = agent;
  const failed = (change: string) => (error: unknown) => {
    logError(`[Custom agents] Changing ${slug}'s ${change} failed`, error);
    new Notice(`Couldn't change ${name}'s ${change}.`);
  };
  const confirmDelete = async () => {
    const chats = await listAgentChatsToArchive(manager, slug);
    new AgentDeleteModal(
      app,
      {
        agent,
        memoryRules: facts.memory?.rules ?? null,
        chatCount: chats.length,
        workingIn: hiddenChats?.workingIn(slug) ?? null,
      },
      () => void deleteAgent()
    ).open();
  };
  const deleteAgent = async () => {
    try {
      const result = await deleteAgentAndArchiveChats({
        app,
        manager,
        store,
        slug,
        hostSessionId,
        hiddenChats,
      });
      new Notice(agentDeleteNotice(name, result));
    } catch (error) {
      logError(`[Custom agents] Deleting ${slug} failed`, error);
      new Notice(`Couldn't delete ${name}.`);
    }
  };
  return (
    <AgentProfileView
      agent={agent}
      facts={facts}
      onBack={onBack}
      onNewChat={() => onNewChat(agent)}
      onOpenFile={(path) =>
        void openAgentFile(app, path).catch((error: unknown) =>
          logError(`[Custom agents] Could not open ${path}`, error)
        )
      }
      otherAgents={agents}
      models={models}
      renderFacePicker={(onPick) => (
        <ProfileFacePicker app={app} store={store} agent={agent} onPick={onPick} />
      )}
      onRename={(next) => store.updateAgent(slug, { name: next })}
      onRetitle={(title) => store.updateAgent(slug, { title })}
      onChangeFace={(face) => void store.saveFace(slug, face).catch(failed("face"))}
      onChangeModel={(model) => void store.updateAgent(slug, { model }).catch(failed("model"))}
      connectors={connectorsFor(agent)}
      onSetConnectorOn={(id, on) =>
        void store.setConnectorOn(slug, id, on).catch(failed("connectors"))
      }
      onTogglePin={() => void toggleAgentPin(store, agent)}
      onDelete={() =>
        void confirmDelete().catch((error: unknown) =>
          logError(`[Custom agents] Could not list ${slug}'s chats`, error)
        )
      }
      locked={
        locked ? { onUnlock: (ownerWindow) => unlockCustomAgents(app, ownerWindow) } : undefined
      }
      setupLocked={
        setupProblem && {
          reason: agentSetupReason(name, setupProblem),
          setUp:
            setupProblem.kind === "coding_agent"
              ? {
                  label: `Set up ${backendRegistry[setupProblem.backendId].displayName}`,
                  open: () => onSetUp(setupProblem.backendId),
                }
              : undefined,
        }
      }
    />
  );
}

interface ProfileFacePickerProps {
  app: App;
  store: CustomAgentStore;
  agent: CustomAgent;
  onPick: (face: PickedFace) => void;
}

// Mounted only while the picker is open, so the preset faces download from the CDN only then.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/940
function ProfileFacePicker({ app, store, agent, onPick }: ProfileFacePickerProps) {
  const presets = usePresetFaces(app.vault, store);
  const [ownFace, setOwnFace] = useState<ArrayBuffer | null>(null);
  useEffect(() => {
    let mounted = true;
    readAgentFaces(app.vault, [agent]).then(
      ([bytes]) => mounted && setOwnFace(bytes ?? null),
      (error: unknown) => logError(`[Custom agents] Could not read ${agent.facePath}`, error)
    );
    return () => {
      mounted = false;
    };
  }, [app, agent]);
  const [selectedPresetId] =
    presets.status === "ready" && ownFace ? findUsedPresetIds(presets.faces, [ownFace]) : [];
  return <AgentFacePicker presets={presets} selectedPresetId={selectedPresetId} onPick={onPick} />;
}

export interface AgentHomeProfileOptions {
  manager: AgentSessionManager;
  store: CustomAgentStore | undefined;
  hiddenChats: HiddenAgentChats | undefined;
  manifest: PluginManifest;
  sessionId: string;
  chatInputId: string;
  isLanding: boolean;
  teammates: AgentHomeTeammates;
  history: Pick<AgentHistoryControls, "chatHistoryItems" | "archivedChatItems" | "loadChat">;
  connectorsFor: ProfileConnectors;
}

export interface AgentHomeProfile extends AgentProfileRoute {
  leave: () => void;
  openLocked?: (slug: string) => void;
  openChat: (id: string) => Promise<void>;
  cover: (chat: React.ReactNode) => React.ReactNode;
}

export function useAgentHomeProfile({
  manager,
  store,
  hiddenChats,
  manifest,
  sessionId,
  chatInputId,
  isLanding,
  teammates,
  history,
  connectorsFor,
}: AgentHomeProfileOptions): AgentHomeProfile {
  const app = useApp();
  const { agents, select, needsSetup, gate, getModels } = teammates;
  // A new chat rebuilt in place, as when the agent's model changes from this profile, keeps its chat input, so the profile stays open over it.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/940
  const route = useAgentProfileRoute(agents, chatInputId);
  const markProfileClosedByUser = useComposerFocusAfterTaskView(route.agent !== null);
  const { close, open } = route;
  const openLocked = useCallback(
    (slug: string) => void openLockedAgentProfile(app, () => open(slug)),
    [app, open]
  );
  const { chatHistoryItems, archivedChatItems, loadChat } = history;
  const openChat = useCallback(
    async (id: string) => {
      const isChat = (item: { id: string }) => item.id === id;
      const chat = chatHistoryItems.find(isChat) ?? archivedChatItems.find(isChat);
      const slug = chat && agentToSetUpBeforeChat(chat, needsSetup);
      if (slug) open(slug);
      else await loadChat(id);
    },
    [chatHistoryItems, archivedChatItems, needsSetup, open, loadChat]
  );
  const leave = useCallback(() => {
    markProfileClosedByUser();
    close();
  }, [markProfileClosedByUser, close]);
  const selectedSlug = teammates.selected?.slug ?? null;
  const startChat = useCallback(
    (agent: CustomAgent) => {
      // The new chat page already has the agent picked, so its new chat is that page.
      // https://github.com/Brevilabs/obsidian-copilot-private/issues/940
      // An agent unlocked from its profile was never picked, so the new chat page picks it now.
      // https://github.com/Brevilabs/obsidian-copilot-private/issues/962
      if (isLanding) {
        leave();
        if (selectedSlug !== agent.slug) void select(agent.slug);
        return;
      }
      startCustomAgentChat(manager, agent).catch((e: unknown) => {
        logError("[AgentMode] new chat from an agent's profile failed", e);
        new Notice(`Couldn't start a chat with ${agent.name}. Please try again.`);
      });
    },
    [isLanding, leave, selectedSlug, select, manager]
  );
  const profile = route.agent && store && (
    <AgentProfile
      agent={route.agent}
      app={app}
      manager={manager}
      store={store}
      hiddenChats={hiddenChats}
      hostSessionId={sessionId}
      getModels={getModels}
      connectorsFor={connectorsFor}
      onBack={leave}
      onNewChat={startChat}
      setupProblem={gate === "full" ? needsSetup.get(route.agent.slug) : undefined}
      onSetUp={(backendId) => backendRegistry[backendId].openInstallUI(app, manifest)}
    />
  );
  const cover = (chat: React.ReactNode) => (
    <AgentProfileCover profile={profile}>{chat}</AgentProfileCover>
  );
  return {
    ...route,
    leave,
    openLocked: gate === "locked" ? openLocked : undefined,
    openChat,
    cover,
  };
}
