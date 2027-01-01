import type { BackendStartServices } from "@/agentMode/session/descriptor";
import type { BackendConfigRegistry, ProviderRegistry } from "@/modelManagement";

export function fakeBackendStartServices(
  overrides: Partial<BackendStartServices> = {}
): BackendStartServices {
  return {
    clientVersion: "1.0.0",
    modelManagement: {
      providerRegistry: {} as ProviderRegistry,
      backendConfigRegistry: {} as BackendConfigRegistry,
    },
    findCallingChat: () => null,
    ...overrides,
  };
}
