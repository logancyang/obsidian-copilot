import { MIYO_MAP_VIEWTYPE } from "@/constants";
import { checkMiyoMap, openMiyoMapFile } from "@/miyo/miyoMap";
import { MiyoMapView } from "@/miyo/MiyoMapView";
import { isDesktopRuntime } from "@/utils/desktopRuntime";
import { act, fireEvent, within } from "@testing-library/react";
import type { WorkspaceLeaf } from "obsidian";

jest.mock("@/miyo/miyoMap", () => ({ checkMiyoMap: jest.fn(), openMiyoMapFile: jest.fn() }));
jest.mock("@/utils/desktopRuntime", () => ({ isDesktopRuntime: jest.fn() }));

const BASE_URL = "http://127.0.0.1:8742";

describe("MiyoMapView", () => {
  describe("MiyoMapView", () => {
    let shown: boolean;

    function makeView() {
      const app = {};
      const client = { getFolder: jest.fn() };
      const view = new MiyoMapView({ app } as unknown as WorkspaceLeaf, client);
      const registerInterval = jest.fn((id: number) => id);
      Object.assign(view, { registerInterval });
      view.containerEl.isShown = () => shown;
      return { app, client, view, registerInterval, screen: within(view.containerEl) };
    }
    const open = (view: MiyoMapView) => act(() => view.onOpen());
    const nextCheck = () => act(() => jest.advanceTimersByTimeAsync(5_000));

    beforeEach(() => {
      jest.useFakeTimers();
      shown = true;
      jest.mocked(isDesktopRuntime).mockReturnValue(true);
      jest.mocked(checkMiyoMap).mockReset().mockResolvedValue({ kind: "off" });
      jest.mocked(openMiyoMapFile).mockReset().mockResolvedValue(undefined);
    });
    afterEach(() => {
      jest.clearAllTimers();
      jest.useRealTimers();
    });

    describe("getViewType()", () => {
      it("reports the Miyo Map view type", () => {
        expect(makeView().view.getViewType()).toBe(MIYO_MAP_VIEWTYPE);
      });
    });

    describe("getDisplayText()", () => {
      it("names the tab Miyo Map", () => {
        expect(makeView().view.getDisplayText()).toBe("Miyo Map");
      });
    });

    describe("getIcon()", () => {
      it("shows the map icon", () => {
        expect(makeView().view.getIcon()).toBe("map");
      });
    });

    describe("onOpen()", () => {
      it("moves between the sample and the live Map as Miyo starts and stops, without reopening", async () => {
        const { view, screen } = makeView();
        await open(view);
        expect(screen.getByText("See your notes as a map")).toBeTruthy();

        jest.mocked(checkMiyoMap).mockResolvedValue({ kind: "live", baseUrl: BASE_URL });
        await nextCheck();
        expect(view.containerEl.querySelector("iframe")?.src).toBe(`${BASE_URL}/map`);

        jest.mocked(checkMiyoMap).mockResolvedValue({ kind: "off" });
        await nextCheck();
        expect(view.containerEl.querySelector("iframe")).toBeNull();
        expect(screen.getByText("See your notes as a map")).toBeTruthy();
      });

      it("keeps the same Map frame while Miyo stays on, so the user's place is not lost", async () => {
        jest
          .mocked(checkMiyoMap)
          .mockImplementation(async () => ({ kind: "live", baseUrl: BASE_URL }));
        const { view } = makeView();
        await open(view);
        const frame = view.containerEl.querySelector("iframe");

        await nextCheck();

        expect(checkMiyoMap).toHaveBeenCalledTimes(2);
        expect(view.containerEl.querySelector("iframe")).toBe(frame);
      });

      it("asks Miyo nothing while the panel is hidden — https://github.com/Brevilabs/obsidian-copilot-private/issues/1104", async () => {
        const { view } = makeView();
        await open(view);

        shown = false;
        await nextCheck();
        expect(checkMiyoMap).toHaveBeenCalledTimes(1);

        shown = true;
        await nextCheck();
        expect(checkMiyoMap).toHaveBeenCalledTimes(2);
      });

      it("hands its timer to Obsidian, which stops it when the panel closes", async () => {
        const { view, registerInterval } = makeView();

        await open(view);

        expect(registerInterval).toHaveBeenCalledTimes(1);
      });

      it("opens the file the Map names, through the Miyo that drew it", async () => {
        jest.mocked(checkMiyoMap).mockResolvedValue({ kind: "live", baseUrl: BASE_URL });
        const { app, client, view } = makeView();
        window.document.body.append(view.containerEl);
        await open(view);

        fireEvent(
          window,
          new MessageEvent("message", {
            source: view.containerEl.querySelector("iframe")!.contentWindow,
            origin: BASE_URL,
            data: { type: "miyo:open-file", path: "Vault/Tea.md" },
          })
        );

        expect(openMiyoMapFile).toHaveBeenCalledWith(app, client, BASE_URL, "Vault/Tea.md");
        view.containerEl.remove();
      });

      it("opens the Miyo app from Open Miyo", async () => {
        const openWindow = jest.spyOn(window, "open").mockReturnValue(null);
        const { view, screen } = makeView();
        await open(view);

        fireEvent.click(screen.getByRole("button", { name: "Open Miyo" }));

        expect(openWindow).toHaveBeenCalledWith("miyo://", "_blank");
        openWindow.mockRestore();
      });

      it("shows the sample on a phone or tablet and never looks for Miyo there — https://github.com/Brevilabs/obsidian-copilot-private/issues/1104", async () => {
        jest.mocked(isDesktopRuntime).mockReturnValue(false);
        const { view, screen } = makeView();

        await open(view);
        await nextCheck();

        expect(screen.getByText(/needs Obsidian and Miyo on a computer/)).toBeTruthy();
        expect(checkMiyoMap).not.toHaveBeenCalled();
      });
    });

    describe("onClose()", () => {
      it("removes the panel, and an answer that arrives later changes nothing", async () => {
        let answer: (status: { kind: "off" }) => void = () => undefined;
        jest.mocked(checkMiyoMap).mockReturnValue(new Promise((resolve) => (answer = resolve)));
        const { view, screen } = makeView();
        await open(view);

        await act(() => view.onClose());
        await act(async () => answer({ kind: "off" }));

        expect(screen.queryByText("See your notes as a map")).toBeNull();
      });
    });
  });
});
