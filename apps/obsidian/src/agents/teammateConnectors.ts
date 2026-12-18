import type { CustomAgent } from "@/agents/CustomAgentStore";

type TeammateConnectors = Pick<CustomAgent, "slug" | "name" | "connectorsOff">;

export interface ConnectorRef {
  id: string;
  name: string;
}

const NO_CONNECTOR_IDS: readonly string[] = Object.freeze([]);

export function connectorIdsOff(agent: Pick<CustomAgent, "connectorsOff">): readonly string[] {
  const ids = agent.connectorsOff.flatMap(({ service, account }) =>
    account === undefined ? [service] : []
  );
  return ids.length > 0 ? ids : NO_CONNECTOR_IDS;
}

export function isConnectorOff(
  agent: Pick<CustomAgent, "connectorsOff">,
  connectorId: string
): boolean {
  return connectorIdsOff(agent).includes(connectorId);
}

export function connectorTurnedOffText(
  agents: readonly TeammateConnectors[],
  slug: string,
  connector: ConnectorRef
): string | null {
  const agent = agents.find((candidate) => candidate.slug === slug);
  if (!agent || !isConnectorOff(agent, connector.id)) return null;
  const others = agents
    .filter((other) => other !== agent && !isConnectorOff(other, connector.id))
    .map((other) => other.name);
  return [
    `${connector.name} is turned off for ${agent.name}. Don't call it again.`,
    others.length > 0
      ? `These AI teammates can use ${connector.name}: ${others.join(", ")}.`
      : `A Copilot chat can use ${connector.name}.`,
  ].join(" ");
}

export function connectorRoutingLine(
  agent: Pick<CustomAgent, "connectorsOff">,
  others: readonly Pick<CustomAgent, "name" | "connectorsOff">[],
  connectors: readonly ConnectorRef[]
): string | null {
  const off = connectors.filter((connector) => isConnectorOff(agent, connector.id));
  if (off.length === 0) return null;
  const described = off.map((connector) => {
    const users = others.filter((other) => !isConnectorOff(other, connector.id));
    return users.length > 0
      ? `${connector.name} (AI teammates who can use it: ${users.map((other) => other.name).join(", ")})`
      : `${connector.name} (no AI teammate can use it; a Copilot chat can)`;
  });
  return `These connectors are turned off for you: ${described.join("; ")}. When the user needs one of them, tell them who can use it.`;
}
