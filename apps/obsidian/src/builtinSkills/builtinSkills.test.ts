import { DEFAULT_SETTINGS } from "@/constants";
import type { CopilotSettings } from "@/settings/model";
import {
  BUILTIN_SKILLS,
  DEFAULT_BUILTIN_PREFERENCES,
  isBuiltinSkillEnabledFor,
  RETIRED_BUILTIN_SKILLS,
} from "./builtinSkills";

const ISSUE_1191 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1191";

function settingsWith(
  builtinPreferences: NonNullable<CopilotSettings["agentMode"]["skills"]["builtinPreferences"]>,
  overrides: Partial<CopilotSettings> = {}
): CopilotSettings {
  return {
    ...DEFAULT_SETTINGS,
    isPaidUser: true,
    plusLicenseKey: "test-license",
    ...overrides,
    agentMode: {
      ...DEFAULT_SETTINGS.agentMode,
      skills: { ...DEFAULT_SETTINGS.agentMode.skills, builtinPreferences },
    },
  };
}

describe("builtinSkills", () => {
  describe("BUILTIN_SKILLS", () => {
    it(`ships only the Obsidian format skills, in a fixed order, and retires the relay skills that became Copilot tools (${ISSUE_1191})`, () => {
      expect(RETIRED_BUILTIN_SKILLS.map((s) => s.name)).toEqual(
        expect.arrayContaining([
          "copilot-web-search",
          "copilot-web-fetch",
          "copilot-youtube-transcript",
          "copilot-fetch-x",
        ])
      );
      expect(BUILTIN_SKILLS.map((s) => s.name)).toEqual([
        "obsidian-markdown",
        "obsidian-bases",
        "json-canvas",
      ]);
    });

    it("keeps every SKILL.md frontmatter version in sync with the numeric version", () => {
      for (const skill of BUILTIN_SKILLS) {
        expect(skill.skillMd).toContain(`copilot-builtin-version: "${skill.version}"`);
      }
    });
  });

  describe("DEFAULT_BUILTIN_PREFERENCES", () => {
    it("stores each skill's default-off agents as opt-outs (https://github.com/Brevilabs/obsidian-copilot-private/issues/726)", () => {
      expect(DEFAULT_BUILTIN_PREFERENCES).toEqual({
        "json-canvas": { disabledAgents: ["claude", "codex"] },
      });
      expect(DEFAULT_SETTINGS.agentMode.skills.builtinPreferences).toBe(
        DEFAULT_BUILTIN_PREFERENCES
      );
    });
  });

  describe("isBuiltinSkillEnabledFor()", () => {
    it("enables every seeded builtin for every agent when no preference is stored", () => {
      const settings = settingsWith({});
      for (const agent of ["claude", "codex", "opencode"]) {
        expect(isBuiltinSkillEnabledFor(settings, "obsidian-bases", agent)).toBe(true);
      }
    });

    it.each(["obsidian-markdown", "obsidian-bases", "json-canvas"])(
      "keeps opted-in %s on without Plus or a license key",
      (name) => {
        const settings = settingsWith({ [name]: {} }, { isPaidUser: false, plusLicenseKey: "" });
        for (const agent of ["claude", "codex", "opencode"]) {
          expect(isBuiltinSkillEnabledFor(settings, name, agent)).toBe(true);
        }
      }
    );

    it("keeps default-off agents off in a fresh install (https://github.com/Brevilabs/obsidian-copilot-private/issues/726)", () => {
      expect(isBuiltinSkillEnabledFor(DEFAULT_SETTINGS, "json-canvas", "claude")).toBe(false);
      expect(isBuiltinSkillEnabledFor(DEFAULT_SETTINGS, "json-canvas", "codex")).toBe(false);
      expect(isBuiltinSkillEnabledFor(DEFAULT_SETTINGS, "json-canvas", "opencode")).toBe(true);
    });

    it("disables a skill only for the agents the user opted out", () => {
      const settings = settingsWith({ "obsidian-bases": { disabledAgents: ["opencode"] } });
      expect(isBuiltinSkillEnabledFor(settings, "obsidian-bases", "opencode")).toBe(false);
      expect(isBuiltinSkillEnabledFor(settings, "obsidian-bases", "claude")).toBe(true);
    });

    it("disables a skill for every agent when the user turned it off entirely", () => {
      const settings = settingsWith({ "obsidian-markdown": { disabled: true } });
      for (const agent of ["claude", "codex", "opencode"]) {
        expect(isBuiltinSkillEnabledFor(settings, "obsidian-markdown", agent)).toBe(false);
      }
    });

    it(`reports a name that is not a managed builtin, such as a retired relay skill, as disabled (${ISSUE_1191})`, () => {
      expect(isBuiltinSkillEnabledFor(settingsWith({}), "user-authored", "claude")).toBe(false);
      expect(isBuiltinSkillEnabledFor(settingsWith({}), "copilot-web-search", "codex")).toBe(false);
    });
  });
});
