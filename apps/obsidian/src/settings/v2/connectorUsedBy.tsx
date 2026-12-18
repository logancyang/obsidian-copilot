import type { CustomAgentStore } from "@/agents/CustomAgentStore";
import { isConnectorOff } from "@/agents/teammateConnectors";
import { useCustomAgentsGate } from "@/agents/customAgentsGate";
import { AgentFace } from "@/agents/ui/AgentFace";
import { useCustomAgents } from "@/agents/ui/useCustomAgents";
import type { ConnectorUsedBy } from "@/connectors/ui/ConnectorToolsPage";
import { usePlugin } from "@/contexts/PluginContext";
import { logError } from "@/logger";
import { Notice } from "obsidian";
import React, { useMemo } from "react";

export function connectorUsedBy(
  store: CustomAgentStore | undefined,
  agents: ReturnType<typeof useCustomAgents>,
  connectorId: string
): ConnectorUsedBy | undefined {
  if (!store || agents.length === 0) return undefined;
  return {
    users: agents.map((agent) => ({
      key: agent.slug,
      name: agent.name,
      face: <AgentFace src={agent.faceSrc} size="m" />,
      on: !isConnectorOff(agent, connectorId),
    })),
    setOn: (slug, on) => {
      const name = agents.find((agent) => agent.slug === slug)?.name ?? slug;
      store.setConnectorOn(slug, connectorId, on).catch((error: unknown) => {
        logError(`[Custom agents] Changing ${slug}'s connectors failed`, error);
        new Notice(`Couldn't change ${name}'s connectors.`);
      });
    },
  };
}

export function useConnectorUsedBy(connectorId: string): ConnectorUsedBy | undefined {
  const store = usePlugin().customAgents;
  const agents = useCustomAgents(store);
  // A locked teammate's files can't change, so it gets no switch here, as its profile's Connectors row doesn't open.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/950
  const editable = useCustomAgentsGate() === "full";
  return useMemo(
    () => (editable ? connectorUsedBy(store, agents, connectorId) : undefined),
    [editable, store, agents, connectorId]
  );
}
