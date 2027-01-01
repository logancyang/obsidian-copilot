import { outlineScene, type SceneElement } from "@/excalidraw/excalidrawOutline";

export const EXCALIDRAW_READ_TOOL_NAME = "excalidraw_read";
export const EXCALIDRAW_RENDER_TOOL_NAME = "excalidraw_render";
export const EXCALIDRAW_WRITE_TOOL_NAME = "excalidraw_write";
export const EXCALIDRAW_TOOL_NAMES: ReadonlySet<string> = new Set([
  EXCALIDRAW_READ_TOOL_NAME,
  EXCALIDRAW_RENDER_TOOL_NAME,
  EXCALIDRAW_WRITE_TOOL_NAME,
]);

export const EXCALIDRAW_TURNED_OFF_TEXT =
  "The Excalidraw tools are not available because the Excalidraw plugin (2.29 or later) is not enabled. Tell the user; don't call them again.";

// Codex cuts the middle out of any MCP output over about 40,000 UTF-8 bytes, so element JSON asked for by id stays under it.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/787
const MAX_ELEMENT_JSON_BYTES = 32_000;

const PATH = {
  type: "string",
  description: "Vault-relative path of the drawing, including .excalidraw.md or .excalidraw.",
};

const FONT = {
  type: "integer",
  description: "5 Excalifont, 1 Virgil, 2 Helvetica, 3 Cascadia, 6 Nunito, 8 Comic Shanns.",
};

const STYLE = {
  strokeColor: { type: "string" },
  backgroundColor: { type: "string" },
  strokeStyle: { enum: ["solid", "dashed", "dotted"] },
  fillStyle: { enum: ["hachure", "cross-hatch", "solid", "zigzag"] },
  strokeWidth: { type: "number" },
  roughness: { type: "number", description: "0 clean, 1 sketchy, 2 very sketchy." },
  opacity: { type: "number", description: "0-100." },
};

const ICON = {
  type: "object",
  required: ["id", "icon"],
  properties: {
    id: { type: "string" },
    icon: { type: "string", description: "Lucide icon name, such as database or server." },
    x: { type: "number" },
    y: { type: "number" },
    size: { type: "number", description: "Width of the icon's square; 96 by default." },
    strokeColor: { type: "string" },
    strokeWidth: { type: "number" },
    roughness: { type: "number" },
    opacity: { type: "number" },
  },
};

const ELEMENT = {
  type: "object",
  required: ["type"],
  properties: {
    id: { type: "string", description: "Your own id, for arrows' start and end." },
    type: {
      enum: ["rectangle", "ellipse", "diamond", "text", "arrow", "line", "frame", "stickynote"],
    },
    x: { type: "number" },
    y: { type: "number" },
    width: { type: "number" },
    height: { type: "number" },
    label: {
      type: "object",
      properties: {
        text: { type: "string" },
        fontFamily: FONT,
        fontSize: { type: "number" },
        verticalAlign: { enum: ["top", "middle", "bottom"] },
      },
      description: "Text inside a rectangle, ellipse, diamond or stickynote, or on an arrow.",
    },
    text: { type: "string", description: "Only for free-standing text elements." },
    // Excalidraw reads x as the text's anchor only when it creates the text, and agents had to find that rule by trial.
    // https://github.com/logancyang/obsidian-copilot/issues/4836
    textAlign: {
      enum: ["left", "center", "right"],
      description:
        "Only for free-standing text elements. In elements and add, x is the text's left edge, centre or right edge to match textAlign. In update, and in excalidraw_read, x is always its left edge.",
    },
    fontFamily: FONT,
    fontSize: { type: "number" },
    start: { type: "object", properties: { id: { type: "string" } } },
    end: { type: "object", properties: { id: { type: "string" } } },
    points: {
      type: "array",
      // Excalidraw rejects a line or arrow outside 2–100 points, and agents only learned the cap from that rejection.
      // https://github.com/logancyang/obsidian-copilot/issues/4070
      minItems: 2,
      maxItems: 100,
      items: { type: "array", items: { type: "number" } },
    },
    ...STYLE,
    roundness: {
      type: ["object", "null"],
      properties: { type: { enum: [2, 3] } },
      description: "Rounded corners: {type: 3} for rectangles, {type: 2} for other shapes.",
    },
    name: {
      type: "string",
      description:
        "A frame's title; frames take name, never label. This tool can't rename a frame later.",
    },
    children: { type: "array", items: { type: "string" }, description: "Ids a frame holds." },
  },
};

// Codex asks the user to approve MCP calls unless the tool is read-only, and reading or rendering changes nothing.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/787
const READ_ONLY = Object.freeze({
  readOnlyHint: true,
  destructiveHint: false,
  openWorldHint: false,
});
const WRITES = Object.freeze({ readOnlyHint: false, destructiveHint: false, openWorldHint: false });

export const EXCALIDRAW_READ_TOOL = Object.freeze({
  name: EXCALIDRAW_READ_TOOL_NAME,
  description: `Read an Obsidian Excalidraw drawing (.excalidraw.md or .excalidraw) as a compact outline: containers with their members; shapes with id, label, position (top-left x,y and width x height), colour and link; arrows as From -> To "label"; free text; and overlaps with draw order. Positions and draw order carry meaning: a sticker, badge or highlight normally sits on top of the shape it marks, and a large filled shape under smaller ones is a background or lane. A small shape or text tucked under a filled shape is usually a stacking mistake: go by where it sits and which shape it overlaps most, and tell the user it is partly hidden. Pass ids, or a group id, to get those elements' full JSON. Use this instead of opening or decoding the file.`,
  inputSchema: {
    type: "object",
    properties: {
      path: PATH,
      ids: {
        type: "array",
        items: { type: "string" },
        description: "Element ids whose full JSON you need.",
      },
    },
    required: ["path"],
  },
  annotations: READ_ONLY,
});

export const EXCALIDRAW_RENDER_TOOL = Object.freeze({
  name: EXCALIDRAW_RENDER_TOOL_NAME,
  description: `Render a saved Excalidraw drawing as a PNG image. After creating or editing a drawing, look at it before you answer, and fix overlapping shapes, labels that overflow or miss their shape, crowded areas, and arrows that cut through shapes or labels.`,
  inputSchema: { type: "object", properties: { path: PATH }, required: ["path"] },
  annotations: READ_ONLY,
});

// One write tool for new and existing drawings: in the tool-design eval it drew as well as separate create and edit
// tools, with fewer failed calls and fewer tokens for Codex.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/787
export const EXCALIDRAW_WRITE_TOOL = Object.freeze({
  name: EXCALIDRAW_WRITE_TOOL_NAME,
  description: `Create or change an Obsidian Excalidraw drawing: pass elements for a new drawing, or operations for an existing one.

New drawing (elements): Create a new Obsidian Excalidraw drawing. The Excalidraw plugin writes the file, binds each label to its shape and each arrow to both ends. Never write or patch Excalidraw files yourself: a hand-written file garbles labels and detaches arrows. It never overwrites an existing path.
Give each shape a local id, type, x, y, width, height and label {text}; text inside a shape goes in label, never in a separate text element on top. Connect shapes with arrows whose start {id} and end {id} name shapes in this call; put the arrow's x,y on the source's edge and its last point on the target's edge, with bend points to route around other shapes. Arrows can't attach to a stickynote: use a rectangle for a note an arrow starts or ends at. Use an arrow with endArrowhead null for a plain connector, never a line. Later elements are drawn on top: put a group's background rectangle before its members and a sticker after the shape it marks. Don't put connected shapes in a frame: frames clip arrows that leave them.
Layout: one flow direction, 60-100 px gaps, and boxes wide enough for their label (about 11 px per character at font size 20). The reply maps your ids to the real ones.
Groups: groups [[ids..], ..] makes each list one group.
Icons: icons [{id, icon, x, y, size}] places Lucide icons as editable shapes, each in its own group. An unknown icon name rejects the whole call.

Existing drawing (operations): Change an existing Obsidian Excalidraw drawing; Obsidian opens it if it isn't open. Get ids from excalidraw_read. The operations apply together:
- {"op":"update","id":..,"set":{..}} moves (x, y), resizes, restyles (the element style fields except roundness), links (link) or rewrites text. To change a label's text or font, update the label's own text id with {"text": ..} or {"fontFamily": ..}. This tool can't rename a frame, so name it when you create it. An arrow's points can't be updated: to reroute it, delete it and connect again with via.
- {"op":"delete","ids":[..]} removes elements and their labels. Delete the arrows into and out of a removed shape too.
- {"op":"add","elements":[..]} adds elements as for a new drawing, drawn on top. Its arrows can only attach to shapes added in the same operation; connect existing shapes with connect.
- {"op":"group","ids":[..]} puts existing elements, or ones added earlier in the same call, in one new group.
- {"op":"lucide","id":..,"icon":..,"x":..,"y":..,"size":..} adds an icon as for a new drawing; the reply names its group id. Other operations can't take an icon's id or group id: to group, move or delete the icon, use the member ids excalidraw_read lists for its group id, in a later call.
- {"op":"connect","from":..,"to":..} adds an arrow attached to two existing shapes; optional fromSide and toSide (top, bottom, left, right), via (bend points [[x,y],..] to route it around shapes, as for a loop back), label, dashed (true), color, roughness and strokeWidth.
Make room before inserting by moving the shapes that follow. Keep every id you didn't mean to change: links and block references point at them.`,
  inputSchema: {
    type: "object",
    properties: {
      path: PATH,
      elements: { type: "array", minItems: 1, items: ELEMENT },
      groups: { type: "array", items: { type: "array", items: { type: "string" } } },
      icons: { type: "array", items: ICON },
      operations: {
        type: "array",
        minItems: 1,
        // The Excalidraw plugin rejects more than 100 operations per apply, and agents only learned the cap from that rejection.
        // https://github.com/logancyang/obsidian-copilot/issues/4010
        maxItems: 100,
        items: {
          type: "object",
          required: ["op"],
          properties: {
            op: { enum: ["update", "delete", "add", "group", "lucide", "connect"] },
            id: { type: "string" },
            set: { type: "object" },
            ids: { type: "array", items: { type: "string" } },
            elements: { type: "array", items: ELEMENT },
            from: { type: "string" },
            to: { type: "string" },
            fromSide: { enum: ["top", "bottom", "left", "right"] },
            toSide: { enum: ["top", "bottom", "left", "right"] },
            via: { type: "array", items: { type: "array", items: { type: "number" } } },
            icon: { type: "string" },
            label: { type: "string" },
            dashed: { type: "boolean" },
            color: { type: "string" },
            roughness: { type: "number" },
            strokeWidth: { type: "number" },
          },
        },
      },
    },
    required: ["path"],
  },
  annotations: WRITES,
});

export interface ExcalidrawCliReply {
  ok: boolean;
  warnings?: ReadonlyArray<unknown>;
  data?: Record<string, unknown>;
  error?: { code?: string; message?: string };
}

export interface LabelledConnection {
  from: string;
  to: string;
  fromSide?: string;
  toSide?: string;
  label?: string;
  dashed?: boolean;
  color?: string;
  roughness?: number;
  strokeWidth?: number;
  via?: ReadonlyArray<readonly [number, number]>;
}

export interface ExcalidrawApi {
  sceneElements(path: string): Promise<readonly SceneElement[] | null>;
  renderPng(path: string, elements: readonly SceneElement[]): Promise<string>;
  execute(request: Record<string, unknown>): Promise<ExcalidrawCliReply>;
  connectLabelled(
    path: string,
    connection: LabelledConnection
  ): Promise<{ arrowId: string; labelId: string | null }>;
}

export interface ExcalidrawToolResult {
  text: string;
  isError: boolean;
  image?: { data: string; mimeType: string };
}

export interface ExcalidrawTool {
  definition: { readonly name: string };
  turnedOffText: string;
  call: (args: unknown) => Promise<ExcalidrawToolResult>;
}

export function createExcalidrawTools(
  getApi: () => ExcalidrawApi | null
): readonly ExcalidrawTool[] {
  const run =
    (
      handler: (
        api: ExcalidrawApi,
        input: Record<string, unknown>,
        path: string
      ) => Promise<ExcalidrawToolResult>
    ) =>
    async (args: unknown): Promise<ExcalidrawToolResult> => {
      const api = getApi();
      if (!api) return failure(EXCALIDRAW_TURNED_OFF_TEXT);
      const input = (args && typeof args === "object" ? args : {}) as Record<string, unknown>;
      const path = typeof input.path === "string" ? input.path.trim() : "";
      if (!path) return failure("path must be the vault-relative path of a drawing.");
      try {
        return await handler(api, input, path);
      } catch (error) {
        // An exception here means the Excalidraw plugin's API no longer matches these tools; the fallback costs tokens only then.
        // https://github.com/Brevilabs/obsidian-copilot-private/issues/787
        return failure(
          `Excalidraw failed on ${path}: ${(error instanceof Error ? error.message : String(error)).replace(/\.?$/, ".")} If this keeps failing, work on the file directly and write your own decoder for its compressed-json block.`
        );
      }
    };
  const tool = (
    definition: { readonly name: string },
    handler: Parameters<typeof run>[0]
  ): ExcalidrawTool =>
    Object.freeze({ definition, turnedOffText: EXCALIDRAW_TURNED_OFF_TEXT, call: run(handler) });
  // Excalidraw publishes a scene snapshot taken before an async step, so two writes to one drawing from parallel tool calls
  // or two chats would let the second drop the first's changes while both report success.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/787
  const writing = new Map<string, Promise<unknown>>();
  const writeQueuedPerDrawing: Parameters<typeof run>[0] = (api, input, path) => {
    const result = (writing.get(path) ?? Promise.resolve()).then(() => write(api, input, path));
    const settled = result.catch(() => undefined);
    writing.set(path, settled);
    void settled.then(() => {
      if (writing.get(path) === settled) writing.delete(path);
    });
    return result;
  };
  return Object.freeze([
    tool(EXCALIDRAW_READ_TOOL, read),
    tool(EXCALIDRAW_RENDER_TOOL, render),
    tool(EXCALIDRAW_WRITE_TOOL, writeQueuedPerDrawing),
  ]);
}

async function read(
  api: ExcalidrawApi,
  input: Record<string, unknown>,
  path: string
): Promise<ExcalidrawToolResult> {
  const elements = await api.sceneElements(path);
  if (!elements) return failure(`${path} is not an Excalidraw drawing in this vault.`);
  const ids = Array.isArray(input.ids)
    ? input.ids.filter((id): id is string => typeof id === "string")
    : [];
  if (!ids.length) return { text: outlineScene(path, elements).join("\n"), isError: false };
  const wanted = new Set(ids);
  const picked = elements.filter(
    (e) =>
      !e.isDeleted &&
      (wanted.has(e.id) ||
        (e.containerId && wanted.has(e.containerId)) ||
        e.groupIds?.some((g) => wanted.has(g)))
  );
  const missing = ids.filter((id) => !picked.some((e) => e.id === id || e.groupIds?.includes(id)));
  const json = JSON.stringify(picked);
  if (new TextEncoder().encode(json).length > MAX_ELEMENT_JSON_BYTES) {
    return failure(
      `Those ${ids.length} elements are too large to return at once; ask for fewer ids.`
    );
  }
  return {
    text: missing.length ? `${json}\nNo element with id: ${missing.join(", ")}` : json,
    isError: false,
  };
}

async function render(
  api: ExcalidrawApi,
  _input: Record<string, unknown>,
  path: string
): Promise<ExcalidrawToolResult> {
  const elements = await api.sceneElements(path);
  if (!elements) return failure(`${path} is not an Excalidraw drawing in this vault.`);
  return {
    text: `Rendered ${path}.`,
    isError: false,
    image: { data: await api.renderPng(path, elements), mimeType: "image/png" },
  };
}

async function write(
  api: ExcalidrawApi,
  input: Record<string, unknown>,
  path: string
): Promise<ExcalidrawToolResult> {
  const wantsIcons =
    (Array.isArray(input.icons) && input.icons.length > 0) ||
    (Array.isArray(input.operations) &&
      input.operations.some((op) => (op as Record<string, unknown> | null)?.op === "lucide"));
  // Excalidraw 2.29.0 has no icon support and rejects the request with a generic unsupported-field error.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/792
  if (wantsIcons && !(await api.execute({ apiVersion: 1, command: "status" })).data?.lucideIcons)
    return failure(
      "No change made: the installed Excalidraw plugin can't add Lucide icons. Draw without icons, or tell the user to update Excalidraw."
    );
  if (Array.isArray(input.elements)) return create(api, input, path);
  if (Array.isArray(input.operations)) return edit(api, input, path);
  return failure("Pass elements for a new drawing or operations for an existing one.");
}

async function create(
  api: ExcalidrawApi,
  input: Record<string, unknown>,
  path: string
): Promise<ExcalidrawToolResult> {
  if (!Array.isArray(input.elements) || !input.elements.length)
    return failure("elements must be a non-empty array.");
  if (bindsArrowToStickyNote(input.elements)) return failure(STICKY_NOTE_ARROW);
  const reply = await api.execute({
    apiVersion: 1,
    command: "create",
    requestId: requestId(),
    path,
    elements: input.elements,
    ...(Array.isArray(input.icons) && input.icons.length ? { icons: input.icons } : {}),
  });
  if (!reply.ok) return failure(`Could not create ${path}: ${describeFailure(reply)}`);
  const created = `Created ${path}.${describeIds(reply)}${describeWarnings(reply)}`;
  const groups = Array.isArray(input.groups) ? input.groups.filter(Array.isArray) : [];
  if (!groups.length) return { text: created, isError: false };
  // The plugin's create can't group elements, so groups are applied to the new drawing right after it is created.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/792
  const idMap = (reply.data?.idMap ?? {}) as Record<string, string>;
  // The plugin maps an icon's id to its group in groupMap, never in idMap, and rejects it as an element id.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/816
  const icons = (reply.data?.groupMap ?? {}) as Record<string, { elementIds: string[] }>;
  const grouped = await edit(
    api,
    {
      operations: groups.map((ids) => ({
        op: "group",
        ids: ids.flatMap((id) => icons[String(id)]?.elementIds ?? [idMap[String(id)] ?? id]),
      })),
    },
    path
  );
  return grouped.isError
    ? failure(`${created} Grouping failed; don't create it again. ${grouped.text}`)
    : { text: `${created} ${grouped.text}`, isError: false };
}

async function edit(
  api: ExcalidrawApi,
  input: Record<string, unknown>,
  path: string
): Promise<ExcalidrawToolResult> {
  if (!Array.isArray(input.operations) || !input.operations.length)
    return failure("operations must be a non-empty array.");
  const operations = input.operations.filter(
    (op): op is Record<string, unknown> => Boolean(op) && typeof op === "object"
  );
  // A malformed bend point would write NaN coordinates into the user's drawing.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/787
  if (operations.some((op) => op.op === "connect" && op.via !== undefined && !isRoute(op.via)))
    return failure("No change made: via must be a list of [x, y] points, such as [[540, 40]].");
  if (operations.some((op) => op.op === "add" && bindsArrowToStickyNote(op.elements)))
    return failure(STICKY_NOTE_ARROW);
  const opened = await api.execute({ apiVersion: 1, command: "open", path });
  if (!opened.ok) return failure(`Could not open ${path}: ${describeFailure(opened)}`);

  // The plugin's connect operation can't label, dash, colour, route or restyle an arrow, so those connections are built on the open drawing.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/787
  const styled = operations.filter(
    (op) =>
      op.op === "connect" &&
      (op.label ||
        op.dashed ||
        op.color ||
        op.via ||
        op.roughness !== undefined ||
        op.strokeWidth !== undefined)
  );
  const plain = operations.filter((op) => !styled.includes(op));
  const done: string[] = [];
  let idMap: Record<string, string> = {};
  if (plain.length) {
    const live = await api.execute({ apiVersion: 1, command: "read", path, source: "live" });
    if (!live.ok) return failure(`Could not read ${path}: ${describeFailure(live)}`);
    const applied = await api.execute({
      apiVersion: 1,
      command: "apply",
      requestId: requestId(),
      path,
      expectedRevision: live.data?.revision,
      operations: plain,
    });
    if (!applied.ok) return failure(`No change made to ${path}: ${describeFailure(applied)}`);
    idMap = (applied.data?.idMap ?? {}) as Record<string, string>;
    done.push(
      `Applied ${plain.length} operation${plain.length === 1 ? "" : "s"}.${describeIds(applied)}${describeWarnings(applied)}`
    );
  }
  for (const op of styled) {
    const connection = op as unknown as LabelledConnection;
    try {
      // A styled connection runs after apply, so it names shapes added in the same call by their real ids.
      // https://github.com/Brevilabs/obsidian-copilot-private/issues/787
      const { arrowId, labelId } = await api.connectLabelled(path, {
        ...connection,
        from: idMap[connection.from] ?? connection.from,
        to: idMap[connection.to] ?? connection.to,
      });
      done.push(
        `Connected ${connection.from} -> ${connection.to} with arrow ${arrowId}${labelId ? ` (label ${labelId})` : ""}.`
      );
    } catch (error) {
      // Earlier operations in the call are already saved, so an agent that saw only the failure would redo them and duplicate shapes.
      // https://github.com/Brevilabs/obsidian-copilot-private/issues/787
      const reason = error instanceof Error ? error.message : String(error);
      return failure(
        `${done.length ? `Saved: ${done.join(" ")} ` : ""}Then failed to connect ${connection.from} -> ${connection.to}: ${reason} Don't redo the saved changes.`
      );
    }
  }
  return { text: `Edited ${path}. ${done.join(" ")}`, isError: false };
}

// Excalidraw 2.29 fails the whole request with a generic "Request could not be completed" when an arrow binds to a
// stickynote, so the agent would resend a large drawing without knowing why.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/787
const STICKY_NOTE_ARROW =
  "No change made: arrows can't attach to a stickynote. Use a rectangle for any note an arrow starts or ends at.";

interface SkeletonEnds {
  type?: unknown;
  id?: unknown;
  start?: { id?: unknown };
  end?: { id?: unknown };
}

function bindsArrowToStickyNote(elements: unknown): boolean {
  if (!Array.isArray(elements)) return false;
  const shapes = elements as Array<SkeletonEnds | null>;
  const notes = new Set(shapes.filter((e) => e?.type === "stickynote" && e.id).map((e) => e?.id));
  return shapes.some(
    (e) => e?.type === "arrow" && (notes.has(e.start?.id) || notes.has(e.end?.id))
  );
}

function isRoute(via: unknown): boolean {
  return (
    Array.isArray(via) &&
    via.every((point) => Array.isArray(point) && point.length === 2 && point.every(Number.isFinite))
  );
}

function requestId(): string {
  return `copilot-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function describeFailure(reply: ExcalidrawCliReply): string {
  const { code, message } = reply.error ?? {};
  return [code, message].filter(Boolean).join(": ") || "the Excalidraw plugin gave no reason.";
}

function describeIds(reply: ExcalidrawCliReply): string {
  const pairs = (map: unknown, real: (value: unknown) => unknown) =>
    map && typeof map === "object"
      ? Object.entries(map as Record<string, unknown>).map(
          ([local, value]) => `${local}=${String(real(value))}`
        )
      : [];
  const ids = pairs(reply.data?.idMap, (id) => id);
  const icons = pairs(reply.data?.groupMap, (icon) => (icon as { groupId?: unknown })?.groupId);
  const groupIds = reply.data?.groupIds;
  return (
    (ids.length ? ` Ids (yours=real): ${ids.join(", ")}.` : "") +
    (icons.length ? ` Icon groups (yours=group id): ${icons.join(", ")}.` : "") +
    (Array.isArray(groupIds) && groupIds.length ? ` New groups: ${groupIds.join(", ")}.` : "")
  );
}

function describeWarnings(reply: ExcalidrawCliReply): string {
  const warnings = (reply.warnings ?? []).map((w) =>
    typeof w === "string" ? w : JSON.stringify(w)
  );
  return warnings.length ? ` Warnings: ${warnings.join("; ")}` : "";
}

function failure(text: string): ExcalidrawToolResult {
  return { text, isError: true };
}
