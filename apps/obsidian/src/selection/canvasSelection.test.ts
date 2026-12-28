jest.mock("obsidian", () => ({
  ...jest.requireActual<Record<string, unknown>>("obsidian"),
  FileView: class FileView {},
}));

import { activeCanvasSelection } from "@/selection/canvasSelection";
import type { App } from "obsidian";
import type { AllCanvasNodeData, CanvasEdgeData } from "obsidian/canvas";

const ISSUE_1086 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1086";
const BOX = { width: 200, height: 100 };

function node(data: AllCanvasNodeData, extra: Record<string, unknown> = {}) {
  return { getData: () => data, getBBox: () => ({ id: data.id }), ...extra };
}

function edge(data: CanvasEdgeData) {
  return { getData: () => data };
}

const idea = node({
  id: "idea",
  type: "text",
  x: 0,
  y: 0,
  ...BOX,
  text: "First idea\nwith detail",
});
const next = node({ id: "next", type: "text", x: 300, y: 0, ...BOX, text: "Second idea" });
const note = node({
  id: "note",
  type: "file",
  x: 0,
  y: 200,
  ...BOX,
  file: "Research/Sources.md",
  subpath: "#Papers",
});
const site = node({ id: "site", type: "link", x: 300, y: 200, ...BOX, url: "https://obsidian.md" });
const group = node({
  id: "group",
  type: "group",
  x: -50,
  y: -50,
  width: 600,
  height: 200,
  label: "Ideas",
});
const leadsTo = edge({
  id: "leadsTo",
  fromNode: "idea",
  fromSide: "right",
  toNode: "next",
  toSide: "left",
  label: "leads to",
});

function openCanvas(
  selected: readonly object[],
  { viewType = "canvas", canvas = {} }: { viewType?: string; canvas?: Record<string, unknown> } = {}
) {
  const nodes = [idea, next, note, site, group];
  const view = {
    file: { path: "Boards/Plan.canvas", basename: "Plan" },
    getViewType: () => viewType,
    canvas: {
      selection: new Set(selected),
      nodes: new Map(nodes.map((n) => [n.getData().id, n])),
      getContainingNodes: (bbox: { id: string }) =>
        bbox.id === "group" ? [group, idea, next] : [],
      ...canvas,
    },
  };
  return { workspace: { getActiveViewOfType: () => view } } as unknown as App;
}

describe("canvasSelection", () => {
  describe("activeCanvasSelection()", () => {
    it(`reports a selected text card's text under the canvas path (${ISSUE_1086})`, () => {
      expect(activeCanvasSelection(openCanvas([next]))?.()).toMatchObject({
        location: "Boards/Plan.canvas",
        key: "canvas:Boards/Plan.canvas:Second idea",
        context: {
          content: "Second idea",
          sourceType: "note",
          noteTitle: "Plan",
          notePath: "Boards/Plan.canvas",
          startLine: 0,
          endLine: 0,
        },
      });
    });

    it(`batches every selected card and connection into one selection in reading order (${ISSUE_1086})`, () => {
      const app = openCanvas([site, leadsTo, note, next, idea]);

      expect(activeCanvasSelection(app)?.()?.context?.content).toBe(
        [
          "First idea\nwith detail",
          "Second idea",
          "[[Research/Sources.md#Papers]]",
          "https://obsidian.md",
          "Connection: First idea → Second idea (leads to)",
        ].join("\n\n---\n\n")
      );
    });

    it(`includes the cards inside a selected group once, after the group's label (${ISSUE_1086})`, () => {
      const app = openCanvas([idea, group]);

      expect(activeCanvasSelection(app)?.()?.context?.content).toBe(
        ["Group: Ideas", "First idea\nwith detail", "Second idea"].join("\n\n---\n\n")
      );
    });

    it(`gives the same selection the same key whichever order its items were selected in (${ISSUE_1086})`, () => {
      const forward = activeCanvasSelection(openCanvas([idea, note]))?.();
      const backward = activeCanvasSelection(openCanvas([note, idea]))?.();

      expect(forward && "key" in forward && forward.key).toBe(
        backward && "key" in backward && backward.key
      );
    });

    it(`reports nothing selected when no card or connection is selected (${ISSUE_1086})`, () => {
      expect(activeCanvasSelection(openCanvas([]))?.()).toEqual({
        location: "Boards/Plan.canvas",
        context: null,
      });
    });

    it(`reports only the text highlighted in a card being edited (${ISSUE_1086})`, () => {
      const editing = node(idea.getData(), {
        isEditing: true,
        child: { editor: { getSelection: () => "First" } },
      });

      expect(activeCanvasSelection(openCanvas([editing]))?.()?.context?.content).toBe("First");
    });

    it(`reports nothing selected while a card is edited with no text highlighted (${ISSUE_1086})`, () => {
      const editing = node(idea.getData(), {
        isEditing: true,
        child: { editor: { getSelection: () => "" } },
      });

      expect(activeCanvasSelection(openCanvas([editing]))?.()).toEqual({
        location: "Boards/Plan.canvas",
        context: null,
      });
    });

    it(`returns no reader when the active file view is not a canvas (${ISSUE_1086})`, () => {
      expect(activeCanvasSelection(openCanvas([idea], { viewType: "markdown" }))).toBeNull();
    });

    it.each(["selection", "nodes", "getContainingNodes"])(
      `returns no reader when the canvas no longer exposes %s (${ISSUE_1086})`,
      (internal) => {
        const app = openCanvas([idea], { canvas: { [internal]: undefined } });

        expect(activeCanvasSelection(app)).toBeNull();
      }
    );
  });
});
