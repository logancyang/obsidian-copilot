import { ActionCard } from "@/agentMode/ui/ActionCard";
import type { ToolCallPart } from "@/agentMode/ui/agentTrail";
import { createFakeUiShell } from "@copilot/core/testing/fakeUiShell";
import { UiShellContext } from "@copilot/core/uiShellContext";
import { fireEvent, render, screen } from "@testing-library/react";
import React from "react";

const NO_VAULT_BASE = { vaultBase: null };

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

function renderCard(part: ToolCallPart, { open = false, vaultBase = null as string | null } = {}) {
  const shell = createFakeUiShell();
  const card = (isOpen: boolean) => (
    <UiShellContext.Provider value={shell}>
      <ActionCard part={part} summaryCtx={{ vaultBase }} open={isOpen} onToggle={jest.fn()} />
    </UiShellContext.Provider>
  );
  const result = render(card(open));
  return { ...result, shell, rerenderOpen: () => result.rerender(card(true)) };
}

describe("ActionCard", () => {
  describe("ActionCard()", () => {
    it("links a completed read by file name and opens its vault path, keeping the verb as plain text", () => {
      const { shell } = renderCard(readTool());

      const link = screen.getByRole("link");
      expect(link.textContent).toBe("today.md");
      expect(screen.getByText("Read").closest("a")).toBeNull();

      fireEvent.click(link);
      expect(shell.openedPaths).toEqual([{ path: "notes/today.md", options: { pane: false } }]);
    });

    it("opens the file in a new tab on a Ctrl-click or a middle click", () => {
      const { shell } = renderCard(readTool());
      const link = screen.getByRole("link");

      fireEvent.click(link, { ctrlKey: true });
      fireEvent(link, new MouseEvent("auxclick", { bubbles: true, button: 1 }));

      expect(shell.openedPaths.map(({ options }) => options?.pane)).toEqual(["tab", "tab"]);
    });

    it("links an absolute path inside the vault by its vault path, and opens a file outside the vault by its absolute path", () => {
      const inVault = renderCard(
        readTool({ input: { file_path: "/Users/me/vault/notes/today.md" } }),
        { vaultBase: "/Users/me/vault" }
      );
      const outside = renderCard(
        readTool({ id: "read-2", input: { file_path: "/tmp/export.csv" } }),
        {
          vaultBase: "/Users/me/vault",
        }
      );

      const [inVaultLink, outsideLink] = screen.getAllByRole("link");
      expect(inVaultLink.textContent).toBe("today.md");
      expect(outsideLink.textContent).toBe("…/export.csv");
      fireEvent.click(inVaultLink);
      fireEvent.click(outsideLink);
      expect(inVault.shell.openedPaths).toEqual([
        { path: "notes/today.md", options: { pane: false } },
      ]);
      expect(outside.shell.openedPaths).toEqual([
        { path: "/tmp/export.csv", options: { pane: false } },
      ]);
    });

    it("links a completed edit by file name, opens its vault path, and shows the full path once expanded", () => {
      const path = "projects/pitch/plan.md";
      const editTool = readTool({
        vendorToolName: "Edit",
        title: "Edit plan.md",
        input: { file_path: path },
        output: [{ type: "diff", path, oldText: "before", newText: "after" }],
      });
      const { shell, rerenderOpen } = renderCard(editTool);

      const link = screen.getByRole("link");
      expect(link.textContent).toBe("plan.md");
      expect(screen.getByText("Edited").closest("a")).toBeNull();
      expect(screen.queryByText(path)).toBeNull();

      fireEvent.click(link);
      expect(shell.openedPaths).toEqual([{ path, options: { pane: false } }]);

      rerenderOpen();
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
          summaryCtx={NO_VAULT_BASE}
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
          summaryCtx={NO_VAULT_BASE}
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
          summaryCtx={NO_VAULT_BASE}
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
        <ActionCard
          part={readTool({ status: "in_progress" })}
          summaryCtx={NO_VAULT_BASE}
          open={false}
          onToggle={jest.fn()}
        />
      );

      expect(screen.getByText("Reading today.md")).toBeTruthy();
      expect(screen.queryByRole("link")).toBeNull();
    });
  });
});
