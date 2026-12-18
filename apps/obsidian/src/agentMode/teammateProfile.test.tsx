import { useAgentHomeProfile } from "@/agents/agentMode/ui/AgentProfile";
import type { CustomAgent } from "@/agents/CustomAgentStore";
import { useProfileConnectors, useTeammateProfile } from "@/agentMode/teammateProfile";
import type { ConnectionManager, ConnectionState } from "@/connectors/connectionManager";
import { useIsConnectorsEnabled } from "@/connectors/connectorsEntitlement";
import type { CustomConnectors, CustomConnectorState } from "@/connectors/custom/customConnectors";
import type CopilotPlugin from "@/main";
import { act, renderHook } from "@testing-library/react";

jest.mock("@/agents/agentMode/ui/AgentProfile", () => ({ useAgentHomeProfile: jest.fn() }));
jest.mock("@/connectors/connectorsEntitlement", () => ({ useIsConnectorsEnabled: jest.fn() }));

const mockedEnabled = jest.mocked(useIsConnectorsEnabled);

const COCO = { connectorsOff: [] } as unknown as CustomAgent;
const LEO = { connectorsOff: [{ service: "mercury" }] } as unknown as CustomAgent;

function connection(serviceId: string): ConnectionState {
  return { id: serviceId, serviceId, status: "connected" };
}

function fakePlugin(connections: readonly ConnectionState[]) {
  const listeners = new Set<() => void>();
  let custom = { connectors: [] as readonly CustomConnectorState[], needsAttention: false };
  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  };
  const snapshot = { connections, waitingLogin: null, failedLogin: null, needsAttention: false };
  const plugin = {
    manifest: { id: "copilot" },
    connectionManager: { subscribe, getSnapshot: () => snapshot } as unknown as ConnectionManager,
    customConnectors: {
      subscribe,
      getSnapshot: () => custom,
    } as unknown as CustomConnectors,
  } as unknown as CopilotPlugin;
  const addCustom = (connector: CustomConnectorState) => {
    custom = { ...custom, connectors: [...custom.connectors, connector] };
    listeners.forEach((listener) => listener());
  };
  return { plugin, addCustom };
}

function onStates(connectors: readonly { name: string; on: boolean }[]) {
  return connectors.map(({ name, on }) => [name, on]);
}

describe("teammateProfile", () => {
  describe("useProfileConnectors()", () => {
    it("lists the connectors set up, each on unless the teammate turned it off", () => {
      mockedEnabled.mockReturnValue(true);
      const { plugin } = fakePlugin([connection("notion"), connection("mercury")]);

      const { result } = renderHook(() => useProfileConnectors(plugin));

      expect(onStates(result.current(COCO))).toEqual([
        ["Mercury", true],
        ["Notion", true],
      ]);
      expect(onStates(result.current(LEO))).toEqual([
        ["Mercury", false],
        ["Notion", true],
      ]);
    });

    it("follows custom connectors added while the profile is open", () => {
      mockedEnabled.mockReturnValue(true);
      const { plugin, addCustom } = fakePlugin([connection("mercury")]);
      const { result } = renderHook(() => useProfileConnectors(plugin));

      act(() =>
        addCustom({
          config: { id: "tracker", name: "Team tracker", url: "https://x.test", headerNames: [] },
          status: { kind: "connected", tools: [] },
        })
      );

      expect(onStates(result.current(COCO))).toEqual([
        ["Mercury", true],
        ["Team tracker", true],
      ]);
    });

    it("lists nothing while connectors aren't part of the user's plan, or where connectors don't run", () => {
      mockedEnabled.mockReturnValue(false);
      const { plugin } = fakePlugin([connection("mercury")]);
      expect(renderHook(() => useProfileConnectors(plugin)).result.current(COCO)).toEqual([]);

      mockedEnabled.mockReturnValue(true);
      const nowhere = { connectionManager: undefined, customConnectors: undefined };
      expect(renderHook(() => useProfileConnectors(nowhere)).result.current(COCO)).toEqual([]);
    });
  });

  describe("useTeammateProfile()", () => {
    it("opens teammate profiles with the plugin's manifest and each teammate's connectors", () => {
      mockedEnabled.mockReturnValue(true);
      const { plugin } = fakePlugin([connection("mercury")]);
      const options = { sessionId: "session-1", plugin } as unknown as Parameters<
        typeof useTeammateProfile
      >[0];

      renderHook(() => useTeammateProfile(options));

      const [{ manifest, connectorsFor, ...rest }] = jest.mocked(useAgentHomeProfile).mock.calls[0];
      expect(manifest).toBe(plugin.manifest);
      expect(rest).toEqual({ sessionId: "session-1" });
      expect(onStates(connectorsFor(LEO))).toEqual([["Mercury", false]]);
    });
  });
});
