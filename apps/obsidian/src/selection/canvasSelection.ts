import type { SelectionReport } from "@/selection/selectionStore";
import { FileView, type App, type Editor } from "obsidian";
import type { AllCanvasNodeData, CanvasEdgeData } from "obsidian/canvas";
import { v4 as uuidv4 } from "uuid";

interface CanvasItem {
  getData(): AllCanvasNodeData | CanvasEdgeData;
}

interface CanvasNode extends CanvasItem {
  getData(): AllCanvasNodeData;
  getBBox(): unknown;
  readonly isEditing?: boolean;
  readonly child?: { readonly editor?: Editor };
}

interface Canvas {
  readonly selection: ReadonlySet<CanvasItem>;
  readonly nodes: ReadonlyMap<string, CanvasNode>;
  getContainingNodes(bbox: unknown): CanvasNode[];
}

const BLOCK_SEPARATOR = "\n\n---\n\n";

// Obsidian's Canvas has no public selection API, so its internal selection set is read only when its shape matches;
// otherwise the canvas reports no selection rather than throwing after an Obsidian update.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/1086
export function activeCanvasSelection(app: App): (() => SelectionReport) | null {
  const view = app.workspace.getActiveViewOfType(FileView);
  const file = view?.file;
  const canvas = (view as { canvas?: Partial<Canvas> } | null)?.canvas;
  if (!view || !file || view.getViewType() !== "canvas" || !isCanvas(canvas)) return null;
  return () => {
    const content = describeSelection(canvas);
    if (!content.trim()) return { location: file.path, context: null };
    return {
      location: file.path,
      key: `canvas:${file.path}:${content}`,
      context: {
        id: uuidv4(),
        content,
        sourceType: "note",
        noteTitle: file.basename,
        notePath: file.path,
        startLine: 0,
        endLine: 0,
      },
    };
  };
}

function isCanvas(canvas: Partial<Canvas> | undefined): canvas is Canvas {
  return (
    canvas?.selection instanceof Set &&
    canvas.nodes instanceof Map &&
    typeof canvas.getContainingNodes === "function"
  );
}

function describeSelection(canvas: Canvas): string {
  const selected = [...canvas.selection];
  // A card being edited reports only its highlighted text, like a note's editor; reporting the whole card
  // would re-attach the badge on every keystroke. https://github.com/Brevilabs/obsidian-copilot-private/issues/1086
  const [only] = selected as CanvasNode[];
  if (selected.length === 1 && only.isEditing) return only.child?.editor?.getSelection() ?? "";

  const nodes = new Map<string, AllCanvasNodeData>();
  const edges: CanvasEdgeData[] = [];
  for (const item of selected) {
    const data = item.getData();
    if (isEdge(data)) {
      edges.push(data);
      continue;
    }
    nodes.set(data.id, data);
    // Selecting a group selects only the group; its cards are what the user means to share.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/1086
    if (data.type === "group") {
      for (const child of canvas.getContainingNodes((item as CanvasNode).getBBox())) {
        nodes.set(child.getData().id, child.getData());
      }
    }
  }

  const nodeBlocks = [...nodes.values()].sort((a, b) => a.y - b.y || a.x - b.x).map(describeNode);
  const edgeBlocks = edges.map((edge) => describeEdge(edge, canvas.nodes));
  return [...nodeBlocks, ...edgeBlocks].join(BLOCK_SEPARATOR);
}

function isEdge(data: AllCanvasNodeData | CanvasEdgeData): data is CanvasEdgeData {
  return "fromNode" in data;
}

function describeNode(node: AllCanvasNodeData): string {
  switch (node.type) {
    case "text":
      return node.text;
    case "file":
      return `[[${node.file}${node.subpath ?? ""}]]`;
    case "link":
      return node.url;
    case "group":
      return node.label ? `Group: ${node.label}` : "Group";
  }
}

function describeEdge(edge: CanvasEdgeData, nodes: ReadonlyMap<string, CanvasNode>): string {
  const name = (id: string) => {
    const node = nodes.get(id)?.getData();
    return node ? describeNode(node).split("\n")[0].trim() : id;
  };
  const label = edge.label ? ` (${edge.label})` : "";
  return `Connection: ${name(edge.fromNode)} → ${name(edge.toNode)}${label}`;
}
