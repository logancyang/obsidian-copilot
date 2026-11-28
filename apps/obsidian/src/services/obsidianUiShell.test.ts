import { obsidianUiShell } from "@/services/obsidianUiShell";
import { Notice, Platform } from "obsidian";

const platform = Platform as { isMobile: boolean; isMacOS: boolean };

describe("obsidianUiShell", () => {
  afterEach(() => {
    platform.isMobile = false;
    platform.isMacOS = false;
    jest.mocked(Notice).mockClear();
  });

  describe("platform", () => {
    it("reports Obsidian's phone and macOS facts", () => {
      platform.isMobile = true;
      platform.isMacOS = true;

      expect(obsidianUiShell.platform).toEqual({ isMobile: true, isMacOS: true });
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/994 follows Obsidian's platform as it changes, as app.emulateMobile(true) switches it while the plugin stays loaded", () => {
      const facts = obsidianUiShell.platform;
      expect(facts.isMobile).toBe(false);

      platform.isMobile = true;

      expect(facts.isMobile).toBe(true);
      expect(obsidianUiShell.platform).toBe(facts);
    });
  });

  describe("notify()", () => {
    it("shows an Obsidian notice with the message for the given duration", () => {
      obsidianUiShell.notify("Copied to clipboard", 2000);

      expect(Notice).toHaveBeenCalledTimes(1);
      expect(Notice).toHaveBeenCalledWith("Copied to clipboard", 2000);
    });

    it("leaves the duration to Obsidian's default when none is given", () => {
      obsidianUiShell.notify("Chat archived");

      expect(Notice).toHaveBeenCalledWith("Chat archived", undefined);
    });
  });
});
