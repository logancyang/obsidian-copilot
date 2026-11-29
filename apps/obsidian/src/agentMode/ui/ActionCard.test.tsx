import { mergeToolCallUpdate, toolCallToPart } from "@/agentMode/session/messageParts";
import type { ToolCallDelta, ToolCallSnapshot } from "@/agentMode/session/types";
import { ActionCard } from "@/agentMode/ui/ActionCard";
import type { ToolCallPart } from "@/agentMode/ui/agentTrail";
import { useApp } from "@/context";
import { openVaultPath } from "@/utils/openVaultPath";
import { __resetVaultBaseCache } from "@/utils/vaultPath";
import { fireEvent, render, screen } from "@testing-library/react";
import { FileSystemAdapter } from "obsidian";
import React from "react";

jest.mock("@/context", () => ({ useApp: jest.fn().mockReturnValue({}) }));

const VAULT = "/Users/me/vault";
const VaultAdapter = FileSystemAdapter as unknown as new (basePath: string) => FileSystemAdapter;

function hostPart(call: ToolCallSnapshot, update?: ToolCallDelta): ToolCallPart {
  const part = toolCallToPart(call);
  return (update ? mergeToolCallUpdate(part, update) : part) as ToolCallPart;
}

function renderedLine(container: HTMLElement): string {
  const label = container.querySelector("[data-agent-activity-card-header] > div");
  return Array.from(label?.children ?? [], (child) => child.textContent).join(" ");
}

const HOST_BUILT_CALLS: Array<[string, ToolCallPart, string, string | null]> = [
  [
    "a Claude read of a note in a subfolder",
    hostPart({
      toolCallId: "read",
      title: `Read ${VAULT}/Projects/Pitch/plan.md`,
      kind: "read",
      status: "completed",
      vendorToolName: "Read",
      rawInput: { file_path: `${VAULT}/Projects/Pitch/plan.md` },
      locations: [{ path: `${VAULT}/Projects/Pitch/plan.md` }],
    }),
    "Read plan.md",
    "Projects/Pitch/plan.md",
  ],
  [
    "a running read",
    hostPart({
      toolCallId: "reading",
      title: "Read",
      kind: "read",
      status: "in_progress",
      vendorToolName: "Read",
      rawInput: { file_path: `${VAULT}/Projects/Pitch/plan.md` },
    }),
    "Reading plan.md",
    null,
  ],
  [
    "a Claude edit whose path arrives in a later update",
    hostPart(
      {
        toolCallId: "edit",
        title: "Edit",
        kind: "edit",
        status: "pending",
        vendorToolName: "Edit",
      },
      {
        toolCallId: "edit",
        status: "completed",
        rawInput: { file_path: `${VAULT}/Projects/Pitch/plan.md` },
        content: [
          {
            type: "diff",
            path: `${VAULT}/Projects/Pitch/plan.md`,
            oldText: "before",
            newText: "after",
          },
        ],
      }
    ),
    "Edited plan.md",
    "Projects/Pitch/plan.md",
  ],
  [
    "a write that creates a note",
    hostPart({
      toolCallId: "write",
      title: "Write",
      kind: "edit",
      status: "completed",
      vendorToolName: "Write",
      rawInput: { file_path: `${VAULT}/Projects/new.md`, content: "# New\n" },
      content: [
        { type: "diff", path: `${VAULT}/Projects/new.md`, oldText: null, newText: "# New" },
      ],
    }),
    "Edited new.md",
    "Projects/new.md",
  ],
  [
    "a patch that changes several notes",
    hostPart({
      toolCallId: "patch",
      title: "Edit files",
      kind: "edit",
      status: "completed",
      content: [
        { type: "diff", path: `${VAULT}/a.md`, oldText: "a", newText: "b" },
        { type: "diff", path: `${VAULT}/b.md`, oldText: "a", newText: "b" },
      ],
    }),
    "Edited 2 files",
    null,
  ],
  [
    "an ACP read outside the vault",
    hostPart({
      toolCallId: "outside",
      title: "Read",
      kind: "read",
      status: "completed",
      rawInput: { filePath: "/Users/me/private/draft.md" },
    }),
    "Read …/draft.md",
    "/Users/me/private/draft.md",
  ],
  [
    "an ACP delete",
    hostPart({
      toolCallId: "delete",
      title: "Delete",
      kind: "delete",
      status: "completed",
      locations: [{ path: `${VAULT}/Archive/old.md` }],
    }),
    "Deleted old.md",
    null,
  ],
  [
    "an ACP move",
    hostPart({
      toolCallId: "move",
      title: "Move",
      kind: "move",
      status: "completed",
      rawInput: { path: `${VAULT}/Archive/old.md` },
    }),
    "Moved old.md",
    null,
  ],
  [
    "a folder listing",
    hostPart({
      toolCallId: "ls",
      title: "LS",
      status: "completed",
      vendorToolName: "LS",
      rawInput: { path: `${VAULT}/Projects` },
    }),
    "Listed Projects",
    null,
  ],
  [
    "a shell command",
    hostPart({
      toolCallId: "bash",
      title: "Bash",
      kind: "execute",
      status: "completed",
      vendorToolName: "Bash",
      rawInput: { command: "ls -la" },
    }),
    "Ran `ls -la`",
    null,
  ],
  [
    "a vault search",
    hostPart({
      toolCallId: "grep",
      title: "Grep",
      kind: "search",
      status: "completed",
      vendorToolName: "Grep",
      rawInput: { pattern: "todo" },
    }),
    'Searched vault · "todo"',
    null,
  ],
  [
    "a Copilot tool call",
    hostPart({
      toolCallId: "cli",
      title: "obsidian_cli",
      kind: "other",
      status: "completed",
      mcpServer: "obsidian-copilot",
      vendorToolName: "obsidian_cli",
      rawInput: { command: "search query=x" },
    }),
    "obsidian-copilot · Obsidian cli",
    null,
  ],
  [
    "a connector tool call",
    hostPart({
      toolCallId: "notion",
      title: "notion_create_page",
      kind: "other",
      status: "completed",
      mcpServer: "obsidian-copilot",
      vendorToolName: "notion_create_page",
      rawInput: { title: "Orion" },
    }),
    "Notion · Create page",
    null,
  ],
  [
    "code that calls several Copilot tools",
    hostPart({
      toolCallId: "execute",
      title: "execute",
      kind: "other",
      status: "completed",
      copilotTools: {
        wrapper: "Execute",
        calls: [
          { name: "notion_search", code: "notion_search()" },
          { name: "miyo_search", code: "miyo_search()" },
        ],
      },
    }),
    "Execute · Notion · Search, obsidian-copilot · Miyo search",
    null,
  ],
  [
    "another MCP server's tool",
    hostPart({
      toolCallId: "github",
      title: "create_issue",
      kind: "other",
      status: "completed",
      mcpServer: "github",
      vendorToolName: "create_issue",
    }),
    "github · Create issue",
    null,
  ],
];
jest.mock("@/utils/openVaultPath", () => ({
  ...jest.requireActual("@/utils/openVaultPath"),
  openVaultPath: jest.fn(),
}));

function readTool(overrides: Partial<ToolCallPart> = {}): ToolCallPart {
  return {
    kind: "tool_call",
    id: "read-1",
    title: "Read notes/today.md",
    vendorToolName: "Read",
    input: { file_path: "notes/today.md" },
    status: "completed",
    ...overrides,
  };
}

describe("ActionCard", () => {
  describe("ActionCard()", () => {
    it.each(HOST_BUILT_CALLS)(
      "renders %s as the host built it, linking its vault-relative path when it has one",
      (_name, part, line, linkPath) => {
        const app = { vault: { adapter: new VaultAdapter(VAULT) } };
        jest.mocked(useApp).mockReturnValue(app as never);
        __resetVaultBaseCache();
        try {
          const { container } = render(
            <ActionCard part={part} open={false} onToggle={jest.fn()} />
          );

          expect(renderedLine(container)).toBe(line);
          const link = screen.queryByRole("link");
          if (linkPath === null) {
            expect(link).toBeNull();
          } else {
            fireEvent.click(link!);
            expect(openVaultPath).toHaveBeenLastCalledWith(app, linkPath, { pane: false });
          }
        } finally {
          jest.mocked(useApp).mockReturnValue({} as never);
          __resetVaultBaseCache();
        }
      }
    );

    it("links a completed read by file name and opens its vault path, keeping the verb as plain text", () => {
      render(<ActionCard part={readTool()} open={false} onToggle={jest.fn()} />);

      const link = screen.getByRole("link");
      expect(link.textContent).toBe("today.md");
      expect(screen.getByText("Read").closest("a")).toBeNull();

      fireEvent.click(link);
      expect(openVaultPath).toHaveBeenCalledWith({}, "notes/today.md", { pane: false });
    });

    it("links a completed edit by file name, opens its vault path, and shows the full path once expanded", () => {
      const path = "projects/pitch/plan.md";
      const editTool = readTool({
        vendorToolName: "Edit",
        title: "Edit plan.md",
        input: { file_path: path },
        output: [{ type: "diff", path, oldText: "before", newText: "after" }],
      });
      const { rerender } = render(<ActionCard part={editTool} open={false} onToggle={jest.fn()} />);

      const link = screen.getByRole("link");
      expect(link.textContent).toBe("plan.md");
      expect(screen.getByText("Edited").closest("a")).toBeNull();
      expect(screen.queryByText(path)).toBeNull();

      fireEvent.click(link);
      expect(openVaultPath).toHaveBeenCalledWith({}, path, { pane: false });

      rerender(<ActionCard part={editTool} open onToggle={jest.fn()} />);
      expect(screen.getByText(path)).toBeTruthy();
    });

    it("renders a denied edit as Didn't edit with no file link (https://github.com/Brevilabs/obsidian-copilot-private/issues/691)", () => {
      render(
        <ActionCard
          part={readTool({
            vendorToolName: "Edit",
            title: "Edit plan.md",
            input: { file_path: "plan.md" },
            status: "failed",
          })}
          open={false}
          onToggle={jest.fn()}
        />
      );

      expect(screen.getByText("Didn't edit plan.md")).toBeTruthy();
      expect(screen.queryByRole("link")).toBeNull();
    });

    it("renders a stopped command in the past tense with a stop mark, and a stopped edit as Didn't edit (https://github.com/Brevilabs/obsidian-copilot-private/issues/747)", () => {
      const { container } = render(
        <ActionCard
          part={readTool({
            id: "bash",
            vendorToolName: "Bash",
            title: "Run sleep",
            input: { command: "sleep 9" },
            status: "cancelled",
          })}
          open={false}
          onToggle={jest.fn()}
        />
      );
      render(
        <ActionCard
          part={readTool({
            vendorToolName: "Edit",
            title: "Edit plan.md",
            input: { file_path: "plan.md" },
            status: "cancelled",
          })}
          open={false}
          onToggle={jest.fn()}
        />
      );

      expect(container.textContent).toMatch(/^Ran /);
      expect(container.querySelector(".lucide-circle-stop")).toBeTruthy();
      expect(container.querySelector(".tw-animate-spin")).toBeNull();
      expect(screen.getByText("Didn't edit plan.md")).toBeTruthy();
    });

    it("renders an in-progress read as plain text without a link", () => {
      render(
        <ActionCard part={readTool({ status: "in_progress" })} open={false} onToggle={jest.fn()} />
      );

      expect(screen.getByText("Reading today.md")).toBeTruthy();
      expect(screen.queryByRole("link")).toBeNull();
    });
  });
});
