import { useReducedMotion } from "@/hooks/useReducedMotion";
import { MiyoMapPanel, type MiyoMapPanelProps } from "@/miyo/ui/MiyoMapPanel";
import { fireEvent, render, screen } from "@testing-library/react";
import React from "react";

jest.mock("@/hooks/useReducedMotion", () => ({ useReducedMotion: jest.fn() }));

const BASE_URL = "http://127.0.0.1:8742";

function renderPanel(status: MiyoMapPanelProps["status"]) {
  const props = {
    status,
    onOpenFile: jest.fn(),
    onOpenMiyo: jest.fn(),
  };
  const view = render(<MiyoMapPanel {...props} />);
  return { ...props, ...view };
}

describe("MiyoMapPanel", () => {
  describe("MiyoMapPanel()", () => {
    beforeEach(() => {
      jest.mocked(useReducedMotion).mockReturnValue(false);
    });

    const frame = () => document.querySelector("iframe");
    const sample = () => document.querySelector("video");

    it("shows nothing until Miyo has been asked", () => {
      expect(renderPanel(null).container.childElementCount).toBe(0);
    });

    it("shows the sample Map with Download Miyo and Open Miyo while Miyo is off", () => {
      const { onOpenMiyo } = renderPanel({ kind: "off" });

      expect(screen.getByText("See your notes as a map")).toBeTruthy();
      expect(sample()?.src).toMatch(/^https:\/\/images\.brevilabs\.com\/.+\.mp4$/);
      expect(sample()?.autoplay).toBe(true);
      expect(screen.getByRole("link", { name: "Download Miyo" }).getAttribute("href")).toBe(
        "https://www.miyo.md/?utm_source=obsidian_copilot&utm_medium=miyo_map"
      );
      fireEvent.click(screen.getByRole("button", { name: "Open Miyo" }));
      expect(onOpenMiyo).toHaveBeenCalledTimes(1);
    });

    it("asks to update Miyo, with no download, when the running Miyo is too old to serve the Map — https://github.com/Brevilabs/obsidian-copilot-private/issues/1104", () => {
      renderPanel({ kind: "outdated" });

      expect(screen.getByText("Update Miyo to see your map")).toBeTruthy();
      expect(screen.getByRole("button", { name: "Open Miyo" })).toBeTruthy();
      expect(screen.queryByRole("link", { name: "Download Miyo" })).toBeNull();
    });

    it("says on a phone or tablet that the live Map needs a computer, and offers the download alone — https://github.com/Brevilabs/obsidian-copilot-private/issues/1104", () => {
      renderPanel({ kind: "needs-computer" });

      expect(screen.getByText(/Your own map needs Obsidian and Miyo on a computer\./)).toBeTruthy();
      expect(screen.getByRole("link", { name: "Download Miyo" })).toBeTruthy();
      expect(screen.queryByRole("button", { name: "Open Miyo" })).toBeNull();
    });

    it("keeps the words and buttons when the sample cannot load, such as offline — https://github.com/Brevilabs/obsidian-copilot-private/issues/1104", () => {
      renderPanel({ kind: "off" });

      fireEvent.error(sample()!);

      expect(sample()).toBeNull();
      expect(screen.getByRole("link", { name: "Download Miyo" })).toBeTruthy();
    });

    it("shows the sample as a still picture to people who prefer reduced motion — https://github.com/Brevilabs/obsidian-copilot-private/issues/1104", () => {
      jest.mocked(useReducedMotion).mockReturnValue(true);

      renderPanel({ kind: "off" });

      expect(sample()?.autoplay).toBe(false);
      expect(sample()?.poster).toMatch(/^https:\/\/images\.brevilabs\.com\/.+\.webp$/);
    });

    it("replaces the sample with Miyo's own Map page once Miyo is running", () => {
      const { rerender, ...props } = renderPanel({ kind: "off" });

      rerender(<MiyoMapPanel {...props} status={{ kind: "live", baseUrl: BASE_URL }} />);

      expect(frame()?.src).toBe(`${BASE_URL}/map`);
      expect(sample()).toBeNull();
    });

    describe("messages while the Map is live", () => {
      const post = (init: Partial<MessageEventInit>) =>
        fireEvent(
          window,
          new MessageEvent("message", {
            source: frame()!.contentWindow,
            origin: BASE_URL,
            data: { type: "miyo:open-file", path: "Vault/Tea.md" },
            ...init,
          })
        );

      it("opens the file its own frame names", () => {
        const { onOpenFile } = renderPanel({ kind: "live", baseUrl: BASE_URL });

        post({});

        expect(onOpenFile).toHaveBeenCalledWith(BASE_URL, "Vault/Tea.md");
      });

      it.each<[string, () => Partial<MessageEventInit>]>([
        ["another frame", () => ({ source: window })],
        ["another address in its own frame", () => ({ origin: "http://127.0.0.1:9999" })],
        ["its own frame but about something else", () => ({ data: { type: "other", path: "a" } })],
        ["its own frame without a path", () => ({ data: { type: "miyo:open-file" } })],
        ["its own frame with no content", () => ({ data: null })],
      ])(
        "ignores a message from %s — https://github.com/Brevilabs/obsidian-copilot-private/issues/1104",
        (_, init) => {
          const { onOpenFile } = renderPanel({ kind: "live", baseUrl: BASE_URL });

          post(init());

          expect(onOpenFile).not.toHaveBeenCalled();
        }
      );

      it("stops listening once the Map is gone", () => {
        const { onOpenFile, unmount } = renderPanel({ kind: "live", baseUrl: BASE_URL });
        const source = frame()!.contentWindow;
        unmount();

        fireEvent(
          window,
          new MessageEvent("message", {
            source,
            origin: BASE_URL,
            data: { type: "miyo:open-file", path: "Vault/Tea.md" },
          })
        );

        expect(onOpenFile).not.toHaveBeenCalled();
      });
    });
  });
});
