import { GLOBAL_SCOPE } from "@/agentMode/session/scope";
import type { ProjectConfig } from "@/aiParams";
import { useChatProject } from "@/projects/chatProject";
import { updateCachedProjectRecords } from "@/projects/state";
import { setSettings } from "@/settings/model";
import { act, renderHook } from "@testing-library/react";

const FALL_LAUNCH: ProjectConfig = {
  id: "fall-launch",
  name: "Fall launch",
  systemPrompt: "",
  contextSource: {},
  created: 0,
  UsageTimestamps: 0,
};

describe("chatProject", () => {
  beforeEach(() => {
    setSettings({ copilotFolder: "copilot" });
    act(() =>
      updateCachedProjectRecords([
        {
          project: FALL_LAUNCH,
          filePath: "copilot/projects/fall-launch/project.md",
          folderName: "fall-launch",
        },
      ])
    );
  });

  describe("useChatProject()", () => {
    it("gives a chat in a project that project and its folder, where files attached to the chat are kept, for https://github.com/Brevilabs/obsidian-copilot-private/issues/1132", () => {
      const { result } = renderHook(() => useChatProject("fall-launch"));

      expect(result.current).toEqual({
        project: FALL_LAUNCH,
        folderPath: "copilot/projects/fall-launch",
      });
    });

    it("gives a chat outside any project no project and no folder", () => {
      const { result } = renderHook(() => useChatProject(GLOBAL_SCOPE));

      expect(result.current).toEqual({ project: undefined, folderPath: undefined });
    });

    it("drops the project and its folder once the chat's project no longer exists, for https://github.com/Brevilabs/obsidian-copilot-private/issues/1132", () => {
      const { result } = renderHook(() => useChatProject("fall-launch"));

      act(() => updateCachedProjectRecords([]));

      expect(result.current).toEqual({ project: undefined, folderPath: undefined });
    });
  });
});
