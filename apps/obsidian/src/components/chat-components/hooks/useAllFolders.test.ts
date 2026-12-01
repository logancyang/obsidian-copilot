import { act, renderHook } from "@testing-library/react";
import { DEFAULT_SETTINGS } from "@/constants";
import { settingsAtom, settingsStore } from "@/settings/model";
import { foldersAtom } from "@/state/vaultDataAtoms";
import { useAllFolders } from "./useAllFolders";

describe("useAllFolders", () => {
  describe("useAllFolders()", () => {
    it("offers folders outside the Copilot folder and the projects folders, not Copilot's own folders https://github.com/Brevilabs/obsidian-copilot-private/issues/961", () => {
      act(() => {
        settingsStore.set(settingsAtom, DEFAULT_SETTINGS);
        settingsStore.set(foldersAtom, [
          "notes",
          "copilot",
          "copilot/teammates/maya",
          "copilot/projects",
          "copilot/projects/Trip",
        ]);
      });

      const { result } = renderHook(() => useAllFolders());

      expect(result.current).toEqual(["notes", "copilot/projects", "copilot/projects/Trip"]);
    });
  });
});
