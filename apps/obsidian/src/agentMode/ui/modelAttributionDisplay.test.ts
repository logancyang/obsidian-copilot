import { formatModelAttribution } from "@/agentMode/ui/modelAttributionDisplay";

describe("formatModelAttribution()", () => {
  it("https://github.com/logancyang/obsidian-copilot/issues/5049 writes the model name and its effort as one label", () => {
    expect(
      formatModelAttribution({ baseModelId: "sonnet", displayName: "Sonnet 4.5", effort: "high" })
    ).toBe("Sonnet 4.5 · high");
  });

  it("https://github.com/logancyang/obsidian-copilot/issues/5049 writes the model alone when its effort is empty", () => {
    expect(
      formatModelAttribution({ baseModelId: "sonnet", displayName: "Sonnet 4.5", effort: null })
    ).toBe("Sonnet 4.5");
    expect(
      formatModelAttribution({ baseModelId: "sonnet", displayName: "Sonnet 4.5", effort: "" })
    ).toBe("Sonnet 4.5");
  });

  it("https://github.com/logancyang/obsidian-copilot/issues/5049 writes nothing for a reply whose model was never known", () => {
    expect(formatModelAttribution(null)).toBeNull();
    expect(formatModelAttribution(undefined)).toBeNull();
    expect(
      formatModelAttribution({ baseModelId: "sonnet", displayName: "", effort: "high" })
    ).toBeNull();
  });
});
