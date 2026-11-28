import { Notice, TFile, TFolder, type App } from "obsidian";
import type { VaultSplit } from "@/utils/splitByVault";
import type { NoteRef } from "@copilot/protocol/messageContext";
import {
  attachToChat,
  toVaultFiles,
  vaultFileSetter,
  type AttachToChatOptions,
} from "./attachToChat";

const ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1008";

function vaultFile(path: string): TFile {
  return new (TFile as unknown as new (path: string) => TFile)(path);
}

function vaultFolder(path: string): TFolder {
  return new (TFolder as unknown as new (path: string) => TFolder)(path);
}

function outsideFile(name: string, type = ""): File {
  const file = new File([name], name, { type });
  file.arrayBuffer = () => Promise.resolve(new TextEncoder().encode(name).buffer as ArrayBuffer);
  return file;
}

function split(parts: Partial<VaultSplit>): VaultSplit {
  return { vaultItems: [], outsideFiles: [], outsideFolderNames: [], ...parts };
}

function makeApp() {
  const created: { path: string; data: ArrayBuffer }[] = [];
  const app = {
    vault: {
      adapter: { exists: async () => false, mkdir: jest.fn(async () => {}) },
      getAbstractFileByPath: () => null,
      readBinary: jest.fn(async (file: TFile) => new TextEncoder().encode(file.path).buffer),
      createBinary: jest.fn(async (path: string, data: ArrayBuffer) => {
        created.push({ path, data });
        return vaultFile(path);
      }),
    },
    fileManager: {
      getAvailablePathForAttachment: jest.fn(async (name: string) => `attachments/${name}`),
    },
    workspace: { getActiveFile: () => vaultFile("Daily/today.md") },
  };
  return { app: app as unknown as App, created, fileManager: app.fileManager };
}

function makeTargets({
  notes: initialNotes = [] as TFile[],
  images = [] as File[],
  acceptAnyFileType = false,
} = {}) {
  let notes: NoteRef[] = initialNotes;
  const added: File[] = [];
  const folders: string[] = [];
  const options: AttachToChatOptions = {
    contextNotes: initialNotes,
    selectedImages: images,
    onAddImage: (files) => added.push(...files),
    setContextNotes: (update) => {
      notes = update(notes);
    },
    acceptAnyFileType,
    onAddFolders: (folderPaths) => folders.push(...folderPaths),
  };
  return {
    options,
    notes: () => notes.map((note) => note.path),
    images: () => added,
    folders: () => folders,
  };
}

function notices(): string[] {
  return (Notice as unknown as jest.Mock<unknown, [string]>).mock.calls.map(([message]) => message);
}

describe("attachToChat", () => {
  beforeEach(() => {
    (Notice as unknown as jest.Mock).mockClear();
  });

  describe("attachToChat()", () => {
    it("attaches a vault note as context without copying it or showing a notice", async () => {
      const { app, created } = makeApp();
      const targets = makeTargets();

      await attachToChat(app, split({ vaultItems: [vaultFile("Notes/plan.md")] }), targets.options);

      expect(targets.notes()).toEqual(["Notes/plan.md"]);
      expect(created).toEqual([]);
      expect(notices()).toEqual([]);
    });

    it("copies a PDF from outside the vault into Obsidian's attachment location, attaches the copy as context, and names the copy and its folder in a notice (https://github.com/logancyang/obsidian-copilot/issues/4043)", async () => {
      const { app, created, fileManager } = makeApp();
      const targets = makeTargets();

      await attachToChat(
        app,
        split({ outsideFiles: [outsideFile("report.pdf", "application/pdf")] }),
        targets.options
      );

      expect(fileManager.getAvailablePathForAttachment).toHaveBeenCalledWith(
        "report.pdf",
        "Daily/today.md"
      );
      expect(created.map((entry) => entry.path)).toEqual(["attachments/report.pdf"]);
      expect(new TextDecoder().decode(created[0].data)).toBe("report.pdf");
      expect(targets.notes()).toEqual(["attachments/report.pdf"]);
      expect(notices()).toEqual(["Copied report.pdf into attachments/"]);
    });

    it("copies a file from the computer into the project's sources folder instead of the attachment folder inside a project, and names that folder in the notice (https://github.com/Brevilabs/obsidian-copilot-private/issues/898)", async () => {
      const { app, created, fileManager } = makeApp();
      const targets = makeTargets();

      await attachToChat(
        app,
        split({ outsideFiles: [outsideFile("report.pdf", "application/pdf")] }),
        { ...targets.options, projectFolderPath: "copilot/projects/Q4 Launch" }
      );

      expect(created.map((entry) => entry.path)).toEqual([
        "copilot/projects/Q4 Launch/sources/report.pdf",
      ]);
      expect(fileManager.getAvailablePathForAttachment).not.toHaveBeenCalled();
      expect(targets.notes()).toEqual(["copilot/projects/Q4 Launch/sources/report.pdf"]);
      expect(notices()).toEqual(["Copied report.pdf into copilot/projects/Q4 Launch/sources/"]);
    });

    it("names every file copied from one drop in a single notice (https://github.com/Brevilabs/obsidian-copilot-private/issues/898)", async () => {
      const { app } = makeApp();
      const targets = makeTargets();

      await attachToChat(
        app,
        split({
          vaultItems: [vaultFile("Notes/plan.md")],
          outsideFiles: [
            outsideFile("report.pdf", "application/pdf"),
            outsideFile("brief.pdf", "application/pdf"),
          ],
        }),
        targets.options
      );

      expect(targets.notes()).toEqual([
        "Notes/plan.md",
        "attachments/report.pdf",
        "attachments/brief.pdf",
      ]);
      expect(notices()).toEqual(["Copied report.pdf, brief.pdf into attachments/"]);
    });

    it("names the copy Obsidian made and says it went to the root of the vault when that is the attachment location (https://github.com/Brevilabs/obsidian-copilot-private/issues/898)", async () => {
      const { app, fileManager } = makeApp();
      fileManager.getAvailablePathForAttachment.mockResolvedValueOnce("report 1.pdf");
      const targets = makeTargets();

      await attachToChat(
        app,
        split({ outsideFiles: [outsideFile("report.pdf", "application/pdf")] }),
        targets.options
      );

      expect(targets.notes()).toEqual(["report 1.pdf"]);
      expect(notices()).toEqual(["Copied report 1.pdf into the root of your vault"]);
    });

    it("sends an outside image to the image tray as is and a vault image as its file contents, copying neither", async () => {
      const { app, created } = makeApp();
      const targets = makeTargets();
      const photo = outsideFile("photo.png", "image/png");

      await attachToChat(
        app,
        split({ vaultItems: [vaultFile("Media/chart.jpg")], outsideFiles: [photo] }),
        targets.options
      );

      expect(targets.images().map((image) => [image.name, image.type])).toEqual([
        ["chart.jpg", "image/jpeg"],
        ["photo.png", "image/png"],
      ]);
      expect(targets.notes()).toEqual([]);
      expect(created).toEqual([]);
    });

    it("attaches vault items and outside files from the same drop together — https://github.com/Brevilabs/obsidian-copilot-private/issues/898", async () => {
      const { app } = makeApp();
      const targets = makeTargets();

      await attachToChat(
        app,
        split({
          vaultItems: [vaultFile("Notes/plan.md")],
          outsideFiles: [outsideFile("report.pdf", "application/pdf")],
        }),
        targets.options
      );

      expect(targets.notes()).toEqual(["Notes/plan.md", "attachments/report.pdf"]);
    });

    it("says a note or image is already in the context instead of attaching it twice", async () => {
      const { app } = makeApp();
      const plan = vaultFile("Notes/plan.md");
      const targets = makeTargets({ notes: [plan], images: [outsideFile("photo.png")] });

      await attachToChat(
        app,
        split({ vaultItems: [plan], outsideFiles: [outsideFile("photo.png", "image/png")] }),
        targets.options
      );

      expect(targets.notes()).toEqual(["Notes/plan.md"]);
      expect(targets.images()).toEqual([]);
      expect(notices()).toEqual([
        "This note is already in the context",
        "This image is already in the context",
      ]);
    });

    it("names a file type chat cannot read in the same notice whether it comes from the vault or the computer, and copies nothing", async () => {
      const { app, created } = makeApp();
      const targets = makeTargets();

      await attachToChat(
        app,
        split({
          vaultItems: [vaultFile("Data/sales.csv")],
          outsideFiles: [outsideFile("brief.docx", "application/msword")],
        }),
        targets.options
      );

      expect(created).toEqual([]);
      expect(targets.notes()).toEqual([]);
      expect(notices()).toEqual([
        "Can't attach sales.csv: chat accepts images and md, canvas, base, pdf files.",
        "Can't attach brief.docx: chat accepts images and md, canvas, base, pdf files.",
      ]);
    });

    it("attaches a file of any type when any type is accepted, as in Agent Chat (https://github.com/logancyang/obsidian-copilot/issues/4043)", async () => {
      const { app, created } = makeApp();
      const targets = makeTargets({ acceptAnyFileType: true });

      await attachToChat(
        app,
        split({
          vaultItems: [vaultFile("Data/sales.csv")],
          outsideFiles: [outsideFile("brief.docx", "application/msword")],
        }),
        targets.options
      );

      expect(created.map((entry) => entry.path)).toEqual(["attachments/brief.docx"]);
      expect(targets.notes()).toEqual(["Data/sales.csv", "attachments/brief.docx"]);
      expect(notices()).toEqual(["Copied brief.docx into attachments/"]);
    });

    it("adds a vault folder by its full vault path, names a folder from the computer in a notice, and attaches the files dropped with them (https://github.com/logancyang/obsidian-copilot/issues/3858)", async () => {
      const { app } = makeApp();
      const targets = makeTargets();

      await attachToChat(
        app,
        split({
          vaultItems: [vaultFolder("Research/Pricing"), vaultFile("Notes/plan.md")],
          outsideFolderNames: ["my-codebase"],
        }),
        targets.options
      );

      expect(targets.folders()).toEqual(["Research/Pricing"]);
      expect(notices()).toEqual(["Folders can't be attached to a message: my-codebase"]);
      expect(targets.notes()).toEqual(["Notes/plan.md"]);
    });

    it("names a vault folder in the notice too when the chat does not take folders (https://github.com/logancyang/obsidian-copilot/issues/3858)", async () => {
      const { app } = makeApp();
      const options = { ...makeTargets().options, onAddFolders: undefined };

      await attachToChat(
        app,
        split({
          vaultItems: [vaultFolder("Research/Pricing")],
          outsideFolderNames: ["my-codebase"],
        }),
        options
      );

      expect(notices()).toEqual(["Folders can't be attached to a message: Pricing, my-codebase"]);
    });

    it("shows a notice naming the file when copying it into the vault fails, and still attaches the rest", async () => {
      const { app } = makeApp();
      (app.vault.createBinary as jest.Mock).mockRejectedValueOnce(new Error("disk full"));
      const targets = makeTargets();

      await attachToChat(
        app,
        split({
          outsideFiles: [
            outsideFile("first.pdf", "application/pdf"),
            outsideFile("second.pdf", "application/pdf"),
          ],
        }),
        targets.options
      );

      expect(notices()).toEqual([
        "Could not add first.pdf to the vault.",
        "Copied second.pdf into attachments/",
      ]);
      expect(targets.notes()).toEqual(["attachments/second.pdf"]);
    });
  });

  describe("toVaultFiles()", () => {
    function vaultOf(files: TFile[]): App {
      const byPath = new Map(files.map((file) => [file.path, file]));
      return {
        vault: { getAbstractFileByPath: (path: string) => byPath.get(path) ?? null },
      } as unknown as App;
    }

    it(`turns a plain note reference into the vault file at its path (${ISSUE})`, () => {
      const plan = vaultFile("Projects/Plan.md");

      const files = toVaultFiles(vaultOf([plan]), [{ path: "Projects/Plan.md", basename: "Plan" }]);

      expect(files).toHaveLength(1);
      expect(files[0]).toBe(plan);
    });

    it(`hands back a vault file it is given as that same file, even one the vault no longer holds (${ISSUE})`, () => {
      const deleted = vaultFile("Projects/Deleted.md");

      const files = toVaultFiles(vaultOf([]), [deleted]);

      expect(files).toHaveLength(1);
      expect(files[0]).toBe(deleted);
    });

    it(`drops a plain reference whose path holds no file, or holds a folder (${ISSUE})`, () => {
      const app = {
        vault: {
          getAbstractFileByPath: (path: string) => (path === "Projects" ? vaultFolder(path) : null),
        },
      } as unknown as App;

      const files = toVaultFiles(app, [
        { path: "Gone.md", basename: "Gone" },
        { path: "Projects", basename: "Projects" },
      ]);

      expect(files).toEqual([]);
    });
  });

  describe("vaultFileSetter()", () => {
    it(`applies a composer update to the vault files it was given and stores vault files for the notes the update added (${ISSUE})`, () => {
      const attached = vaultFile("Projects/Attached.md");
      const plan = vaultFile("Projects/Plan.md");
      const app = {
        vault: { getAbstractFileByPath: (path: string) => (path === plan.path ? plan : null) },
      } as unknown as App;
      let stored: TFile[] = [attached];
      const setter = vaultFileSetter(app, (update) => {
        stored = update(stored);
      });

      setter((prev) => [...prev, { path: "Projects/Plan.md", basename: "Plan" }]);

      expect(stored).toHaveLength(2);
      expect(stored[0]).toBe(attached);
      expect(stored[1]).toBe(plan);
    });

    it(`stores a plain list of references as the vault files at their paths (${ISSUE})`, () => {
      const plan = vaultFile("Projects/Plan.md");
      const app = {
        vault: { getAbstractFileByPath: (path: string) => (path === plan.path ? plan : null) },
      } as unknown as App;
      let stored: TFile[] = [vaultFile("Projects/Old.md")];
      const setter = vaultFileSetter(app, (update) => {
        stored = update(stored);
      });

      setter([{ path: "Projects/Plan.md", basename: "Plan" }]);

      expect(stored).toEqual([plan]);
      expect(stored[0]).toBe(plan);
    });
  });
});
