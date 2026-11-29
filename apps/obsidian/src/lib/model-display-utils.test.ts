import { ModelCapability } from "@/constants";
import {
  err2String,
  getProviderLabel,
  modelSupportsVision,
  type ModelDisplayInfo,
} from "@/lib/model-display-utils";

const model = (overrides: Partial<ModelDisplayInfo> = {}): ModelDisplayInfo => ({
  name: "gpt-5",
  provider: "openai",
  enabled: true,
  ...overrides,
});

describe("model-display-utils", () => {
  describe("getProviderLabel()", () => {
    it("returns known labels, believer suffixes, and unknown provider ids", () => {
      expect(getProviderLabel("openai")).toBe("OpenAI");
      expect(
        getProviderLabel(
          "copilot-plus",
          model({ provider: "copilot-plus", believerExclusive: true })
        )
      ).toBe("Copilot(Believer)");
      expect(getProviderLabel("custom-provider")).toBe("custom-provider");
    });
  });

  describe("modelSupportsVision()", () => {
    it("is true when the model lists the vision capability", () => {
      expect(
        modelSupportsVision(
          model({ capabilities: [ModelCapability.REASONING, ModelCapability.VISION] })
        )
      ).toBe(true);
    });

    it("is false when the capabilities omit vision or are not set", () => {
      expect(modelSupportsVision(model({ capabilities: [ModelCapability.REASONING] }))).toBe(false);
      expect(modelSupportsVision(model())).toBe(false);
    });
  });

  describe("err2String()", () => {
    it("exposes the canonical pure error formatter through the lib surface", () => {
      expect(err2String(new Error("boom"))).toBe("boom");
    });
  });
});
