import { mockTFile } from "@/__tests__/mockObsidian";
import { refreshOpenNotes } from "@/agentMode/session/refreshOpenNotes";
import { ItemView, TextFileView, type App, type TFile, type WorkspaceLeaf } from "obsidian";

interface FileTime {
  mtime: number;
  size: number;
}

function openNote(path: string, knownToObsidian: FileTime): WorkspaceLeaf {
  const view = Object.create(TextFileView.prototype) as TextFileView;
  view.file = mockTFile({ path, stat: { ctime: 0, ...knownToObsidian } });
  return { view } as unknown as WorkspaceLeaf;
}

function makeApp(leaves: WorkspaceLeaf[], disk: Record<string, FileTime>) {
  const append = jest.fn((_file: TFile, _data: string) => Promise.resolve());
  const stat = jest.fn((path: string) =>
    Promise.resolve(disk[path] ? { type: "file", ctime: 0, ...disk[path] } : null)
  );
  const app = {
    workspace: {
      iterateAllLeaves: (visit: (leaf: WorkspaceLeaf) => void) => leaves.forEach(visit),
    },
    vault: { adapter: { stat }, append },
  } as unknown as App;
  return { app, append, stat };
}

describe("refreshOpenNotes", () => {
  describe("refreshOpenNotes()", () => {
    it("leaves an open note alone when Obsidian already knows its current version", async () => {
      const { app, append } = makeApp([openNote("plan.md", { mtime: 1, size: 10 })], {
        "plan.md": { mtime: 1, size: 10 },
      });

      await refreshOpenNotes(app);

      expect(append).not.toHaveBeenCalled();
    });

    it.each([
      ["time", { mtime: 2, size: 10 }],
      ["size", { mtime: 1, size: 12 }],
    ])(
      "makes Obsidian read an open note again, adding no text, when its %s on disk is different https://github.com/logancyang/obsidian-copilot/issues/4865",
      async (_difference, onDisk) => {
        const leaf = openNote("plan.md", { mtime: 1, size: 10 });
        const { app, append } = makeApp([leaf], { "plan.md": onDisk });

        await refreshOpenNotes(app);

        expect(append.mock.calls).toEqual([[(leaf.view as TextFileView).file, ""]]);
      }
    );

    it("never recreates an open note that was deleted on disk", async () => {
      const { app, append } = makeApp([openNote("gone.md", { mtime: 1, size: 10 })], {});

      await refreshOpenNotes(app);

      expect(append).not.toHaveBeenCalled();
    });

    it("checks a note open in two tabs once and skips tabs that hold no text file", async () => {
      const leaf = openNote("plan.md", { mtime: 1, size: 10 });
      const chat = {
        view: Object.create(ItemView.prototype) as ItemView,
      } as unknown as WorkspaceLeaf;
      const { app, stat } = makeApp([leaf, leaf, chat], { "plan.md": { mtime: 1, size: 10 } });

      await refreshOpenNotes(app);

      expect(stat.mock.calls).toEqual([["plan.md"]]);
    });

    it("still refreshes the other open notes when one cannot be refreshed, then reports the failure", async () => {
      const locked = openNote("locked.md", { mtime: 1, size: 10 });
      const plan = openNote("plan.md", { mtime: 1, size: 10 });
      const { app, append } = makeApp([locked, plan], {
        "locked.md": { mtime: 2, size: 10 },
        "plan.md": { mtime: 2, size: 10 },
      });
      append.mockRejectedValueOnce(new Error("EPERM"));

      await expect(refreshOpenNotes(app)).rejects.toThrow("EPERM");

      expect(append.mock.calls.map(([file]) => file.path)).toEqual(["locked.md", "plan.md"]);
    });
  });
});
