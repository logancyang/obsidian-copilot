import { renderHook } from "@testing-library/react";
import { useAtMentionSearch } from "@/components/chat-components/hooks/useAtMentionSearch";
import type { AtMentionOption } from "@/components/chat-components/hooks/useAtMentionCategories";

const ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1008";

const PLAN = { path: "Projects/Plan.md", basename: "Plan" };
const PAPER = { path: "Media/Paper.pdf", basename: "Paper" };
jest.mock("@/components/chat-components/hooks/useAllNotes", () => ({
  useAllNotes: () => [PLAN, PAPER],
}));
jest.mock("@/components/chat-components/hooks/useAllFolders", () => ({
  useAllFolders: () => ["/", "Projects", "Projects/Research"],
}));
jest.mock("@/components/chat-components/hooks/useOpenWebTabs", () => ({
  useOpenWebTabs: () => [],
}));
jest.mock("@/components/chat-components/hooks/useActiveWebTabState", () => ({
  useActiveWebTabState: () => ({ activeWebTabForMentions: null }),
}));
jest.mock("@/utils/desktopRuntime", () => ({ isDesktopRuntime: () => false }));
jest.mock("@/tools/toolManager", () => ({ getToolDescription: () => "" }));

function listed(category: "notes" | "folders") {
  const { result } = renderHook(() => useAtMentionSearch("", "search", category, false, [], null));
  return (result.current as AtMentionOption[]).map(({ title, subtitle, category, data }) => ({
    title,
    subtitle,
    category,
    data,
  }));
}

describe("useAtMentionSearch", () => {
  describe("useAtMentionSearch()", () => {
    it(`lists each note by its basename and path, in the vault index's order, carrying the note's reference (${ISSUE})`, () => {
      expect(listed("notes")).toEqual([
        { title: "Plan", subtitle: "Projects/Plan.md", category: "notes", data: PLAN },
        { title: "Paper", subtitle: "Media/Paper.pdf", category: "notes", data: PAPER },
      ]);
    });

    it(`lists each folder by the last part of its path, the vault root by an empty name, carrying the path (${ISSUE})`, () => {
      expect(listed("folders")).toEqual([
        { title: "", subtitle: "/", category: "folders", data: "/" },
        { title: "Projects", subtitle: "Projects", category: "folders", data: "Projects" },
        {
          title: "Research",
          subtitle: "Projects/Research",
          category: "folders",
          data: "Projects/Research",
        },
      ]);
    });

    it(`offers the open note first as Active Note when the menu opens with no query (${ISSUE})`, () => {
      const { result } = renderHook(() =>
        useAtMentionSearch("", "category", undefined, false, [], PLAN)
      );

      expect(result.current[0]).toMatchObject({
        title: "Active Note",
        category: "activeNote",
        data: PLAN,
      });
    });
  });
});
