import type { ConfiguredModel, Provider } from "@/modelManagement";
import type { CopilotSettings } from "@/settings/model";

import { planCopilotPlusModelChoiceSeed } from "./copilotPlusModelChoicesMigration";

const PLUS: Provider = {
  providerId: "plus",
  providerType: "openai-compatible",
  displayName: "Copilot",
  origin: { kind: "copilot-plus" },
  addedAt: 0,
};
const BYOK: Provider = {
  providerId: "byok",
  providerType: "openai-compatible",
  displayName: "OpenAI",
  origin: { kind: "byok", catalogProviderId: "openai" },
  addedAt: 0,
};

function model(
  configuredModelId: string,
  providerId: string,
  id: string,
  isEmbedding?: boolean
): ConfiguredModel {
  return {
    configuredModelId,
    providerId,
    info: { id, displayName: id, ...(isEmbedding ? { isEmbedding } : {}) },
    configuredAt: 0,
  };
}

function vault(
  overrides: Partial<Pick<CopilotSettings, "providers" | "configuredModels" | "backends">> = {}
): Pick<CopilotSettings, "providers" | "configuredModels" | "backends"> {
  return {
    providers: { plus: PLUS, byok: BYOK },
    configuredModels: [
      model("cm-flash", "plus", "copilot-plus-flash"),
      model("cm-glm", "plus", "glm-5.2"),
      model("cm-embed", "plus", "copilot-plus-small", true),
      model("cm-gpt", "byok", "gpt-5"),
    ],
    backends: {
      chat: { enabledModels: ["cm-flash", "cm-gpt"] },
      opencode: { enabledModels: ["cm-glm"] },
    },
    ...overrides,
  };
}

describe("copilotPlusModelChoicesMigration", () => {
  describe("planCopilotPlusModelChoiceSeed()", () => {
    it("records each Copilot chat model as on or off per backend, by its service model id (https://github.com/Brevilabs/obsidian-copilot-private/issues/1053)", () => {
      expect(planCopilotPlusModelChoiceSeed(vault())).toEqual({
        chat: { "copilot-plus-flash": true, "glm-5.2": false },
        opencode: { "copilot-plus-flash": false, "glm-5.2": true },
      });
    });

    it("records every Copilot model as off for a backend with no saved selection", () => {
      expect(planCopilotPlusModelChoiceSeed(vault({ backends: {} }))).toEqual({
        chat: { "copilot-plus-flash": false, "glm-5.2": false },
        opencode: { "copilot-plus-flash": false, "glm-5.2": false },
      });
    });

    it("returns null when the install has no Copilot models to record", () => {
      expect(planCopilotPlusModelChoiceSeed(vault({ providers: { byok: BYOK } }))).toBeNull();
      expect(
        planCopilotPlusModelChoiceSeed(
          vault({ configuredModels: [model("cm-embed", "plus", "copilot-plus-small", true)] })
        )
      ).toBeNull();
    });
  });
});
