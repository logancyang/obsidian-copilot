import { isBoostEnabled } from "@/miyo/searchBoost/access";
import { hasVerifiedFeature } from "@/plusUtils";
import { setSettings } from "@/settings/model";
jest.mock("@/plusUtils", () => ({ hasVerifiedFeature: jest.fn() }));
const ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1143";
const SWITCH_ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1193";
describe("access", () => {
  beforeEach(() => {
    setSettings({ enableMiyo: true, miyoConnectionMode: "local", aiBoostSearch: true });
    jest.mocked(hasVerifiedFeature).mockImplementation((feature) => feature === "search_ai_boost");
  });
  describe("isBoostEnabled()", () => {
    it(`needs nothing beyond the switch, a verified Plus grant and configured Miyo (${ISSUE})`, () => {
      expect(isBoostEnabled()).toBe(true);
      setSettings({ enableMiyo: false });
      expect(isBoostEnabled()).toBe(false);
    });
    it(`rejects a shared Plus grant without AI boost (${ISSUE})`, () => {
      jest.mocked(hasVerifiedFeature).mockImplementation((feature) => feature === "multi_agent");
      expect(isBoostEnabled()).toBe(false);
    });
    it(`rejects boosting while AI boost search is switched off in settings (${SWITCH_ISSUE})`, () => {
      setSettings({ aiBoostSearch: false });
      expect(isBoostEnabled()).toBe(false);
      setSettings({ aiBoostSearch: true });
      expect(isBoostEnabled()).toBe(true);
    });
  });
});
