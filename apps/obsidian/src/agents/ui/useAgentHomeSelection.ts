import { listBackendDescriptors } from "@/agentMode/backends/registry";
import type { AgentSessionManager } from "@/agentMode/session/AgentSessionManager";
import { buildAgentModelChoices } from "@/agentMode/ui/agentModelPickerHelpers";
import { agentBackend } from "@/agents/agentMode/agentChats";
import {
  useAgentSetupProblems,
  type AgentSetupProblems,
} from "@/agents/agentMode/useAgentSetupProblems";
import type { CustomAgent, CustomAgentStore } from "@/agents/CustomAgentStore";
import { useCustomAgentsGate, type CustomAgentsGate } from "@/agents/customAgentsGate";
import { CreateAgentModal } from "@/agents/ui/CreateAgentModal";
import type { AgentModelChoices } from "@/agents/ui/CreateAgentForm";
import { useNewAgentAction, type NewAgentAction } from "@/agents/ui/lockedCustomAgents";
import { useCustomAgents, useCustomAgentsLoaded } from "@/agents/ui/useCustomAgents";
import { useApp } from "@/context";
import { useChatInput } from "@/context/ChatInputContext";
import { logError } from "@/logger";
import { err2String } from "@/errorFormat";
import { getSettings, setSettings, useSettingsValue, type CopilotSettings } from "@/settings/model";
import { Notice } from "obsidian";
import { useCallback, useEffect, useRef, useState } from "react";

export interface AgentHomeChat {
  sessionId: string;
  chatInputId: string;
  agentSlug: string | null;
  isLanding: boolean;
}

export interface AgentHomeSelection {
  agents: readonly CustomAgent[];
  selected: CustomAgent | null;
  select: (slug: string | null) => Promise<void>;
  switching: boolean;
  defaultSlug: string | null;
}

export function agentComposerHint(
  agent: CustomAgent | null,
  projectName?: string
): string | undefined {
  if (!agent && !projectName) return undefined;
  const ask = agent ? `Ask ${agent.name} anything` : "Ask anything";
  return `${ask}${projectName ? ` in ${projectName}` : ""} • @ to add context • / for commands`;
}

// Faces read the agent list wherever they show, so a new face alone does not rebuild a new chat and drop the model picked for it.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/940
function builtFromKey(agent: CustomAgent): string {
  return JSON.stringify({ ...agent, faceSrc: undefined });
}

export function defaultTeammate(
  { defaultTeammate: saved }: Pick<CopilotSettings["agentMode"], "defaultTeammate">,
  agents: readonly Pick<CustomAgent, "slug">[]
): string | null {
  return agents.find((agent) => agent.slug === saved)?.slug ?? null;
}

export function saveDefaultTeammate(slug: string | null): void {
  if ((getSettings().agentMode.defaultTeammate ?? null) === slug) return;
  setSettings((cur) => ({ agentMode: { ...cur.agentMode, defaultTeammate: slug ?? undefined } }));
}

export function useAgentHomeSelection(
  store: CustomAgentStore | undefined,
  { chatInputId, agentSlug, isLanding }: AgentHomeChat,
  switchAgent: (agent: CustomAgent | null) => Promise<void>,
  needsSetup: Pick<ReadonlySet<string>, "has">
): AgentHomeSelection {
  const gate = useCustomAgentsGate();
  const agents = useCustomAgents(store);
  const agentMode = useSettingsValue().agentMode;
  const [pending, setPending] = useState<{ chatInputId: string; slug: string | null } | null>(null);
  const builtFrom = useRef(new Map<string, { slug: string; agent: string }>());
  const starting = useRef<{ chatInputId: string; agent: string | null; done: Promise<void> }>();
  // A teammate whose chat could not start, or Copilot when its chat could not, is never picked again for that new chat, so the home cannot retry it forever.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1132
  const failedAgents = useRef(new Set<string>());
  const hasFailed = (slug: string | null) =>
    failedAgents.current.has(`${chatInputId}\n${slug ?? ""}`);

  const select = useCallback(
    (slug: string | null) => {
      // An agent created a moment ago is in the store before this hook re-renders with it.
      // https://github.com/Brevilabs/obsidian-copilot-private/issues/939
      const agent = store?.getAgents().find((candidate) => candidate.slug === slug) ?? null;
      // The home may already be starting the teammate that the new-teammate dialog picks, so a second pick of it waits on that start.
      // https://github.com/Brevilabs/obsidian-copilot-private/issues/1132
      const current = starting.current;
      const pickedKey = agent && builtFromKey(agent);
      if (current?.chatInputId === chatInputId && current.agent === pickedKey) return current.done;
      const request = { chatInputId, slug: agent?.slug ?? null };
      if (agent)
        builtFrom.current.set(chatInputId, { slug: agent.slug, agent: builtFromKey(agent) });
      setPending(request);
      const done = switchAgent(agent)
        .catch((error: unknown) => {
          logError("[CustomAgents] switching the new chat's agent failed", error);
          new Notice(
            `Couldn't start a chat with ${agent?.name ?? "Copilot"}. ${err2String(error)}`
          );
          failedAgents.current.add(`${chatInputId}\n${agent?.slug ?? ""}`);
        })
        .finally(() => {
          if (starting.current?.done === done) starting.current = undefined;
          setPending((current) => (current === request ? null : current));
        });
      starting.current = { chatInputId, agent: pickedKey, done };
      return done;
    },
    [store, chatInputId, switchAgent]
  );

  const switching = pending?.chatInputId === chatInputId;

  // Copilot stays pickable beside the teammates and is the default until the user sets a teammate as the default, so the home moves a new chat only onto a default teammate that can chat.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1188
  const canChat = (slug: string | null): slug is string =>
    gate === "full" &&
    slug !== null &&
    agents.some((agent) => agent.slug === slug) &&
    !needsSetup.has(slug) &&
    !hasFailed(slug);
  const defaultSlug = gate === "full" ? defaultTeammate(agentMode, agents) : null;
  const homePick = canChat(defaultSlug) ? defaultSlug : null;
  // A teammate or Copilot the user picks stays on that new chat, while one the home picked moves when the default changes or can chat again.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1188
  const homePicked = useRef(new Map<string, string | null>());
  const pickedCopilot = useRef(new Set<string>());
  const pickOwn = useCallback(
    (slug: string | null) => {
      homePicked.current.delete(chatInputId);
      if (slug === null) pickedCopilot.current.add(chatInputId);
      else pickedCopilot.current.delete(chatInputId);
      // Choosing Copilot while it is already shown, as while the default teammate needs setup, only records the pick, so the chat is not rebuilt.
      // https://github.com/Brevilabs/obsidian-copilot-private/issues/1188
      if (slug === null && agentSlug === null && !switching) return Promise.resolve();
      return select(slug);
    },
    [chatInputId, select, agentSlug, switching]
  );
  const keepsOwnPick =
    agentSlug === null
      ? pickedCopilot.current.has(chatInputId) && !hasFailed(null)
      : canChat(agentSlug) && homePicked.current.get(chatInputId) !== agentSlug;
  const keptSlug = !isLanding || gate === "pending" || keepsOwnPick ? agentSlug : homePick;
  const gaveUp = keptSlug === null && hasFailed(null);
  useEffect(() => {
    if (switching || keptSlug === agentSlug || gaveUp) return;
    homePicked.current.set(chatInputId, keptSlug);
    void select(keptSlug);
  }, [switching, keptSlug, agentSlug, gaveUp, select, chatInputId]);

  // A new chat reads its agent when it is built, so an agent changed before the first message, as from its profile, rebuilds the chat to start as the agent now is.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/940
  useEffect(() => {
    const agent = agents.find((candidate) => candidate.slug === agentSlug);
    if (!isLanding || gate !== "full" || !agent) return;
    const built = builtFrom.current.get(chatInputId);
    if (built?.slug !== agent.slug) {
      builtFrom.current.set(chatInputId, { slug: agent.slug, agent: builtFromKey(agent) });
    } else if (built.agent !== builtFromKey(agent)) {
      void select(agent.slug);
    }
  }, [gate, isLanding, chatInputId, agentSlug, agents, select]);

  // A message sent while a picked agent's chat is still starting stays on the chat that received it, so the bar names that chat's agent.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/938
  const shownSlug = isLanding && switching ? pending.slug : keptSlug;
  const selected = agents.find((agent) => agent.slug === shownSlug) ?? null;
  return { agents, selected, select: pickOwn, switching, defaultSlug };
}

export interface AgentHomeTeammates extends AgentHomeSelection {
  loaded: boolean;
  needsSetup: AgentSetupProblems;
  gate: CustomAgentsGate;
  newAgent: NewAgentAction | undefined;
  openCreateDialog: () => void;
  getModels: () => AgentModelChoices;
}

export function useAgentHomeTeammates(
  manager: AgentSessionManager,
  store: CustomAgentStore | undefined,
  chat: Omit<AgentHomeChat, "agentSlug">
): AgentHomeTeammates {
  const app = useApp();
  const switchLandingAgent = useCallback(
    async (agent: CustomAgent | null) => {
      const landing = manager.getActiveSession();
      if (!landing) return;
      const { backendId, seed } = agent ? agentBackend(manager, agent) : {};
      const replaced = await manager.replaceSessionInPlace(landing.internalId, backendId, {
        seedSelection: seed,
        agentSlug: agent?.slug ?? null,
      });
      await replaced.ready;
    },
    [manager]
  );
  const needsSetup = useAgentSetupProblems(useCustomAgents(store));
  const selection = useAgentHomeSelection(
    store,
    { ...chat, agentSlug: manager.getSession(chat.sessionId)?.agentSlug ?? null },
    switchLandingAgent,
    needsSetup
  );
  const gate = useCustomAgentsGate();
  const { focusInput, insertTextWithPills } = useChatInput();
  const { select } = selection;
  const getModels = useCallback(
    () =>
      buildAgentModelChoices({
        manager,
        descriptors: listBackendDescriptors(),
        settings: getSettings(),
      }),
    [manager]
  );
  const openCreateDialog = useCallback(() => {
    if (!store) return;
    new CreateAgentModal(app, {
      store,
      models: getModels(),
      onCreated: (slug) => void select(slug).then(focusInput),
      onAskCopilot: (message) => {
        const ask = () => {
          focusInput();
          insertTextWithPills(message);
        };
        void select(null).then(ask);
      },
    }).open();
  }, [app, store, getModels, select, focusInput, insertTextWithPills]);
  const newAgent = useNewAgentAction(gate, openCreateDialog);
  const loaded = useCustomAgentsLoaded(store);
  return { ...selection, loaded, needsSetup, gate, newAgent, openCreateDialog, getModels };
}
