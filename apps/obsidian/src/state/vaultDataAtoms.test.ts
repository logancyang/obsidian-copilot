import { settingsStore } from "@/settings/model";
import { VaultDataManager, foldersAtom, notesAtom } from "@/state/vaultDataAtoms";
import { TFile, TFolder, type App, type TAbstractFile } from "obsidian";

const ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1008";

function vaultFile(path: string, ctime: number): TFile {
  const file = new (TFile as unknown as new (path: string) => TFile)(path);
  return Object.assign(file, { stat: { ctime, mtime: ctime, size: 0 } });
}

const vaultFolder = (path: string): TFolder =>
  new (TFolder as unknown as new (path: string) => TFolder)(path);

function fakeApp(files: TFile[], folders: TFolder[]) {
  const listeners = new Map<string, (file: TAbstractFile) => void>();
  const app = {
    vault: {
      getFiles: () => files,
      getAllLoadedFiles: () => [...folders, ...files],
      getMarkdownFiles: () => [],
      on: (name: string, listener: (file: TAbstractFile) => void) => listeners.set(name, listener),
      off: jest.fn(),
    },
    metadataCache: { on: jest.fn(), off: jest.fn() },
  } as unknown as App;
  return { app, emit: (name: string, file: TAbstractFile) => listeners.get(name)!(file) };
}

describe("vaultDataAtoms", () => {
  afterEach(() => VaultDataManager.getInstance().cleanup());

  describe("VaultDataManager", () => {
    describe("initialize()", () => {
      it(`publishes the notes chat can attach as plain path and basename references, newest first (${ISSUE})`, () => {
        const files = [
          vaultFile("notes/Plan.md", 100),
          vaultFile("media/Paper.pdf", 300),
          vaultFile("media/photo.png", 400),
          vaultFile("boards/Map.canvas", 200),
        ];
        const { app } = fakeApp(files, []);

        VaultDataManager.getInstance().initialize(app);

        expect(settingsStore.get(notesAtom)).toStrictEqual([
          { path: "media/Paper.pdf", basename: "Paper" },
          { path: "boards/Map.canvas", basename: "Map" },
          { path: "notes/Plan.md", basename: "Plan" },
        ]);
      });

      it(`keeps notes created at the same time in the vault's own order (${ISSUE})`, () => {
        const { app } = fakeApp([vaultFile("b.md", 1), vaultFile("a.md", 1)], []);

        VaultDataManager.getInstance().initialize(app);

        expect(settingsStore.get(notesAtom).map((note) => note.path)).toEqual(["b.md", "a.md"]);
      });

      it(`publishes every folder, the vault root included, as its path (${ISSUE})`, () => {
        const { app } = fakeApp(
          [vaultFile("Projects/Plan.md", 1)],
          [vaultFolder("/"), vaultFolder("Projects")]
        );

        VaultDataManager.getInstance().initialize(app);

        expect(settingsStore.get(foldersAtom)).toEqual(["/", "Projects"]);
      });

      it(`republishes after a vault change with the same reference for each unchanged note and a new one for the renamed note (${ISSUE})`, () => {
        const plan = vaultFile("Projects/Plan.md", 2);
        const spec = vaultFile("Projects/Spec.md", 1);
        const { app, emit } = fakeApp([plan, spec], []);
        VaultDataManager.getInstance().initialize(app);
        const [planBefore, specBefore] = settingsStore.get(notesAtom);

        plan.path = "Archive/Plan.md";
        emit("rename", plan);
        const [planAfter, specAfter] = settingsStore.get(notesAtom);

        expect(specAfter).toBe(specBefore);
        expect(planAfter).not.toBe(planBefore);
        expect(planAfter).toStrictEqual({ path: "Archive/Plan.md", basename: "Plan" });
      });
    });
  });
});
