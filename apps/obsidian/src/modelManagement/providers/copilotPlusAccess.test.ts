import type { Provider } from "@/modelManagement/types/persisted";

import { isCopilotPlusLocked, isLockedCopilotProvider } from "./copilotPlusAccess";

function provider(origin: Provider["origin"]): Provider {
  return {
    providerId: "p",
    providerType: "openai-compatible",
    displayName: "p",
    origin,
    addedAt: 0,
  };
}

const LICENSED = { isPaidUser: true, plusLicenseKey: "license" };
const SIGNED_OUT = { isPaidUser: false, plusLicenseKey: "" };

describe("copilotPlusAccess", () => {
  describe("isCopilotPlusLocked()", () => {
    it("is unlocked only when this device is paid and holds a license key", () => {
      expect(isCopilotPlusLocked(LICENSED)).toBe(false);
      expect(isCopilotPlusLocked(SIGNED_OUT)).toBe(true);
      expect(isCopilotPlusLocked({ isPaidUser: true, plusLicenseKey: "" })).toBe(true);
      expect(isCopilotPlusLocked({ isPaidUser: undefined, plusLicenseKey: "license" })).toBe(true);
    });
  });

  describe("isLockedCopilotProvider()", () => {
    it("locks the Copilot provider on a device without a license (https://github.com/Brevilabs/obsidian-copilot-private/issues/308)", () => {
      expect(isLockedCopilotProvider(provider({ kind: "copilot-plus" }), SIGNED_OUT)).toBe(true);
      expect(isLockedCopilotProvider(provider({ kind: "copilot-plus" }), LICENSED)).toBe(false);
    });

    it("never locks BYOK or agent providers", () => {
      expect(
        isLockedCopilotProvider(provider({ kind: "byok", catalogProviderId: "openai" }), SIGNED_OUT)
      ).toBe(false);
      expect(
        isLockedCopilotProvider(provider({ kind: "agent", agentType: "opencode" }), SIGNED_OUT)
      ).toBe(false);
    });
  });
});
