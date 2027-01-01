import { buildBuiltinSkillEnv, getBuiltinSkillEnvRestartPolicy } from "./builtinSkillEnv";
import { getSettings } from "@/settings/model";
import { getMiyoCustomUrl } from "@/miyo/miyoUtils";

jest.mock("@/settings/model", () => ({ getSettings: jest.fn() }));
jest.mock("@/miyo/miyoUtils", () => ({ getMiyoCustomUrl: jest.fn() }));

const mockGetSettings = getSettings as jest.Mock;
const mockGetMiyoCustomUrl = getMiyoCustomUrl as jest.Mock;

describe("builtinSkillEnv", () => {
  beforeEach(() => {
    mockGetSettings.mockReset();
    mockGetMiyoCustomUrl.mockReset();
    mockGetMiyoCustomUrl.mockReturnValue("");
  });

  describe("buildBuiltinSkillEnv()", () => {
    it("injects MIYO_URL when a custom Miyo server URL is set, independent of Plus", () => {
      mockGetSettings.mockReturnValue({ isPaidUser: false });
      mockGetMiyoCustomUrl.mockReturnValue("http://192.168.1.10:8742");
      expect(buildBuiltinSkillEnv()).toEqual({ MIYO_URL: "http://192.168.1.10:8742" });
    });

    it("returns the same empty env for an active Plus user without a custom Miyo URL", () => {
      mockGetSettings.mockReturnValue({ isPaidUser: true, plusLicenseKey: "hydrated-key" });
      const env = buildBuiltinSkillEnv();
      expect(env).toEqual({});
      expect(buildBuiltinSkillEnv()).toBe(env);
    });

    it.each([
      [
        "Current vault with ticked folders",
        { miyoSearchAll: false, miyoExtraSearchFolders: ["Research"] },
      ],
      ["Everything in Miyo", { miyoSearchAll: true, miyoExtraSearchFolders: [] }],
    ])(
      "https://github.com/Brevilabs/obsidian-copilot-private/issues/736 exports no Miyo search scope for %s, because miyo_search reads the scope when it runs",
      (_scope, settings) => {
        mockGetSettings.mockReturnValue({ isPaidUser: false, ...settings });

        expect(buildBuiltinSkillEnv()).toEqual({});
      }
    );
  });

  describe("getBuiltinSkillEnvRestartPolicy()", () => {
    it("refreshes the agent endpoint when connection mode changes with the saved URL unchanged — https://github.com/Brevilabs/obsidian-copilot-private/issues/466", () => {
      const prev = {
        miyoConnectionMode: "remote",
        miyoServerUrl: "http://remote:8742",
      } as ReturnType<typeof getSettings>;
      const next = { ...prev, miyoConnectionMode: "local" } as ReturnType<typeof getSettings>;
      expect(getBuiltinSkillEnvRestartPolicy(prev, next, "opencode")).toBe("deferred");
    });
    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/121 defers the spawn-time refresh when the Miyo server URL changes", () => {
      const prev = { miyoServerUrl: "http://old" } as ReturnType<typeof getSettings>;
      const next = { miyoServerUrl: "http://new" } as ReturnType<typeof getSettings>;

      expect(getBuiltinSkillEnvRestartPolicy(prev, next, "opencode")).toBe("deferred");
    });

    it.each([
      ["isPaidUser", false, true],
      ["plusLicenseKey", "old", "new"],
    ])(
      "keeps the agent running when %s changes, because no agent env carries the license",
      (key, before, after) => {
        const prev = { [key]: before } as unknown as ReturnType<typeof getSettings>;
        const next = { [key]: after } as unknown as ReturnType<typeof getSettings>;

        expect(getBuiltinSkillEnvRestartPolicy(prev, next, "claude")).toBe("none");
      }
    );

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/165 immediately blocks native web tools when Self-Host mode is enabled", () => {
      const prev = { enableSelfHostMode: false } as ReturnType<typeof getSettings>;
      const next = { enableSelfHostMode: true } as ReturnType<typeof getSettings>;

      expect(getBuiltinSkillEnvRestartPolicy(prev, next, "opencode")).toBe("immediate");
    });

    it.each(["claude", "codex"])(
      "https://github.com/Brevilabs/obsidian-copilot-private/issues/165 does not restart %s when OpenCode-only Self-Host routing is enabled",
      (backendId) => {
        const prev = { enableSelfHostMode: false } as ReturnType<typeof getSettings>;
        const next = { enableSelfHostMode: true } as ReturnType<typeof getSettings>;

        expect(getBuiltinSkillEnvRestartPolicy(prev, next, backendId)).toBe("none");
      }
    );

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/165 keeps Claude's shared environment refresh deferred when OpenCode-only routing changes too", () => {
      const prev = { miyoServerUrl: "http://old", enableSelfHostMode: false } as ReturnType<
        typeof getSettings
      >;
      const next = { miyoServerUrl: "http://new", enableSelfHostMode: true } as ReturnType<
        typeof getSettings
      >;

      expect(getBuiltinSkillEnvRestartPolicy(prev, next, "claude")).toBe("deferred");
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/165 defers the OpenCode routing refresh when Self-Host mode is disabled", () => {
      const prev = { enableSelfHostMode: true } as ReturnType<typeof getSettings>;
      const next = { enableSelfHostMode: false } as ReturnType<typeof getSettings>;

      expect(getBuiltinSkillEnvRestartPolicy(prev, next, "opencode")).toBe("deferred");
    });

    it.each([
      ["Search scope tightens", { miyoSearchAll: true }, { miyoSearchAll: false }],
      ["Search scope widens", { miyoSearchAll: false }, { miyoSearchAll: true }],
      [
        "a ticked folder is removed",
        { miyoSearchAll: false, miyoExtraSearchFolders: ["Research", "Chats"] },
        { miyoSearchAll: false, miyoExtraSearchFolders: ["Research"] },
      ],
      [
        "a ticked folder is added",
        { miyoSearchAll: false, miyoExtraSearchFolders: ["Research"] },
        { miyoSearchAll: false, miyoExtraSearchFolders: ["Research", "Chats"] },
      ],
    ])(
      "https://github.com/Brevilabs/obsidian-copilot-private/issues/736 keeps the agent running when %s, because miyo_search reads the scope on each call",
      (_change, before, after) => {
        const base = { enableMiyo: true, enableMiyoSearchSkill: true };
        const prev = { ...base, ...before } as ReturnType<typeof getSettings>;
        const next = { ...base, ...after } as ReturnType<typeof getSettings>;

        expect(getBuiltinSkillEnvRestartPolicy(prev, next, "claude")).toBe("none");
      }
    );

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/121 keeps spawn-time state for unrelated settings changes", () => {
      const prev = { miyoSearchAll: false, contextTurns: 5 } as ReturnType<typeof getSettings>;
      const next = { miyoSearchAll: false, contextTurns: 9 } as ReturnType<typeof getSettings>;

      expect(getBuiltinSkillEnvRestartPolicy(prev, next, "opencode")).toBe("none");
    });
  });
});
