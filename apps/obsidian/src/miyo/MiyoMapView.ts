import { MIYO_MAP_VIEWTYPE } from "@/constants";
import { MiyoClient } from "@/miyo/MiyoClient";
import { checkMiyoMap, openMiyoMapFile } from "@/miyo/miyoMap";
import { MIYO_DEEPLINK_URL } from "@/miyo/miyoUtils";
import { MiyoMapPanel, type MiyoMapStatus } from "@/miyo/ui/MiyoMapPanel";
import { isDesktopRuntime } from "@/utils/desktopRuntime";
import { mountPluginViewRoot, type PluginViewRootHandle } from "@/utils/react/mountPluginViewRoot";
import { ItemView, type WorkspaceLeaf } from "obsidian";
import { createElement } from "react";

const CHECK_INTERVAL_MS = 5_000;

export class MiyoMapView extends ItemView {
  private viewRoot: PluginViewRootHandle | null = null;
  private status: MiyoMapStatus | null = null;

  constructor(
    leaf: WorkspaceLeaf,
    private readonly client: Pick<MiyoClient, "getFolder"> = new MiyoClient()
  ) {
    super(leaf);
  }

  getViewType(): string {
    return MIYO_MAP_VIEWTYPE;
  }

  getIcon(): string {
    return "map";
  }

  getDisplayText(): string {
    return "Miyo Map";
  }

  async onOpen(): Promise<void> {
    // Miyo runs only on a computer, so a phone or tablet explains that instead of looking for a Miyo it can never reach.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/1104
    if (!isDesktopRuntime()) this.status = { kind: "needs-computer" };
    this.viewRoot = mountPluginViewRoot(this.containerEl, this.app, () =>
      createElement(MiyoMapPanel, {
        status: this.status,
        onOpenFile: this.openFile,
        onOpenMiyo: this.openMiyo,
      })
    );
    if (!isDesktopRuntime()) return;
    this.registerInterval(
      window.setInterval(() => {
        // A Miyo Map tab left open in the background must not keep asking Miyo every few seconds.
        // https://github.com/Brevilabs/obsidian-copilot-private/issues/1104
        if (this.containerEl.isShown()) void this.refresh();
      }, CHECK_INTERVAL_MS)
    );
    void this.refresh();
  }

  async onClose(): Promise<void> {
    this.viewRoot?.unmount();
    this.viewRoot = null;
  }

  private async refresh(): Promise<void> {
    this.status = await checkMiyoMap(this.status);
    this.viewRoot?.rerender();
  }

  private readonly openFile = (baseUrl: string, miyoPath: string): void => {
    void openMiyoMapFile(this.app, this.client, baseUrl, miyoPath);
  };

  private readonly openMiyo = (): void => {
    this.containerEl.win.open(MIYO_DEEPLINK_URL, "_blank");
  };
}
