import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import {
  ContextActiveNoteBadge,
  ContextNoteBadge,
  ContextSelectedTextBadge,
  OpenQuoteIdContext,
} from "@/components/chat-components/ContextBadges";
import type { SelectedTextContext } from "@/types/message";
import { TFile } from "obsidian";

jest.mock("@/components/TruncatedText", () => ({
  TruncatedText: ({
    children,
    tooltipContent,
    tooltip,
  }: {
    children: React.ReactNode;
    tooltipContent: React.ReactNode;
    tooltip?: "auto" | "always" | "never";
  }) => (
    <>
      <span data-testid="label">{children}</span>
      {tooltip === "never" ? null : <div role="tooltip">{tooltipContent}</div>}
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
  describe("ContextActiveNoteBadge()", () => {
    const badgeText = (path: string) =>
      render(
        <ContextActiveNoteBadge
          currentActiveFile={new (TFile as unknown as new (path: string) => TFile)(path)}
          onRemove={jest.fn()}
        />
      ).container.textContent;

    it("marks an open Markdown note as Current", () => {
      expect(badgeText("Plan.md")).toContain("PlanPlan.mdCurrent");
    });

    it.each([
      ["report.pdf", "pdf"],
      ["board.canvas", "canvas"],
      ["paper.tex", "tex"],
    ])(
      "adds the file type after Current for %s (https://github.com/logancyang/obsidian-copilot/issues/4902)",
      (path, type) => {
        expect(badgeText(path)).toMatch(new RegExp(`Current${type}$`));
      }
    );
  });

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

    it.each([
      { kind: "quote", comment: undefined, label: "Ship on Friday" },
      { kind: "comment", comment: "Too soon", label: "Too soon" },
    ])(
      "shows a quoted note $kind as a clickable quote badge labelled '$label', naming its note and lines in the tooltip https://github.com/Brevilabs/obsidian-copilot-private/issues/1099",
      ({ comment, label }) => {
        const onClick = jest.fn();
        render(
          <ContextSelectedTextBadge
            selectedText={{
              id: "q",
              sourceType: "note",
              quoted: true,
              noteTitle: "Research",
              notePath: "Projects/Research.md",
              startLine: 2,
              endLine: 3,
              content: "Ship on Friday",
              comment,
            }}
            onClick={onClick}
          />
        );

        fireEvent.click(screen.getByTestId("label"));

        expect(screen.getByTestId("label").textContent).toBe(label);
        expect(screen.getByRole("tooltip").textContent).toBe(
          `Ship on Friday${comment ?? ""}Projects/Research.md (L2-3)`
        );
        expect(screen.queryByText("L2-3")).toBeNull();
        expect(onClick).toHaveBeenCalledTimes(1);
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

    it("reports a click on a chat quote badge, and only removes it from the X, for https://github.com/Brevilabs/obsidian-copilot-private/issues/1091", () => {
      const onClick = jest.fn((event: React.MouseEvent<HTMLElement>) => event.currentTarget);
      const onRemove = jest.fn();
      render(
        <ContextSelectedTextBadge
          selectedText={{ id: "q", sourceType: "chat", content: "Ship on Friday" }}
          onRemove={onRemove}
          onClick={onClick}
        />
      );
      const badge = screen.getByTestId("label").parentElement!;

      fireEvent.click(screen.getByTestId("label"));
      expect(onClick.mock.results[0].value).toBe(badge);
      fireEvent.click(badge.querySelector(".context-badge-close")!);

      expect(onRemove).toHaveBeenCalledTimes(1);
      expect(onClick).toHaveBeenCalledTimes(1);
    });

    it("hides the tooltip of the quote badge whose comment form is open, so the tooltip cannot cover the form, for https://github.com/Brevilabs/obsidian-copilot-private/issues/1099", () => {
      render(
        <OpenQuoteIdContext.Provider value="open">
          <ContextSelectedTextBadge
            selectedText={{ id: "open", sourceType: "chat", content: "Ship on Friday" }}
          />
          <ContextSelectedTextBadge
            selectedText={{ id: "closed", sourceType: "chat", content: "Then add a cache" }}
          />
        </OpenQuoteIdContext.Provider>
      );

      expect(screen.getAllByRole("tooltip").map((tooltip) => tooltip.textContent)).toEqual([
        "Then add a cache",
      ]);
    });

    it("leaves a chat quote badge unclickable without a click handler, as on a sent message", () => {
      render(
        <ContextSelectedTextBadge
          selectedText={{ id: "q", sourceType: "chat", content: "Ship on Friday" }}
        />
      );

      expect(screen.getByTestId("label").parentElement!.className).not.toContain(
        "tw-cursor-pointer"
      );
    });
  });
});
