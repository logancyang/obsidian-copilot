import type { LiveChatTab } from "@/agentMode/session/types";
import { agentTabDot, type DrawTabFace, type TabDot, type TabFace } from "@/agentMode/ui/tabFaces";
import { AgentFace } from "@/agents/ui/AgentFace";
import { useCustomAgents, type CustomAgentStoreContext } from "@/agents/ui/useCustomAgents";
import React, { useCallback } from "react";

// An asked agent's permission card arrives while the chat that asked is idle, so no turn of that chat ends to call the user back,
// and a chat that finished while an agent it asked waits on the user still wants the user's answer.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/948
export function teammateTabDot(tab: LiveChatTab, active: boolean): TabDot | null {
  if (tab.status !== "running" && !active && tab.askedAgentWaitsOn === "permission") {
    return "waiting";
  }
  const dot = agentTabDot(tab);
  return dot === "done" && tab.askedAgentWaitsOn !== null ? "waiting" : dot;
}

export function teammateTabFace(store: React.ContextType<typeof CustomAgentStoreContext>): TabFace {
  return Object.freeze({
    useDrawFace(): DrawTabFace {
      const agents = useCustomAgents(store);
      return useCallback<DrawTabFace>(
        (tab, { size, running, className }) => {
          const src = agents.find((agent) => agent.slug === tab.agentSlug)?.faceSrc;
          return src ? (
            <AgentFace src={src} size={size} running={running} className={className} />
          ) : null;
        },
        [agents]
      );
    },
    dot: teammateTabDot,
  });
}
