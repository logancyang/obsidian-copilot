import type { AgentChatViewProps } from "@/agentMode/ui/AgentChatView";
import { ArchivedProjectsList } from "@/projects/ui/ArchivedProjectsList";
import { fireEvent, render, screen, within } from "@testing-library/react";
import React from "react";

const ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1137";

type Project = NonNullable<AgentChatViewProps["project"]>;

function project(id: string, name: string, archivedAt: number): Project {
  return { id, name, archivedAt } as Project;
}

const SPRING = project("spring", "Spring campaign", 3);
const WEBSITE = project("website", "Website redesign", 2);
const Q3 = project("q3", "Q3 planning", 1);

function rowNames(): string[] {
  return screen.queryAllByRole("listitem").map((item) => item.firstElementChild?.textContent ?? "");
}

function search(): HTMLInputElement {
  return screen.getByPlaceholderText("Search archived projects...");
}

describe("ArchivedProjectsList", () => {
  describe("ArchivedProjectsList()", () => {
    it(`opens with the keyboard in Search archived projects..., then lists each archived project, most recently archived first, each with its own Unarchive (${ISSUE})`, () => {
      const onUnarchive = jest.fn();
      render(<ArchivedProjectsList projects={[Q3, SPRING, WEBSITE]} onUnarchive={onUnarchive} />);

      expect(document.activeElement).toBe(search());
      expect(rowNames()).toEqual(["Spring campaign", "Website redesign", "Q3 planning"]);
      fireEvent.click(
        within(screen.getAllByRole("listitem")[1]).getByRole("button", { name: "Unarchive" })
      );

      expect(onUnarchive).toHaveBeenCalledWith(WEBSITE);
    });

    it(`narrows the rows to the projects whose name holds the typed text, whatever its case, and reads No results. when none does (${ISSUE})`, () => {
      render(<ArchivedProjectsList projects={[SPRING, WEBSITE, Q3]} onUnarchive={jest.fn()} />);

      fireEvent.change(search(), { target: { value: "WEB" } });
      expect(rowNames()).toEqual(["Website redesign"]);

      fireEvent.change(search(), { target: { value: "offsite" } });
      expect(rowNames()).toEqual([]);
      expect(screen.getByText("No results.")).toBeTruthy();

      fireEvent.change(search(), { target: { value: "" } });
      expect(rowNames()).toEqual(["Spring campaign", "Website redesign", "Q3 planning"]);
    });

    it(`hands the keyboard to the next project's Unarchive when the focused project leaves (${ISSUE})`, () => {
      const { rerender } = render(
        <ArchivedProjectsList projects={[SPRING, WEBSITE]} onUnarchive={jest.fn()} />
      );
      const first = screen.getAllByRole("button", { name: "Unarchive" })[0];
      first.focus();
      fireEvent.click(first);

      rerender(<ArchivedProjectsList projects={[WEBSITE]} onUnarchive={jest.fn()} />);

      expect(document.activeElement).toBe(screen.getByRole("button", { name: "Unarchive" }));
    });

    it(`reads No archived projects with none archived, and gives the keyboard back to the search field as the last one leaves (${ISSUE})`, () => {
      const { rerender } = render(
        <ArchivedProjectsList projects={[SPRING]} onUnarchive={jest.fn()} />
      );
      const unarchive = screen.getByRole("button", { name: "Unarchive" });
      unarchive.focus();
      fireEvent.click(unarchive);

      rerender(<ArchivedProjectsList projects={[]} onUnarchive={jest.fn()} />);

      expect(screen.getByText("No archived projects")).toBeTruthy();
      expect(screen.queryByText("No results.")).toBeNull();
      expect(document.activeElement).toBe(search());
    });
  });
});
