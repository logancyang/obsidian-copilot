import { NOTE_COMPANION_ICON_ID, NOTE_COMPANION_VIEWTYPE } from "@/constants";
import { useApp } from "@/context";
import { openCopilotSettings } from "@/settings/openSettings";
import { useHasSlopCheck } from "@/slopCheck/slopCheckAccess";
import { SlopCheckOffer } from "@/slopCheck/SlopCheckOffer";
import type { SlopCheckController } from "@/slopCheck/SlopCheckController";
import { SlopCheckPanel } from "@/slopCheck/ui/SlopCheckPanel";
import { createPluginRoot } from "@/utils/react/createPluginRoot";
import { ItemView, type WorkspaceLeaf } from "obsidian";
import React, { useSyncExternalStore } from "react";
import type { Root } from "react-dom/client";

interface ConnectedPanelProps {
  checks: SlopCheckController;
  ownerWindow: () => Window;
}

function ConnectedPanel({ checks, ownerWindow }: ConnectedPanelProps) {
  const app = useApp();
  const hasAccess = useHasSlopCheck(app);
  const panel = useSyncExternalStore(checks.subscribe, checks.getPanel);
  if (!hasAccess) return <SlopCheckOffer />;
  return (
    <SlopCheckPanel
      panel={panel}
      onCheck={checks.checkShownNote}
      onStop={checks.stopShownNote}
      onToggleMark={checks.toggleMark}
      onDismiss={checks.dismiss}
      onRestoreDismissed={checks.restoreDismissed}
      onRetry={checks.retry}
      onOpenLicenseSettings={() => openCopilotSettings(app, ownerWindow(), "basic")}
    />
  );
}

export class SlopCheckView extends ItemView {
  private root: Root | null = null;

  constructor(
    leaf: WorkspaceLeaf,
    private readonly checks: SlopCheckController
  ) {
    super(leaf);
  }

  getViewType(): string {
    return NOTE_COMPANION_VIEWTYPE;
  }

  getIcon(): string {
    return NOTE_COMPANION_ICON_ID;
  }

  getDisplayText(): string {
    return "AI slop check";
  }

  async onOpen(): Promise<void> {
    this.contentEl.addClass("!tw-p-0", "tw-text-ui-small", "tw-text-normal");
    this.root = createPluginRoot(this.contentEl, this.app);
    this.root.render(
      <ConnectedPanel checks={this.checks} ownerWindow={() => this.contentEl.win} />
    );
  }

  async onClose(): Promise<void> {
    this.root?.unmount();
    this.root = null;
  }
}
