import { act, renderHook } from "@testing-library/react";
import { DEFAULT_SETTINGS } from "@/constants";
import { settingsAtom, settingsStore } from "@/settings/model";
import { notesAtom } from "@/state/vaultDataAtoms";
import { useAllNotes } from "./useAllNotes";

function vaultNote(path: string) {
  const name = path.split("/").pop()!;
  return { path, basename: name.slice(0, name.lastIndexOf(".")) };
}

describe("useAllNotes", () => {
  beforeEach(() => {
    act(() => settingsStore.set(settingsAtom, DEFAULT_SETTINGS));
  });

  describe("useAllNotes()", () => {
    it("offers PDFs and canvases alongside notes, in the vault index's newest-first order, in every chat mode https://github.com/logancyang/obsidian-copilot/issues/3538", () => {
      const pdf = vaultNote("media/Paper.pdf");
      const canvas = vaultNote("boards/Map.canvas");
      const note = vaultNote("notes/Plan.md");
      act(() => settingsStore.set(notesAtom, [pdf, canvas, note]));

      const { result } = renderHook(() => useAllNotes());

      expect(result.current).toEqual([pdf, canvas, note]);
      result.current.forEach((offered, index) => expect(offered).toBe([pdf, canvas, note][index]));
    });

    it("offers notes outside the Copilot folder and project files, not Copilot's own files or project.md https://github.com/Brevilabs/obsidian-copilot-private/issues/961", () => {
      act(() =>
        settingsStore.set(notesAtom, [
          vaultNote("notes/Maya.md"),
          vaultNote("copilot/copilot-conversations/Chat.md"),
          vaultNote("copilot/copilot-custom-prompts/Fix.md"),
          vaultNote("copilot/projects/Trip/project.md"),
          vaultNote("copilot/projects/Trip/Itinerary.md"),
        ])
      );

      const { result } = renderHook(() => useAllNotes());

      expect(result.current.map((note) => note.path)).toEqual([
        "notes/Maya.md",
        "copilot/projects/Trip/Itinerary.md",
      ]);
    });

    it("re-filters against the new Copilot folder when the setting changes", () => {
      act(() =>
        settingsStore.set(notesAtom, [
          vaultNote("copilot/copilot-conversations/Chat.md"),
          vaultNote("team/ai/copilot-conversations/Chat.md"),
        ])
      );
      const { result } = renderHook(() => useAllNotes());

      act(() => settingsStore.set(settingsAtom, { ...DEFAULT_SETTINGS, copilotFolder: "team/ai" }));

      expect(result.current.map((note) => note.path)).toEqual([
        "copilot/copilot-conversations/Chat.md",
      ]);
    });
  });
});
