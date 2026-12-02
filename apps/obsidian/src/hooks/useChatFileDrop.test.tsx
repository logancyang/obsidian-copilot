import { useChatFileDrop } from "@/hooks/useChatFileDrop";
import { createEvent, fireEvent, render } from "@testing-library/react";
import { TFile, TFolder, type App } from "obsidian";
import React, { useEffect, useRef } from "react";

interface FakeDrag {
  types?: string[];
  files?: File[];
}

function makeDataTransfer({ types = [], files = [] }: FakeDrag, isDispatching: () => boolean) {
  const items = files.map(() => ({
    kind: "file",
    webkitGetAsEntry: () => ({ isDirectory: false }),
  }));
  return {
    types,
    dropEffect: "",
    get items() {
      return isDispatching() ? items : [];
    },
    get files() {
      return isDispatching() ? files : [];
    },
  };
}

function dispatchDrag(type: "dragOver" | "drop", target: HTMLElement, drag: FakeDrag): void {
  const event = createEvent[type](target, { bubbles: true, cancelable: true });
  let dispatching = true;
  Object.defineProperty(event, "dataTransfer", {
    value: makeDataTransfer(drag, () => dispatching),
  });
  fireEvent(target, event);
  dispatching = false;
}

function vaultFile(path: string): TFile {
  return new (TFile as unknown as new (path: string) => TFile)(path);
}

function makeApp({ draggable = null }: { draggable?: unknown } = {}) {
  const createBinary = jest.fn(async (path: string) => vaultFile(path));
  const app = {
    dragManager: { draggable },
    vault: {
      adapter: { exists: async () => false, mkdir: async () => {} },
      createBinary,
      getAbstractFileByPath: () => null,
    },
    fileManager: { getAvailablePathForAttachment: async (name: string) => `attachments/${name}` },
    workspace: { getActiveFile: () => null },
  } as unknown as App;
  return { app, createBinary };
}

interface HarnessProps {
  app: App;
  setContextNotes?: (update: TFile[] | ((prev: TFile[]) => TFile[])) => void;
  projectFolderPath?: string;
  onAddFolders?: (folderPaths: string[]) => void;
}

const ignoreContextNotes = jest.fn();

function Harness({
  app,
  setContextNotes = ignoreContextNotes,
  projectFolderPath,
  onAddFolders,
}: HarnessProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const innerZoneRef = useRef<HTMLDivElement>(null);
  const { isDragActive } = useChatFileDrop({
    app,
    contextNotes: [],
    setContextNotes,
    selectedImages: [],
    onAddImage: jest.fn(),
    containerRef,
    projectFolderPath,
    onAddFolders,
  });

  useEffect(() => {
    const innerZone = innerZoneRef.current;
    if (!innerZone) return;
    const stopBubble = (event: Event) => event.stopPropagation();
    innerZone.addEventListener("drop", stopBubble);
    return () => innerZone.removeEventListener("drop", stopBubble);
  }, []);

  return (
    <div ref={containerRef}>
      <div data-testid="overlay">{isDragActive ? "active" : "idle"}</div>
      <div ref={innerZoneRef} data-copilot-drop-zone="" data-testid="inner-zone" />
    </div>
  );
}

function renderAndCaptureAttached(app: App, projectFolderPath?: string) {
  const attached = new Promise<TFile[]>((resolve) => {
    const setContextNotes: HarnessProps["setContextNotes"] = (update) =>
      resolve(typeof update === "function" ? update([]) : update);
    render(
      <Harness app={app} setContextNotes={setContextNotes} projectFolderPath={projectFolderPath} />
    );
  });
  return attached;
}

describe("useChatFileDrop", () => {
  describe("useChatFileDrop()", () => {
    it("attaches a note dragged from Obsidian's file explorer without copying it into the vault", async () => {
      const note = vaultFile("Notes/Welcome.md");
      const { app, createBinary } = makeApp({ draggable: { type: "file", file: note } });
      const attached = renderAndCaptureAttached(app);

      dispatchDrag("drop", document.querySelector("[data-testid=overlay]")!, {
        types: ["text/plain", "text/uri-list"],
      });

      await expect(attached).resolves.toEqual([note]);
      expect(createBinary).not.toHaveBeenCalled();
    });

    it("attaches a note dragged from a Copilot row such as Relevant Notes, without showing the drop overlay", async () => {
      const note = vaultFile("Notes/Welcome.md");
      const { app } = makeApp({ draggable: { type: "link", linktext: "Welcome", file: note } });
      const attached = renderAndCaptureAttached(app);
      const overlay = document.querySelector<HTMLElement>("[data-testid=overlay]")!;
      const drag = { types: ["copilot/internal-drag", "text/plain"] };

      dispatchDrag("dragOver", overlay, drag);
      expect(overlay.textContent).toBe("idle");
      dispatchDrag("drop", overlay, drag);

      await expect(attached).resolves.toEqual([note]);
    });

    it("adds a folder dragged from Obsidian's file explorer by its full vault path (https://github.com/logancyang/obsidian-copilot/issues/3858)", () => {
      const folder = new (TFolder as unknown as new (path: string) => TFolder)(
        "Projects/Alpha/docs"
      );
      const { app } = makeApp({ draggable: { type: "folder", file: folder } });
      const onAddFolders = jest.fn();
      render(<Harness app={app} onAddFolders={onAddFolders} />);

      dispatchDrag("drop", document.querySelector("[data-testid=overlay]")!, {
        types: ["text/plain"],
      });

      expect(onAddFolders).toHaveBeenCalledWith(["Projects/Alpha/docs"]);
    });

    it("copies and attaches a file dropped with its name as text, as WeChat sends it, reading the file before the drop event ends (https://github.com/Brevilabs/obsidian-copilot-private/issues/898)", async () => {
      const { app, createBinary } = makeApp();
      const attached = renderAndCaptureAttached(app);
      const report = new File(["data"], "report.pdf", { type: "application/pdf" });
      report.arrayBuffer = () => Promise.resolve(new ArrayBuffer(4));

      dispatchDrag("drop", document.querySelector("[data-testid=overlay]")!, {
        types: ["text/plain", "Files"],
        files: [report],
      });

      await expect(attached).resolves.toEqual([vaultFile("attachments/report.pdf")]);
      expect(createBinary).toHaveBeenCalledWith("attachments/report.pdf", expect.any(ArrayBuffer));
    });

    it("copies a file dropped on a project's chat input into that project's sources folder (https://github.com/Brevilabs/obsidian-copilot-private/issues/898)", async () => {
      const { app, createBinary } = makeApp();
      const attached = renderAndCaptureAttached(app, "copilot/projects/Q4 Launch");
      const report = new File(["data"], "report.pdf", { type: "application/pdf" });
      report.arrayBuffer = () => Promise.resolve(new ArrayBuffer(4));

      dispatchDrag("drop", document.querySelector("[data-testid=overlay]")!, {
        types: ["Files"],
        files: [report],
      });

      await expect(attached).resolves.toEqual([
        vaultFile("copilot/projects/Q4 Launch/sources/report.pdf"),
      ]);
      expect(createBinary).toHaveBeenCalledWith(
        "copilot/projects/Q4 Launch/sources/report.pdf",
        expect.any(ArrayBuffer)
      );
    });

    it("lets a dragged workspace tab pass through to Obsidian without the overlay or an attachment, so the tab can be moved — https://github.com/Brevilabs/obsidian-copilot-private/issues/1084", () => {
      const setContextNotes = jest.fn();
      const { getByTestId } = render(
        <Harness app={makeApp().app} setContextNotes={setContextNotes} />
      );
      const overlay = getByTestId("overlay");
      const tabDrag = { types: ["text/plain"] };
      const obsidianDropListener = jest.fn();
      window.addEventListener("drop", obsidianDropListener);

      dispatchDrag("dragOver", overlay, tabDrag);
      expect(overlay.textContent).toBe("idle");
      dispatchDrag("drop", overlay, tabDrag);
      window.removeEventListener("drop", obsidianDropListener);

      expect(obsidianDropListener).toHaveBeenCalledWith(
        expect.objectContaining({ defaultPrevented: false })
      );
      expect(setContextNotes).not.toHaveBeenCalled();
    });

    it("clears the overlay when a drop lands in an inner zone that stops bubbling", () => {
      const { getByTestId } = render(<Harness app={makeApp().app} />);
      const overlay = getByTestId("overlay");

      dispatchDrag("dragOver", overlay, { types: ["Files"], files: [new File([], "a.pdf")] });
      expect(overlay.textContent).toBe("active");

      dispatchDrag("drop", getByTestId("inner-zone"), { types: ["Files"] });
      expect(overlay.textContent).toBe("idle");
    });
  });
});
