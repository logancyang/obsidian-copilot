import { outlineScene, type SceneElement } from "@/excalidraw/excalidrawOutline";
import type {
  ExcalidrawApi,
  ExcalidrawCliReply,
  LabelledConnection,
} from "@/excalidraw/excalidrawTools";
import type { SelectionReport } from "@/selection/selectionStore";
import { getVaultBase, toVaultRelative } from "@/utils/vaultPath";
import { ItemView, TFile, type App, type View } from "obsidian";
import { v4 as uuidv4 } from "uuid";

export const EXCALIDRAW_PLUGIN_ID = "obsidian-excalidraw-plugin";
const EXCALIDRAW_VIEW_TYPE = "excalidraw";
// Claude refuses a tool result over 16 MB and the browser can't draw a canvas over about 268 megapixels, so a large
// drawing at full size gave the agent no picture. At 4 megapixels even a drawing full of photos stays under 16 MB.
// https://github.com/logancyang/obsidian-copilot/issues/4827
const MAX_RENDER_PIXELS = 4_000_000;

interface MutableElement {
  x: number;
  y: number;
  width: number;
  height: number;
  points?: number[][];
  containerId?: string | null;
  boundElements?: Array<{ id: string; type: string }> | null;
}

interface ExcalidrawAutomate {
  getAPI(view?: View): ExcalidrawAutomate;
  isExcalidrawFile(file: TFile): boolean;
  getSceneFromFile(file: TFile): Promise<{ elements: SceneElement[] } | null>;
  getBoundingBox(elements: readonly SceneElement[]): { width: number; height: number };
  createPNGBase64(templatePath?: string, scale?: number): Promise<string>;
  executeCLI(request: Record<string, unknown>): Promise<ExcalidrawCliReply>;
  getViewElements(): SceneElement[];
  getViewSelectedElements(): SceneElement[];
  copyViewElementsToEAforEditing(elements: SceneElement[]): void;
  connectObjects(
    from: string,
    fromSide: string | null,
    to: string,
    toSide: string | null,
    options: { startArrowHead: null; endArrowHead: string }
  ): string;
  addText(
    x: number,
    y: number,
    text: string,
    options: { textAlign: string; textVerticalAlign: string }
  ): string;
  getElement(id: string): MutableElement;
  addElementsToView(
    reposition: boolean,
    save: boolean,
    newElementsOnTop: boolean
  ): Promise<boolean>;
  style: { strokeStyle: string; strokeColor: string; roughness?: number; strokeWidth?: number };
  destroy(): void;
}

interface SaveOutcome {
  status: string;
  requestedRevision: number;
  acknowledgedRevision: number | null;
}

type ExcalidrawView = View & { file?: TFile | null; saveWithOutcome(): Promise<SaveOutcome> };

function excalidrawAutomate(app: App): ExcalidrawAutomate | null {
  const { plugins } = app as unknown as {
    plugins?: { getPlugin(id: string): { ea?: ExcalidrawAutomate | null } | null };
  };
  return plugins?.getPlugin(EXCALIDRAW_PLUGIN_ID)?.ea ?? null;
}

// The plugin's onSceneChangeHook has one slot per drawing, owned by the user's own scripts, so the selection is read on demand.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/794
export function activeDrawingSelection(app: App): (() => SelectionReport) | null {
  const ea = excalidrawAutomate(app);
  const view = app.workspace.getActiveViewOfType(ItemView) as ExcalidrawView | null;
  const file = view?.file;
  if (!ea || !view || !file || view.getViewType() !== EXCALIDRAW_VIEW_TYPE) return null;
  return () => {
    const fresh = ea.getAPI(view);
    let outline: string;
    try {
      const selected = fresh.getViewSelectedElements();
      outline = selected.length ? outlineScene(file.path, selected).join("\n") : "";
    } finally {
      fresh.destroy();
    }
    if (!outline) return { location: file.path, context: null };
    return {
      location: file.path,
      key: `excalidraw:${file.path}:${outline}`,
      context: {
        id: uuidv4(),
        content: outline,
        sourceType: "note",
        noteTitle: file.basename,
        notePath: file.path,
        startLine: 0,
        endLine: 0,
      },
    };
  };
}

// executeCLI arrived in Excalidraw 2.29, the first release whose create and apply commands bind labels and arrows both ways.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/787
export function getExcalidrawApi(app: App): ExcalidrawApi | null {
  const ea = excalidrawAutomate(app);
  if (!ea || typeof ea.executeCLI !== "function") return null;
  const vaultPath = (path: string) => toVaultRelative(path, getVaultBase(app));
  const drawing = (path: string) => {
    const file = app.vault.getAbstractFileByPath(vaultPath(path));
    return file instanceof TFile && ea.isExcalidrawFile(file) ? file : null;
  };
  const withFreshApi = async <T>(
    view: View | undefined,
    job: (fresh: ExcalidrawAutomate) => Promise<T>
  ) => {
    const fresh = ea.getAPI(view);
    try {
      return await job(fresh);
    } finally {
      fresh.destroy();
    }
  };

  return Object.freeze({
    async sceneElements(path: string) {
      const file = drawing(path);
      return file ? ((await ea.getSceneFromFile(file))?.elements ?? null) : null;
    },
    renderPng: (path: string, elements: readonly SceneElement[]) =>
      withFreshApi(undefined, async (fresh) => {
        const { width, height } = fresh.getBoundingBox(elements);
        const scale = Math.min(1, Math.sqrt(MAX_RENDER_PIXELS / (width * height)));
        const png = await fresh.createPNGBase64(vaultPath(path), scale);
        return png.replace(/^data:image\/png;base64,/, "");
      }),
    execute: (request: Record<string, unknown>) =>
      ea.executeCLI(
        typeof request.path === "string" ? { ...request, path: vaultPath(request.path) } : request
      ),
    async connectLabelled(path: string, connection: LabelledConnection) {
      const target = vaultPath(path);
      const view = app.workspace
        .getLeavesOfType(EXCALIDRAW_VIEW_TYPE)
        .map((leaf) => leaf.view as ExcalidrawView)
        .find((v) => v.file?.path === target);
      if (!view) throw new Error(`${target} is not open.`);
      return withFreshApi(view, async (fresh) => {
        const scene = fresh.getViewElements();
        const [from, to] = [connection.from, connection.to].map((id) =>
          scene.find((e) => e.id === id && !e.isDeleted)
        );
        if (!from || !to)
          throw new Error(`No element with id ${from ? connection.to : connection.from}.`);
        fresh.copyViewElementsToEAforEditing([from, to]);
        fresh.style.strokeStyle = connection.dashed ? "dashed" : "solid";
        if (connection.color) fresh.style.strokeColor = connection.color;
        // The plugin's own connect draws in the default style, so arrows added to a sketchy drawing came out clean.
        // https://github.com/Brevilabs/obsidian-copilot-private/issues/792
        if (connection.roughness !== undefined) fresh.style.roughness = connection.roughness;
        if (connection.strokeWidth !== undefined) fresh.style.strokeWidth = connection.strokeWidth;
        const arrowId = fresh.connectObjects(
          from.id,
          connection.fromSide ?? null,
          to.id,
          connection.toSide ?? null,
          {
            startArrowHead: null,
            endArrowHead: "arrow",
          }
        );
        const arrow = fresh.getElement(arrowId);
        if (connection.via?.length && arrow.points?.length) {
          const route = [
            arrow.points[0],
            ...connection.via.map(([x, y]) => [x - arrow.x, y - arrow.y]),
            arrow.points[arrow.points.length - 1],
          ];
          const xs = route.map(([x]) => x);
          const ys = route.map(([, y]) => y);
          Object.assign(arrow, {
            points: route,
            width: Math.max(...xs) - Math.min(...xs),
            height: Math.max(...ys) - Math.min(...ys),
          });
        }
        let labelId: string | null = null;
        if (connection.label) {
          labelId = fresh.addText(0, 0, connection.label, {
            textAlign: "center",
            textVerticalAlign: "middle",
          });
          fresh.getElement(labelId).containerId = arrowId;
          arrow.boundElements = [...(arrow.boundElements ?? []), { type: "text", id: labelId }];
        }
        // Saving through addElementsToView only schedules an autosave, so the arrow could be missing from the file the
        // agent reads next; the plugin's own apply saves explicitly and waits for the acknowledgement.
        // https://github.com/Brevilabs/obsidian-copilot-private/issues/787
        await fresh.addElementsToView(false, false, true);
        const saved = await view.saveWithOutcome();
        if (
          saved.acknowledgedRevision === null ||
          saved.acknowledgedRevision < saved.requestedRevision
        ) {
          throw new Error(
            `the new arrow is in the open drawing but did not save (${saved.status}).`
          );
        }
        return { arrowId, labelId };
      });
    },
  });
}
