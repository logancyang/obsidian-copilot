import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import {
  ContextActiveNoteBadge,
  ContextNoteBadge,
  ContextSelectedTextBadge,
} from "@/components/chat-components/ContextBadges";
import type { SelectedTextContext } from "@/types/message";
import { TFile } from "obsidian";

jest.mock("@/components/TruncatedText", () => ({
  TruncatedText: ({
    children,
    tooltipContent,
  }: {
    children: React.ReactNode;
    tooltipContent: React.ReactNode;
  }) => (
    <>
      <span data-testid="label">{children}</span>
      <div role="tooltip">{tooltipContent}</div>
    </>
  ),
}));

const note: SelectedTextContext = {
  id: "note-excerpt",
  sourceType: "note",
  content: "",
  noteTitle: "Research",
  notePath: "Projects/Research.md",
  startLine: 2,
  endLine: 3,
};
const web: SelectedTextContext = {
  id: "web-excerpt",
  sourceType: "web",
  content: "",
  title: "Interview guide",
  url: "https://example.com/interviews",
};

describe("ContextBadges", () => {
  describe("ContextNoteBadge()", () => {
    const renderBadge = (path: string) =>
      render(
        <ContextNoteBadge
          note={new (TFile as unknown as new (path: string) => TFile)(path)}
          onRemove={jest.fn()}
        />
      );

    it.each([
      ["attachments/report.pdf", "report", "pdf"],
      ["attachments/sales q3.csv", "sales q3", "csv"],
    ])("labels %s by its name and its file type", (path, name, type) => {
      renderBadge(path);

      expect(screen.getByTestId("label").textContent).toBe(name);
      expect(screen.getByText(type)).toBeTruthy();
      expect(screen.getByRole("tooltip").textContent).toBe(path);
    });

    it.each([
      ["Projects/Plan.md", "Plan", ""],
      ["Plan.md", "Plan", ""],
      ["attachments/report.final.pdf", "report.final", "pdf"],
      ["Inbox/README", "README", ""],
      ["v1.2/README", "README", ""],
    ])(
      "https://github.com/Brevilabs/obsidian-copilot-private/issues/611 labels a note given only as path %s and basename by the same name and file type as its vault file",
      (path, basename, type) => {
        const { container } = render(<ContextNoteBadge note={{ path, basename }} />);

        expect(screen.getByTestId("label").textContent).toBe(basename);
        expect(screen.getByRole("tooltip").textContent).toBe(path);
        expect(container.textContent).toBe(`${basename}${path}${type}`);
      }
    );

    it("labels a Markdown note by its name alone", () => {
      renderBadge("Research/plan.md");

      expect(screen.getByTestId("label").textContent).toBe("plan");
      expect(screen.queryByText("md")).toBeNull();
    });
  });

  describe("ContextSelectedTextBadge()", () => {
    it.each([
      { source: note, content: "Interview findings", label: "Interview findings" },
      { source: note, content: "a".repeat(79) + "😀👩‍💻é", label: "a".repeat(79) + "😀👩‍💻é" },
      { source: web, content: "Interview findings", label: "Interview findings" },
      { source: note, content: "  First line\n\nsecond\tline  ", label: "First line second line" },
      { source: web, content: "  First line\n\nsecond\tline  ", label: "First line second line" },
      {
        source: note,
        content: "The selected passage starts here. ".repeat(4),
        label: "The selected passage starts here. ".repeat(4).trim(),
      },
      {
        source: web,
        content: "The selected passage starts here. ".repeat(4),
        label: "The selected passage starts here. ".repeat(4).trim(),
      },
    ])(
      "previews $source.sourceType excerpt '$label' instead of its source title - https://github.com/Brevilabs/obsidian-copilot-private/issues/465",
      ({ source, content, label }) => {
        render(<ContextSelectedTextBadge selectedText={{ ...source, content }} />);
        expect(screen.getByTestId("label").textContent).toBe(label);
        expect(screen.getByText(source.sourceType === "note" ? "L2-3" : "Selection")).toBeTruthy();
      }
    );

    it.each([note, web])(
      "keeps the full $sourceType excerpt and source in its tooltip - https://github.com/Brevilabs/obsidian-copilot-private/issues/465",
      (source) => {
        const content = "First paragraph.\n\n" + "Additional interview findings. ".repeat(5);
        render(<ContextSelectedTextBadge selectedText={{ ...source, content }} />);
        const tooltip = screen.getByRole("tooltip");
        expect(tooltip.textContent).toContain(content);
        expect(tooltip.textContent).toContain(
          source.sourceType === "note" ? source.notePath : source.url
        );
      }
    );

    it("shows a Reading view excerpt and note path without a false line number (https://github.com/Brevilabs/obsidian-copilot-private/issues/597)", () => {
      render(
        <ContextSelectedTextBadge
          selectedText={{
            id: "reading-excerpt",
            sourceType: "note",
            content: "Rendered note passage",
            noteTitle: "Research",
            notePath: "Projects/Research.md",
            startLine: 0,
            endLine: 0,
          }}
        />
      );
      expect(screen.getByTestId("label").textContent).toBe("Rendered note passage");
      expect(screen.getByText("Selection")).toBeTruthy();
      expect(screen.getByRole("tooltip").textContent).toContain("Projects/Research.md");
      expect(screen.getByRole("tooltip").textContent).not.toMatch(/L\d/);
    });

    it.each([
      { kind: "quote", comment: undefined, label: "Ship on Friday" },
      { kind: "comment", comment: "Too  soon,\nmove it", label: "Too soon, move it" },
    ])(
      "labels a chat $kind badge by '$label' and shows the passage with any comment in its tooltip https://github.com/Brevilabs/obsidian-copilot-private/issues/1045",
      ({ comment, label }) => {
        render(
          <ContextSelectedTextBadge
            selectedText={{ id: "q", sourceType: "chat", content: "Ship on Friday", comment }}
          />
        );
        expect(screen.getByTestId("label").textContent).toBe(label);
        expect(screen.getByRole("tooltip").textContent).toBe(`Ship on Friday${comment ?? ""}`);
        expect(screen.queryByText("Selection")).toBeNull();
      }
    );

    it.each([note, web])("removes a $sourceType selection from its excerpt badge", (source) => {
      const onRemove = jest.fn();
      render(
        <ContextSelectedTextBadge
          selectedText={{ ...source, content: "Selected passage" }}
          onRemove={onRemove}
        />
      );
      fireEvent.keyDown(screen.getByTestId("label").parentElement!, { key: "Enter" });
      expect(onRemove).toHaveBeenCalledTimes(1);
    });
  });

  describe("ContextActiveNoteBadge()", () => {
    it.each([
      ["Daily/Today.md", "Today", "TodayDaily/Today.mdCurrent"],
      ["Media/Paper.pdf", "Paper", "PaperMedia/Paper.pdfCurrentpdf"],
      ["Boards/Map.canvas", "Map", "MapBoards/Map.canvasCurrentcanvas"],
    ])(
      "https://github.com/Brevilabs/obsidian-copilot-private/issues/1008 labels the open note %s by its name, Current, and its file type unless it is Markdown",
      (path, basename, text) => {
        const { container } = render(
          <ContextActiveNoteBadge currentActiveFile={{ path, basename }} />
        );

        expect(screen.getByTestId("label").textContent).toBe(basename);
        expect(container.textContent).toBe(text);
      }
    );
  });
});
