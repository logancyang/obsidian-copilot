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
import type { NewAgentButtonProps } from "@/agents/ui/AgentRoster";
import { CreateAgentModal } from "@/agents/ui/CreateAgentModal";
import type { AgentModelChoices } from "@/agents/ui/CreateAgentForm";
import { useNewAgentAction } from "@/agents/ui/lockedCustomAgents";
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
  {
    defaultTeammate: saved,
    lastTeammate,
  }: Pick<CopilotSettings["agentMode"], "defaultTeammate" | "lastTeammate">,
  agents: readonly Pick<CustomAgent, "slug">[]
): string | null {
  return (
    [saved, lastTeammate, agents[0]?.slug].find((slug) =>
      agents.some((agent) => agent.slug === slug)
    ) ?? null
  );
}

export function saveDefaultTeammate(slug: string | null): void {
  if ((getSettings().agentMode.defaultTeammate ?? null) === slug) return;
  setSettings((cur) => ({ agentMode: { ...cur.agentMode, defaultTeammate: slug ?? undefined } }));
}

function rememberLastAgent(slug: string | null): void {
  if ((getSettings().agentMode.lastTeammate ?? null) === slug) return;
  setSettings((cur) => ({ agentMode: { ...cur.agentMode, lastTeammate: slug ?? undefined } }));
}

export function useAgentHomeSelection(
  store: CustomAgentStore | undefined,
  { sessionId, chatInputId, agentSlug, isLanding }: AgentHomeChat,
  switchAgent: (agent: CustomAgent | null) => Promise<void>,
  needsSetup: Pick<ReadonlySet<string>, "has">,
  keepTeammatePicked = false
): AgentHomeSelection & { pickDefault: () => Promise<void> } {
  const gate = useCustomAgentsGate();
  const agents = useCustomAgents(store);
  const agentMode = useSettingsValue().agentMode;
  const lastAgent = agentMode.lastTeammate ?? null;
  const [pending, setPending] = useState<{ chatInputId: string; slug: string | null } | null>(null);
  const chosenChatInputIds = useRef(new Set<string>());
  const droppedAgents = useRef(new Set<string>());
  const latestRequest = useRef<object | null>(null);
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
      const picked = store?.getAgents().find((candidate) => candidate.slug === slug) ?? null;
      // The home picks a teammate as soon as one exists, so the pick made by the new-teammate dialog may already be starting.
      // https://github.com/Brevilabs/obsidian-copilot-private/issues/1132
      const current = starting.current;
      const pickedKey = picked && builtFromKey(picked);
      if (current?.chatInputId === chatInputId && current.agent === pickedKey) return current.done;
      chosenChatInputIds.current.add(chatInputId);
      const switchTo = (agent: CustomAgent | null): Promise<void> => {
        const request = { chatInputId, slug: agent?.slug ?? null };
        latestRequest.current = request;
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
            // A picked agent whose chat cannot start here, as on a Codex or OpenCode that refuses custom agents, leaves the new chat on Copilot.
            // https://github.com/Brevilabs/obsidian-copilot-private/issues/588
            // While a teammate must stay picked, the home moves on to the next teammate instead.
            // https://github.com/Brevilabs/obsidian-copilot-private/issues/1132
            if (agent && !keepTeammatePicked && latestRequest.current === request) {
              return switchTo(null);
            }
          })
          .finally(() => {
            if (starting.current?.done === done) starting.current = undefined;
            setPending((current) => (current === request ? null : current));
          });
        starting.current = { chatInputId, agent: agent && builtFromKey(agent), done };
        return done;
      };
      return switchTo(picked);
    },
    [store, chatInputId, switchAgent, keepTeammatePicked]
  );

  const switching = pending?.chatInputId === chatInputId;

  // Once a teammate can chat the home has no Copilot to pick, so a new chat stays on a teammate that can chat, the default first and then the row's order.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1132
  const canChat = (slug: string | null): slug is string =>
    gate === "full" &&
    slug !== null &&
    agents.some((agent) => agent.slug === slug) &&
    !needsSetup.has(slug) &&
    !hasFailed(slug);
  // The home picks the default teammate each time it shows a new chat; a vault without one saved gets it once, so later changes to the row cannot move it.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1141
  const defaultSlug =
    keepTeammatePicked && gate === "full" ? defaultTeammate(agentMode, agents) : null;
  const savedDefault = agentMode.defaultTeammate;
  useEffect(() => {
    if (savedDefault === undefined && defaultSlug !== null) saveDefaultTeammate(defaultSlug);
  }, [savedDefault, defaultSlug]);
  const homePick = [defaultSlug, ...agents.map((agent) => agent.slug)].find(canChat) ?? null;
  // A teammate the user picks stays on that new chat, while one the home picked moves when the default changes or can chat again.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1141
  const homePicked = useRef(new Map<string, string | null>());
  const pickOwn = useCallback(
    (slug: string | null) => {
      homePicked.current.delete(chatInputId);
      return select(slug);
    },
    [chatInputId, select]
  );
  const keepsOwnPick = canChat(agentSlug) && homePicked.current.get(chatInputId) !== agentSlug;
  const keptSlug =
    !keepTeammatePicked || !isLanding || gate === "pending" || keepsOwnPick ? agentSlug : homePick;
  const gaveUp = keptSlug === null && hasFailed(null);
  useEffect(() => {
    if (switching || keptSlug === agentSlug || gaveUp) return;
    homePicked.current.set(chatInputId, keptSlug);
    void select(keptSlug);
  }, [switching, keptSlug, agentSlug, gaveUp, select, chatInputId]);
  const pickDefault = useCallback((): Promise<void> => {
    // A pick still starting would move the new chat off the default after the request is in its input, so the default is picked again behind it.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/1141
    const stays = homePick === agentSlug && starting.current?.chatInputId !== chatInputId;
    if (!isLanding || stays) return Promise.resolve();
    homePicked.current.set(chatInputId, homePick);
    return select(homePick);
  }, [isLanding, homePick, agentSlug, chatInputId, select]);

  // A new Copilot chat opens on the agent of the last chat started; until the store lists that agent, it stays on Copilot.
  // A new chat started with an agent, as by the start-a-chat command, keeps that agent.
  // A new chat whose agent's folder is deleted before its first message goes back to Copilot.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/588
  useEffect(() => {
    if (keepTeammatePicked || !isLanding) return;
    // A new chat that started on an agent before the license check locked custom agents goes back to Copilot.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/950
    // A new chat on an agent whose model stopped running on this device goes back to Copilot the same way.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/962
    if ((gate === "locked" || needsSetup.has(agentSlug ?? "")) && agentSlug !== null) {
      void select(null);
      return;
    }
    if (gate !== "full") return;
    const isListed = (slug: string | null) => slug === null || agents.some((a) => a.slug === slug);
    if (!isListed(agentSlug)) {
      const dropped = `${chatInputId}\n${agentSlug}`;
      if (droppedAgents.current.has(dropped)) return;
      droppedAgents.current.add(dropped);
      void select(null);
      return;
    }
    if (chosenChatInputIds.current.has(chatInputId) || !isListed(lastAgent)) return;
    chosenChatInputIds.current.add(chatInputId);
    if (agentSlug === null && lastAgent !== null && !needsSetup.has(lastAgent)) {
      void select(lastAgent);
    }
  }, [
    keepTeammatePicked,
    gate,
    isLanding,
    chatInputId,
    agentSlug,
    lastAgent,
    agents,
    needsSetup,
    select,
  ]);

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

  const previousChat = useRef<{ sessionId: string; isLanding: boolean } | null>(null);
  useEffect(() => {
    const previous = previousChat.current;
    previousChat.current = { sessionId, isLanding };
    if (gate !== "full" || isLanding) return;
    if (previous?.sessionId === sessionId && previous.isLanding) rememberLastAgent(agentSlug);
  }, [gate, sessionId, isLanding, agentSlug]);

  // A message sent while a picked agent's chat is still starting stays on the chat that received it, so the bar names that chat's agent.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/938
  const shownSlug = isLanding && switching ? pending.slug : keptSlug;
  const selected = agents.find((agent) => agent.slug === shownSlug) ?? null;
  return { agents, selected, select: pickOwn, switching, defaultSlug, pickDefault };
}

export interface AgentHomeTeammates extends AgentHomeSelection {
  loaded: boolean;
  needsSetup: AgentSetupProblems;
  gate: CustomAgentsGate;
  newAgent: NewAgentButtonProps | undefined;
  openCreateDialog: () => void;
  getModels: () => AgentModelChoices;
}

export function useAgentHomeTeammates(
  manager: AgentSessionManager,
  store: CustomAgentStore | undefined,
  chat: Omit<AgentHomeChat, "agentSlug">,
  { keepTeammatePicked = false }: { keepTeammatePicked?: boolean } = {}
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
  const { pickDefault, ...selection } = useAgentHomeSelection(
    store,
    { ...chat, agentSlug: manager.getSession(chat.sessionId)?.agentSlug ?? null },
    switchLandingAgent,
    needsSetup,
    keepTeammatePicked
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
        // While a teammate must stay picked there is no Copilot chat to start, so the request goes to the default teammate.
        // https://github.com/Brevilabs/obsidian-copilot-private/issues/1141
        void (keepTeammatePicked ? pickDefault() : select(null)).then(ask);
      },
    }).open();
  }, [
    app,
    store,
    getModels,
    select,
    pickDefault,
    focusInput,
    insertTextWithPills,
    keepTeammatePicked,
  ]);
  const newAgent = useNewAgentAction(gate, {
    emphasized: selection.agents.length === 0,
    onCreate: openCreateDialog,
  });
  const loaded = useCustomAgentsLoaded(store);
  return { ...selection, loaded, needsSetup, gate, newAgent, openCreateDialog, getModels };
}
