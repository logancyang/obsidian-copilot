import { ModelCapability } from "@/constants";
import type { ModelInfo } from "@/modelManagement/types/catalog";
import { capabilityListFromModelInfo, readsImages } from "./modelCapabilityFlags";

describe("modelCapabilityFlags", () => {
  describe("capabilityListFromModelInfo()", () => {
    it("maps reasoning + vision to the capability enum values", () => {
      const info: ModelInfo = {
        id: "m",
        displayName: "M",
        modalities: { input: ["text", "image"] },
        reasoning: true,
      };
      expect(capabilityListFromModelInfo(info)).toEqual([
        ModelCapability.REASONING,
        ModelCapability.VISION,
      ]);
    });

    it("reads vision from an image input modality only", () => {
      const info: ModelInfo = {
        id: "m",
        displayName: "M",
        modalities: { input: ["text", "image"] },
      };
      expect(capabilityListFromModelInfo(info)).toEqual([ModelCapability.VISION]);
    });

    it("is empty for an input without image", () => {
      const info: ModelInfo = { id: "m", displayName: "M", modalities: { input: ["text"] } };
      expect(capabilityListFromModelInfo(info)).toEqual([]);
    });

    it("returns an empty list for a plain model", () => {
      expect(capabilityListFromModelInfo({ id: "m", displayName: "M" })).toEqual([]);
    });
  });

  describe("readsImages()", () => {
    it("is true only for a model whose input types include image", () => {
      expect(
        readsImages({ id: "m", displayName: "M", modalities: { input: ["text", "image"] } })
      ).toBe(true);
      expect(
        readsImages({ id: "m", displayName: "M", modalities: { input: ["text", "pdf"] } })
      ).toBe(false);
      expect(readsImages({ id: "m", displayName: "M" })).toBe(false);
    });
  });
});
