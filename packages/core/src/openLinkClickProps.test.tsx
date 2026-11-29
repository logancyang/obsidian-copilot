import { useOpenLinkClickProps } from "@copilot/core/openLinkClickProps";
import { createFakeUiShell } from "@copilot/core/testing/fakeUiShell";
import type { UiPlatform } from "@copilot/core/uiShell";
import { UiShellContext } from "@copilot/core/uiShellContext";
import { fireEvent, render, screen } from "@testing-library/react";
import React from "react";

interface LinkProps {
  open: (pane: unknown) => void;
}

const Link: React.FC<LinkProps> = ({ open }) => {
  const openLinkClickProps = useOpenLinkClickProps();
  return (
    <a href="#" {...openLinkClickProps(open)}>
      Note
    </a>
  );
};

function renderLink(platform: Partial<UiPlatform> = {}, open = jest.fn()) {
  const containerClick = jest.fn();
  render(
    <UiShellContext.Provider value={createFakeUiShell(platform)}>
      <div onClick={containerClick}>
        <Link open={open} />
      </div>
    </UiShellContext.Provider>
  );
  return { link: screen.getByText("Note"), open, containerClick };
}

describe("openLinkClickProps", () => {
  describe("useOpenLinkClickProps()", () => {
    it("asks for no particular pane on a plain click and for a new tab on a middle click", () => {
      const { link, open } = renderLink();

      fireEvent.click(link);
      fireEvent(link, new MouseEvent("auxclick", { bubbles: true, button: 1 }));

      expect(open.mock.calls).toEqual([[false], ["tab"]]);
    });

    it("on macOS opens a tab on Cmd-click, a split with Alt, a window with Alt and Shift, and treats Ctrl-click as a plain click", () => {
      const { link, open } = renderLink({ isMacOS: true });

      fireEvent.click(link, { metaKey: true });
      fireEvent.click(link, { metaKey: true, altKey: true });
      fireEvent.click(link, { metaKey: true, altKey: true, shiftKey: true });
      fireEvent.click(link, { ctrlKey: true });

      expect(open.mock.calls).toEqual([["tab"], ["split"], ["window"], [false]]);
    });

    it("elsewhere opens a tab on Ctrl-click, a split with Alt, a window with Alt and Shift, and treats a Meta-click as a plain click", () => {
      const { link, open } = renderLink({ isMacOS: false });

      fireEvent.click(link, { ctrlKey: true });
      fireEvent.click(link, { ctrlKey: true, altKey: true });
      fireEvent.click(link, { ctrlKey: true, altKey: true, shiftKey: true });
      fireEvent.click(link, { metaKey: true });

      expect(open.mock.calls).toEqual([["tab"], ["split"], ["window"], [false]]);
    });

    it("ignores a right click so the context menu does not open the note", () => {
      const { link, open } = renderLink();

      fireEvent(link, new MouseEvent("auxclick", { bubbles: true, button: 2 }));

      expect(open).not.toHaveBeenCalled();
    });

    it("keeps the click from navigating the link or reaching the card that contains it", () => {
      const { link, containerClick } = renderLink();

      const notCancelled = fireEvent.click(link);

      expect(notCancelled).toBe(false);
      expect(containerClick).not.toHaveBeenCalled();
    });
  });
});
