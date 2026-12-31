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
    it(`keeps saved Plus tool switches and their saved change record as they are, so loading twice changes nothing ${ISSUE}`, () => {
      expect(
        sanitizePlusToolSettings({
          premiumWebSearch: false,
          youtubeTranscripts: true,
          xPosts: false,
          plusToolsMigration: { turnedOn: ["youtubeTranscripts"] },
          ...savedBeforeUpdate({ "copilot-youtube-transcript": { disabled: true } }),
        })
      ).toEqual({
        premiumWebSearch: false,
        youtubeTranscripts: true,
        xPosts: false,
        plusToolsMigration: { turnedOn: ["youtubeTranscripts"] },
      });
    });

    it(`turns every Plus tool on, with no change record, for settings that never had built-in skill preferences, such as a fresh install ${ISSUE}`, () => {
      expect(sanitizePlusToolSettings({})).toEqual({
        premiumWebSearch: true,
        youtubeTranscripts: true,
        xPosts: true,
        plusToolsMigration: undefined,
      });
    });

    it(`turns premium web search on for a user who kept the old default-off and records that it turned on ${ISSUE}`, () => {
      expect(sanitizePlusToolSettings(savedBeforeUpdate(OLD_DEFAULTS))).toEqual({
        premiumWebSearch: true,
        youtubeTranscripts: true,
        xPosts: true,
        plusToolsMigration: { turnedOn: ["premiumWebSearch"] },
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
        plusToolsMigration: { turnedOn: ["premiumWebSearch"] },
      });
    });

    it(`turns YouTube or X on when the user turned it off for only some agents, and records that it turned on ${ISSUE}`, () => {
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
        plusToolsMigration: { turnedOn: ["premiumWebSearch", "youtubeTranscripts", "xPosts"] },
      });
    });

    it(`records nothing turned on when web search and page reading were already on for every agent ${ISSUE}`, () => {
      expect(
        sanitizePlusToolSettings(
          savedBeforeUpdate({ "json-canvas": { disabledAgents: ["claude", "codex"] } })
        )
      ).toEqual({
        premiumWebSearch: true,
        youtubeTranscripts: true,
        xPosts: true,
        plusToolsMigration: { turnedOn: [] },
      });
    });

    it(`counts premium web search as turned on when only page reading was off ${ISSUE}`, () => {
      expect(
        sanitizePlusToolSettings(
          savedBeforeUpdate({ "copilot-web-fetch": { disabledAgents: ["codex"] } })
        ).plusToolsMigration
      ).toEqual({ turnedOn: ["premiumWebSearch"] });
    });

    it(`derives only the switches the saved settings lack and makes no new change record once premium web search is saved ${ISSUE}`, () => {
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

    it.each([
      ["not an object", "recorded"],
      ["missing its list", {}],
    ])(`drops a saved change record that is %s ${ISSUE}`, (_shape, plusToolsMigration) => {
      expect(
        sanitizePlusToolSettings({ premiumWebSearch: true, plusToolsMigration }).plusToolsMigration
      ).toBeUndefined();
    });

    it(`keeps each known name once in a saved change record and drops the rest ${ISSUE}`, () => {
      expect(
        sanitizePlusToolSettings({
          premiumWebSearch: true,
          plusToolsMigration: { turnedOn: ["xPosts", "openArtifacts", 3, "xPosts"] },
        }).plusToolsMigration
      ).toEqual({ turnedOn: ["xPosts"] });
    });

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
