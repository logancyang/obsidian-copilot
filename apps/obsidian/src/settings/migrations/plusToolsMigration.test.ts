import { sanitizePlusToolSettings } from "./plusToolsMigration";

const ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1191";

function savedBeforeUpdate(builtinPreferences: unknown): Record<string, unknown> {
  return { agentMode: { skills: { folder: "copilot/skills", builtinPreferences } } };
}

const OLD_DEFAULTS = {
  "copilot-web-search": { disabled: true },
  "copilot-web-fetch": { disabled: true },
  "json-canvas": { disabledAgents: ["claude", "codex"] },
};

describe("plusToolsMigration", () => {
  describe("sanitizePlusToolSettings()", () => {
    it.each([
      ["true", true],
      ["an object", { turnedOn: ["youtubeTranscripts"] }],
    ])(
      `keeps saved Plus tool switches and a saved update record that is %s, so loading twice changes nothing ${ISSUE}`,
      (_shape, plusToolsMigration) => {
        expect(
          sanitizePlusToolSettings({
            premiumWebSearch: false,
            youtubeTranscripts: true,
            xPosts: false,
            plusToolsMigration,
            ...savedBeforeUpdate({ "copilot-youtube-transcript": { disabled: true } }),
          })
        ).toEqual({
          premiumWebSearch: false,
          youtubeTranscripts: true,
          xPosts: false,
          plusToolsMigration: true,
        });
      }
    );

    it(`turns every Plus tool on, with no update record, for settings that never had built-in skill preferences, such as a fresh install ${ISSUE}`, () => {
      expect(sanitizePlusToolSettings({})).toEqual({
        premiumWebSearch: true,
        youtubeTranscripts: true,
        xPosts: true,
        plusToolsMigration: undefined,
      });
    });

    it(`turns premium web search on for a user who kept the old default-off and records the update ${ISSUE}`, () => {
      expect(sanitizePlusToolSettings(savedBeforeUpdate(OLD_DEFAULTS))).toEqual({
        premiumWebSearch: true,
        youtubeTranscripts: true,
        xPosts: true,
        plusToolsMigration: true,
      });
    });

    it(`keeps YouTube or X off when the user turned the skill off for every agent, with the skill switch or one agent at a time ${ISSUE}`, () => {
      expect(
        sanitizePlusToolSettings(
          savedBeforeUpdate({
            ...OLD_DEFAULTS,
            "copilot-youtube-transcript": { disabled: true },
            "copilot-fetch-x": { disabledAgents: ["opencode", "codex", "claude"] },
          })
        )
      ).toEqual({
        premiumWebSearch: true,
        youtubeTranscripts: false,
        xPosts: false,
        plusToolsMigration: true,
      });
    });

    it(`turns YouTube or X on when the user turned it off for only some agents ${ISSUE}`, () => {
      expect(
        sanitizePlusToolSettings(
          savedBeforeUpdate({
            ...OLD_DEFAULTS,
            "copilot-youtube-transcript": { disabledAgents: ["codex", "uninstalled-agent"] },
            "copilot-fetch-x": { disabledAgents: ["claude"] },
          })
        )
      ).toEqual({
        premiumWebSearch: true,
        youtubeTranscripts: true,
        xPosts: true,
        plusToolsMigration: true,
      });
    });

    it(`records the update for an existing user whose Plus tools were already on for every agent ${ISSUE}`, () => {
      expect(
        sanitizePlusToolSettings(
          savedBeforeUpdate({ "json-canvas": { disabledAgents: ["claude", "codex"] } })
        )
      ).toEqual({
        premiumWebSearch: true,
        youtubeTranscripts: true,
        xPosts: true,
        plusToolsMigration: true,
      });
    });

    it(`derives only the switches the saved settings lack and makes no new update record once premium web search is saved ${ISSUE}`, () => {
      expect(
        sanitizePlusToolSettings({
          premiumWebSearch: false,
          ...savedBeforeUpdate({ "copilot-fetch-x": { disabled: true } }),
        })
      ).toEqual({
        premiumWebSearch: false,
        youtubeTranscripts: true,
        xPosts: false,
        plusToolsMigration: undefined,
      });
    });

    it.each([false, null])(
      `drops a saved update record that is %p ${ISSUE}`,
      (plusToolsMigration) => {
        expect(
          sanitizePlusToolSettings({ premiumWebSearch: true, plusToolsMigration })
            .plusToolsMigration
        ).toBeUndefined();
      }
    );

    it(`treats malformed saved built-in preferences as no preferences ${ISSUE}`, () => {
      expect(sanitizePlusToolSettings(savedBeforeUpdate(["copilot-fetch-x"]))).toEqual({
        premiumWebSearch: true,
        youtubeTranscripts: true,
        xPosts: true,
        plusToolsMigration: undefined,
      });
    });
  });
});
