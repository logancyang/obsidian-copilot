import { useAgentHomeProfile, type ProfileConnectors } from "@/agents/agentMode/ui/AgentProfile";
import { isConnectorOff } from "@/agents/teammateConnectors";
import type { ProfileConnector } from "@/agents/ui/AgentProfileView";
import type { CopilotHomeFeatures } from "@/agentMode/ui/home/CopilotHome";
import { useIsConnectorsEnabled } from "@/connectors/connectorsEntitlement";
import type { CustomConnectorsSnapshot } from "@/connectors/custom/customConnectors";
import { setUpConnectors } from "@/connectors/setUpConnectors";
import { ConnectorLogo } from "@/connectors/ui/ConnectorLogo";
import { useConnectorsSnapshot } from "@/connectors/ui/useConnectorsSnapshot";
import type CopilotPlugin from "@/main";
import React, { useCallback, useMemo, useSyncExternalStore } from "react";

type ProfileOptions = Parameters<CopilotHomeFeatures["useProfile"]>[0];

const NO_PROFILE_CONNECTORS: readonly ProfileConnector[] = Object.freeze([]);
const NO_CUSTOM_CONNECTORS: CustomConnectorsSnapshot = Object.freeze({
  connectors: Object.freeze([]),
  needsAttention: false,
});
const subscribeToNothing = () => () => {};
const noCustomConnectors = () => NO_CUSTOM_CONNECTORS;

export function useProfileConnectors({
  connectionManager,
  customConnectors,
}: Pick<CopilotPlugin, "connectionManager" | "customConnectors">): ProfileConnectors {
  const enabled = useIsConnectorsEnabled();
  const connections = useConnectorsSnapshot(connectionManager)?.connections;
  const { connectors: custom } = useSyncExternalStore(
    customConnectors?.subscribe ?? subscribeToNothing,
    customConnectors?.getSnapshot ?? noCustomConnectors
  );
  const listed = useMemo(
    () =>
      enabled && connections
        ? setUpConnectors(connections, custom).map((connector) => ({
            id: connector.id,
            name: connector.name,
            logo: <ConnectorLogo service={connector} className="tw-size-6 [&>img]:tw-size-4" />,
          }))
        : [],
    [enabled, connections, custom]
  );
  return useCallback(
    (agent) =>
      listed.length > 0
        ? listed.map((connector) => ({ ...connector, on: !isConnectorOff(agent, connector.id) }))
        : NO_PROFILE_CONNECTORS,
    [listed]
  );
}

export function useTeammateProfile({
  plugin,
  ...options
}: ProfileOptions): ReturnType<CopilotHomeFeatures["useProfile"]> {
  const connectorsFor = useProfileConnectors(plugin);
  return useAgentHomeProfile({ ...options, manifest: plugin.manifest, connectorsFor });
}
