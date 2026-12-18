import { CONNECTOR_SERVICES } from "@/connectors/catalog";
import type { ConnectionState } from "@/connectors/connectionManager";
import type { CustomConnectorState } from "@/connectors/custom/customConnectors";

export interface SetUpConnector {
  readonly id: string;
  readonly name: string;
  readonly logoUrl?: string;
}

const NO_SET_UP_CONNECTORS: readonly SetUpConnector[] = Object.freeze([]);

export function setUpConnectors(
  connections: readonly ConnectionState[],
  custom: readonly CustomConnectorState[]
): readonly SetUpConnector[] {
  const byId = new Map<string, SetUpConnector>();
  for (const { serviceId } of connections) {
    const service = CONNECTOR_SERVICES.get(serviceId);
    if (service) byId.set(service.id, service);
  }
  for (const { config, status } of custom) {
    if (status.kind !== "off") byId.set(config.id, config);
  }
  if (byId.size === 0) return NO_SET_UP_CONNECTORS;
  return Array.from(byId.values(), ({ id, name, logoUrl }) => ({ id, name, logoUrl })).sort(
    (a, b) => a.name.localeCompare(b.name)
  );
}
