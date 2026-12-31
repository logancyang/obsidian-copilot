import { DEFAULT_SETTINGS } from "@/constants";
import { carryOverAiBoostOptOut } from "@/settings/migrations/aiBoostOptOutMigration";
import { getSettings, setSettings } from "@/settings/model";
import type { App } from "obsidian";

const ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1193";
const KEY = "copilot-search-ai-boost";

function deviceWith(choice: boolean | null) {
  const stored = new Map<string, unknown>([[KEY, choice]]);
  const app = {
    loadLocalStorage: jest.fn((key: string) => stored.get(key) ?? null),
    saveLocalStorage: jest.fn((key: string, value: unknown) => stored.set(key, value)),
  };
  return { app: app as unknown as App, stored };
}

describe("aiBoostOptOutMigration", () => {
  beforeEach(() => setSettings({ ...DEFAULT_SETTINGS }));

  describe("carryOverAiBoostOptOut()", () => {
    it(`turns AI boost search off once for a device that had AI boost off, and leaves a later switch-on alone (${ISSUE})`, () => {
      const { app, stored } = deviceWith(false);
      carryOverAiBoostOptOut(app, undefined);
      expect(getSettings().aiBoostSearch).toBe(false);
      expect(stored.get(KEY)).toBeNull();

      setSettings({ aiBoostSearch: true });
      carryOverAiBoostOptOut(app, undefined);
      expect(getSettings().aiBoostSearch).toBe(true);
    });

    it.each([
      ["had AI boost on", true],
      ["never chose", null],
    ])(
      `keeps AI boost search on, the default, for a device that %s (${ISSUE})`,
      (_device, choice) => {
        const { app, stored } = deviceWith(choice);
        carryOverAiBoostOptOut(app, undefined);
        expect(getSettings().aiBoostSearch).toBe(true);
        expect(stored.get(KEY)).toBeNull();
      }
    );

    it(`never reads the device's old choice once the vault has a saved AI boost search setting (${ISSUE})`, () => {
      const { app } = deviceWith(false);
      carryOverAiBoostOptOut(app, true);
      expect(getSettings().aiBoostSearch).toBe(true);
      expect(app.loadLocalStorage).not.toHaveBeenCalled();
    });
  });
});
