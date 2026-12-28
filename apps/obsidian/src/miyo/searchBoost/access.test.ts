import { BOOST_KEY, canBoost, isBoostEnabled } from "@/miyo/searchBoost/access";
import { hasVerifiedFeature } from "@/plusUtils";
import { setSettings } from "@/settings/model";
import type { App } from "obsidian";
jest.mock("@/plusUtils", () => ({ hasVerifiedFeature: jest.fn() }));
const ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1143";
describe("access", () => {
  beforeEach(() => {
    setSettings({ enableMiyo: true, miyoConnectionMode: "local" });
    jest.mocked(hasVerifiedFeature).mockImplementation((feature) => feature === "search_ai_boost");
  });
  describe("canBoost()", () => {
    it(`rejects a shared Plus grant without AI boost (${ISSUE})`, () => {
      jest.mocked(hasVerifiedFeature).mockImplementation((feature) => feature === "multi_agent");
      expect(canBoost()).toBe(false);
    });
    it(`requires a verified Plus grant and configured Miyo (${ISSUE})`, () => {
      expect(canBoost()).toBe(true);
      setSettings({ enableMiyo: false });
      expect(canBoost()).toBe(false);
    });
  });
  describe("isBoostEnabled()", () => {
    it(`requires explicit consent in the active vault and stops honoring it when Plus expires (${ISSUE})`, () => {
      const app = { loadLocalStorage: (key: string) => key === BOOST_KEY } as unknown as App;
      expect(isBoostEnabled(app)).toBe(true);
      expect(isBoostEnabled({ loadLocalStorage: () => null } as unknown as App)).toBe(false);
      jest.mocked(hasVerifiedFeature).mockReturnValue(false);
      expect(isBoostEnabled(app)).toBe(false);
    });
  });
});
