import { NOTE_COMPANION_ICON_ID, NOTE_COMPANION_VIEWTYPE } from "@/constants";
import { useHasSlopCheck } from "@/slopCheck/slopCheckAccess";
import type { SlopCheckController } from "@/slopCheck/SlopCheckController";
import { SlopCheckView } from "@/slopCheck/SlopCheckView";
import type { SlopPanel } from "@/slopCheck/ui/slopCheckState";
import { act, screen } from "@testing-library/react";
import type { WorkspaceLeaf } from "obsidian";

jest.mock("@/slopCheck/slopCheckAccess", () => ({ useHasSlopCheck: jest.fn() }));
jest.mock("@/settings/openSettings", () => ({ openCopilotSettings: jest.fn() }));

const ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1185";

function setUp() {
  let panel: SlopPanel = { kind: "noNote" };
  const listeners = new Set<() => void>();
  const checks = {
    getPanel: () => panel,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    checkShownNote: jest.fn(),
  };
  const view = new SlopCheckView(
    { app: {} } as unknown as WorkspaceLeaf,
    checks as unknown as SlopCheckController
  );
  const contentEl = Object.assign(document.body.appendChild(document.createElement("div")), {
    addClass(this: HTMLElement, ...names: string[]) {
      this.classList.add(...names);
    },
  });
  Object.assign(view, { app: {}, contentEl });
  const show = (next: SlopPanel) =>
    act(() => {
      panel = next;
      listeners.forEach((listener) => listener());
    });
  return { checks, contentEl, show, view };
}

describe("SlopCheckView", () => {
  afterEach(() => document.body.replaceChildren());

  describe("SlopCheckView", () => {
    describe("getViewType()", () => {
      it("keeps its place in the sidebar under a name that doesn't depend on the feature's name", () => {
        expect(setUp().view.getViewType()).toBe(NOTE_COMPANION_VIEWTYPE);
      });
    });

    describe("getIcon()", () => {
      it("shows the pencil on a note", () => {
        expect(setUp().view.getIcon()).toBe(NOTE_COMPANION_ICON_ID);
      });
    });

    describe("getDisplayText()", () => {
      it("names the check on its tab", () => {
        expect(setUp().view.getDisplayText()).toBe("AI slop check");
      });
    });

    describe("onOpen()", () => {
      it("follows the note in front for a Supporter", async () => {
        jest.mocked(useHasSlopCheck).mockReturnValue(true);
        const { checks, show, view } = setUp();
        await act(() => view.onOpen());
        expect(screen.getByText("Open a note to check it for AI slop.")).toBeTruthy();
        show({ kind: "start" });
        act(() => screen.getByRole("button", { name: "Check this note" }).click());
        expect(checks.checkShownNote).toHaveBeenCalledTimes(1);
      });

      it(`explains the check with an example and the plans to someone without a license (${ISSUE})`, async () => {
        jest.mocked(useHasSlopCheck).mockReturnValue(false);
        const { contentEl, view } = setUp();
        await act(() => view.onOpen());
        expect(contentEl.textContent).toContain("The AI slop check is a preview for Supporters.");
        expect(contentEl.textContent).toContain("Staged contrast");
        expect(screen.getByText("See plans")).toBeTruthy();
        expect(screen.queryByRole("button", { name: "Check this note" })).toBeNull();
      });
    });

    describe("onClose()", () => {
      it("empties the panel", async () => {
        const { contentEl, view } = setUp();
        await act(() => view.onOpen());
        await act(() => view.onClose());
        expect(contentEl.textContent).toBe("");
      });
    });
  });
});
