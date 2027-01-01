import {
  CopilotHomeFrame,
  CopilotHomeGreeting,
  CopilotHomeLayout,
} from "@/agentMode/ui/home/CopilotHomeFrame";
import { act, fireEvent, render, screen } from "@testing-library/react";
import React from "react";

const ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1132";
const ISSUE_1198 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1198";
const ISSUE_1202 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1202";

describe("CopilotHomeFrame", () => {
  describe("CopilotHomeFrame()", () => {
    it(`draws the header it is given across the pane above the chat, as the home's Copilot header (https://github.com/Brevilabs/obsidian-copilot-private/issues/1146)`, () => {
      render(
        <CopilotHomeFrame header={<div data-testid="header" />}>
          <div data-testid="chat" />
        </CopilotHomeFrame>
      );

      expect(
        screen.getByTestId("header").compareDocumentPosition(screen.getByTestId("chat")) &
          Node.DOCUMENT_POSITION_FOLLOWING
      ).toBeTruthy();
    });

    it(`shows only the chat when it is given no header, as inside a chat (${ISSUE})`, () => {
      const { container } = render(
        <CopilotHomeFrame header={false}>
          <div data-testid="chat" />
        </CopilotHomeFrame>
      );

      expect(container.querySelector("[data-copilot-home]")!.children).toHaveLength(1);
      expect(screen.getByTestId("chat")).toBeTruthy();
    });

    it(`hands keys pressed anywhere in the home, header included, to the handler it is given, so Escape can leave All chats (https://github.com/Brevilabs/obsidian-copilot-private/issues/1146)`, () => {
      const onKeyDown = jest.fn();
      render(
        <CopilotHomeFrame header={<button type="button">Back</button>} onKeyDown={onKeyDown}>
          <div />
        </CopilotHomeFrame>
      );

      fireEvent.keyDown(screen.getByRole("button", { name: "Back" }), { key: "Escape" });

      expect(onKeyDown).toHaveBeenCalledWith(expect.objectContaining({ key: "Escape" }));
    });
  });

  describe("CopilotHomeGreeting()", () => {
    it(`asks What can I do for you? in 24px semibold type at the column's left edge, with 14px under it (https://github.com/Brevilabs/obsidian-copilot-private/issues/1146)`, () => {
      render(<CopilotHomeGreeting />);

      const greeting = screen.getByText("What can I do for you?");
      for (const name of ["tw-text-2xl", "tw-font-semibold", "tw-pb-3.5"]) {
        expect(greeting.classList.contains(name)).toBe(true);
      }
      expect(greeting.classList.contains("tw-text-center")).toBe(false);
    });

    it(`names the picked project in the question, cut off on one line when long with the whole question on hover (${ISSUE_1198})`, () => {
      render(<CopilotHomeGreeting projectName="Fall launch" />);

      const greeting = screen.getByText("What's next for Fall launch?");
      expect(greeting.className).toContain("tw-truncate");
      expect(greeting.title).toBe("What's next for Fall launch?");
    });
  });

  describe("CopilotHomeLayout()", () => {
    const ISSUE_1146 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1146";

    it(`stacks the greeting, the teammate and project pickers on one line, the input and what goes below it in one column at most 680px wide, 12px from the pane's edges, centred in the pane's width and, on the home, in its height with at least 16px above and below, shrinking so what goes below can scroll (${ISSUE_1146})`, () => {
      const { container } = render(
        <CopilotHomeLayout
          who={
            <>
              <div data-testid="teammate" />
              <div data-testid="project" />
            </>
          }
          input={<div data-testid="input" />}
          below={<div data-testid="below" />}
          centered
        />
      );
      const column = screen.getByTestId("input").parentElement!.parentElement!;
      const root = container.firstElementChild!;

      expect(
        Array.from(column.children).map(
          (child) =>
            child.textContent ||
            child.getAttribute("data-testid") ||
            child.firstElementChild?.getAttribute("data-testid")
        )
      ).toEqual(["What can I do for you?", "teammate", "input", "below"]);
      expect(screen.getByTestId("teammate").parentElement!.className).toContain(
        "tw-justify-between"
      );
      expect(column.className).toEqual(expect.stringContaining("tw-max-w-[680px]"));
      expect(column.className).toEqual(expect.stringContaining("tw-min-h-0"));
      expect(root.className).toEqual(expect.stringContaining("tw-items-center"));
      expect(root.className).toEqual(expect.stringContaining("-tw-mx-2"));
      expect(column.className).toEqual(expect.stringContaining("tw-px-3"));
      expect(column.previousElementSibling!.className).toContain("tw-flex-1");
      expect(column.nextElementSibling!.className).toContain("tw-flex-1");
      expect(column.previousElementSibling!.className).toContain("tw-min-h-4");
      expect(column.nextElementSibling!.className).toContain("tw-min-h-4");
    });

    it(`in a short pane drops the greeting and keeps the teammate line 14px under the header, with the chats taking every line below the input and no room kept under them (${ISSUE_1146})`, () => {
      render(
        <CopilotHomeLayout
          compact
          centered
          who={<div data-testid="teammate" />}
          input={<div data-testid="input" />}
          below={null}
        />
      );
      const column = screen.getByTestId("input").parentElement!.parentElement!;

      expect(screen.queryByText("What can I do for you?")).toBeNull();
      expect(column.previousElementSibling!.className).toContain("tw-h-3.5");
      expect(column.previousElementSibling!.className).not.toContain("tw-flex-1");
      expect(column.nextElementSibling).toBeNull();
      expect(screen.getByTestId("teammate").parentElement!.className).toContain("tw-h-[38px]");
    });

    it(`lets the column fill the height with no greeting and no room above or below it when not centred, as All chats whose list scrolls inside it (${ISSUE_1146})`, () => {
      render(<CopilotHomeLayout input={<div data-testid="input" />} below={null} />);
      const column = screen.getByTestId("input").parentElement!.parentElement!;

      expect(screen.queryByText("What can I do for you?")).toBeNull();
      expect(column.previousElementSibling).toBeNull();
      expect(column.nextElementSibling).toBeNull();
      expect(column.className).toEqual(expect.stringContaining("tw-flex-1"));
      expect(column.className).toEqual(expect.stringContaining("tw-min-h-0"));
    });

    describe("when the picked project changes", () => {
      const FALL_LAUNCH = { id: "fall", name: "Fall launch" };
      const KITCHEN = { id: "kitchen", name: "Kitchen" };
      const originalAnimate = Element.prototype.animate;
      let started: {
        element: Element;
        keyframes: Keyframe[];
        duration: unknown;
        cancel: jest.Mock;
        finish: () => void;
      }[];
      let columnTop: number;

      const home = (
        project: typeof FALL_LAUNCH | undefined,
        chats: string,
        centered = true
      ): React.ReactElement => (
        <CopilotHomeLayout
          centered={centered}
          project={project}
          input={<input aria-label="Message" />}
          below={<div>{chats}</div>}
        />
      );
      const column = () => screen.getByLabelText("Message").parentElement!.parentElement!;
      const moves = () => started.filter(({ keyframes }) => "transform" in keyframes[0]);
      const clips = () => started.filter(({ keyframes }) => "overflow" in keyframes[0]);
      const fadesIn = () =>
        started.filter(({ keyframes }) => keyframes.length === 2 && keyframes[1].opacity === 1);
      const fadesOut = () => started.filter(({ keyframes }) => keyframes.length === 1);

      beforeEach(() => {
        started = [];
        columnTop = 300;
        Element.prototype.animate = function (keyframes, options) {
          let finish = () => {};
          const finished = new Promise<void>((resolve) => (finish = resolve));
          const cancel = jest.fn();
          const { duration } = options as KeyframeAnimationOptions;
          started.push({
            element: this,
            keyframes: keyframes as Keyframe[],
            duration,
            cancel,
            finish,
          });
          return { cancel, finished } as unknown as Animation;
        };
        jest.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (
          this: Element
        ) {
          const taller = this.textContent?.includes("Launch plan");
          return { top: taller ? columnTop - 100 : columnTop } as DOMRect;
        });
      });
      afterEach(() => {
        Element.prototype.animate = originalAnimate;
        jest.restoreAllMocks();
      });

      it(`glides the column from where it was to its new place, instead of jumping there (${ISSUE_1198})`, () => {
        const { rerender } = render(home(undefined, "Reading list"));

        rerender(home(FALL_LAUNCH, "Launch plan"));

        expect(moves()).toHaveLength(1);
        expect(moves()[0].element).toBe(column());
        expect(moves()[0].keyframes).toEqual([
          { transform: "translateY(100px)" },
          { transform: "translateY(0)" },
        ]);
      });

      it(`fades the old greeting and chats out where they were, out of reach of the keyboard and screen readers, then removes them, and fades the new ones in (${ISSUE_1198})`, async () => {
        const { rerender } = render(home(undefined, "Reading list"));

        rerender(home(FALL_LAUNCH, "Launch plan"));

        expect(fadesOut().map(({ element }) => element.textContent)).toEqual([
          "What can I do for you?",
          "Reading list",
        ]);
        for (const { element } of fadesOut()) {
          expect(element.hasAttribute("inert")).toBe(true);
          expect((element as HTMLElement).style.position).toBe("absolute");
        }
        expect(fadesIn().map(({ element }) => element.textContent)).toEqual([
          "What's next for Fall launch?",
          "Launch plan",
        ]);

        await act(async () => fadesOut().forEach(({ finish }) => finish()));

        expect(screen.queryByText("What can I do for you?")).toBeNull();
        expect(screen.queryByText("Reading list")).toBeNull();
      });

      it(`clips the page for exactly as long as the column moves, so no scrollbar flashes and a short pane scrolls again afterwards (${ISSUE_1202})`, () => {
        const { container, rerender } = render(home(undefined, "Reading list"));

        rerender(home(FALL_LAUNCH, "Launch plan"));

        expect(clips()).toHaveLength(1);
        expect(clips()[0].element).toBe(container.firstElementChild);
        expect(clips()[0].keyframes).toEqual([{ overflow: "clip" }, { overflow: "clip" }]);
        expect(clips()[0].duration).toBe(moves()[0].duration);
      });

      it(`keeps the input and its draft in place in the page, so typing goes on through the motion (${ISSUE_1198})`, () => {
        const { rerender } = render(home(undefined, "Reading list"));
        const input = screen.getByLabelText<HTMLInputElement>("Message");
        input.value = "Plan the";
        input.focus();

        rerender(home(FALL_LAUNCH, "Launch plan"));

        expect(screen.getByLabelText("Message")).toBe(input);
        expect(document.activeElement).toBe(input);
        expect(input.value).toBe("Plan the");
      });

      it(`goes on from what is on screen when another project is picked before the motion ends (${ISSUE_1198})`, () => {
        const { rerender } = render(home(undefined, "Reading list"));
        rerender(home(FALL_LAUNCH, "Launch plan"));
        columnTop = 340;
        moves()[0].cancel.mockImplementation(() => (columnTop = 300));

        rerender(home(KITCHEN, "Paint colors"));

        expect(moves()[0].cancel).toHaveBeenCalled();
        expect(moves()[1].keyframes[0]).toEqual({ transform: "translateY(-60px)" });
      });

      it(`ends every motion when All chats or Archive opens before it is over, so that page shows in place with no trace of the home (${ISSUE_1198})`, () => {
        const { rerender } = render(home(undefined, "Reading list"));
        rerender(home(FALL_LAUNCH, "Launch plan"));

        rerender(home(undefined, "Every chat", false));

        for (const { cancel } of [...moves(), ...clips(), ...fadesIn()])
          expect(cancel).toHaveBeenCalled();
        expect(screen.queryByText("What can I do for you?")).toBeNull();
        expect(screen.queryByText("Reading list")).toBeNull();
      });

      it(`changes at once when the user prefers reduced motion (${ISSUE_1198})`, () => {
        const matchMedia = window.matchMedia;
        Object.defineProperty(window, "matchMedia", {
          configurable: true,
          value: () => ({
            matches: true,
            addEventListener: () => {},
            removeEventListener: () => {},
          }),
        });
        try {
          const { rerender } = render(home(undefined, "Reading list"));

          rerender(home(FALL_LAUNCH, "Launch plan"));

          expect(started).toEqual([]);
          expect(screen.queryByText("Reading list")).toBeNull();
        } finally {
          Object.defineProperty(window, "matchMedia", { configurable: true, value: matchMedia });
        }
      });

      it(`stays still when the home opens, when chats change in the same project, and on the way to All chats and back (${ISSUE_1198})`, () => {
        const { rerender } = render(home(FALL_LAUNCH, "Draft"));

        rerender(home(FALL_LAUNCH, "Launch plan"));
        rerender(home(undefined, "Every chat", false));
        rerender(home(FALL_LAUNCH, "Launch plan"));

        expect(started).toEqual([]);
      });
    });
  });
});
