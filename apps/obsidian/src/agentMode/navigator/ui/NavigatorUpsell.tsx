import { ReactModal } from "@/components/modals/ReactModal";
import { SupporterPreviewUpsell } from "@/components/modals/SupporterPreviewUpsell";
import type { App } from "obsidian";
import * as React from "react";

export const NAVIGATOR_HIGHLIGHT_URL =
  "https://images.brevilabs.com/newsletters/copilot-plugin/navigator/navigator-lift-67838ace.webp";

const NAVIGATOR_POINTS = [
  "See every chat at a glance, grouped into Pinned, Projects and Recents",
  "Keep each Project's chats together in its own folder",
  "Spot which chats are running, waiting for you, or have a new result",
  "Pin, archive, search and reorder chats without leaving your conversation",
];

export interface NavigatorUpsellContentProps {
  onClose: () => void;
}

export function NavigatorUpsellContent({
  onClose,
}: NavigatorUpsellContentProps): React.ReactElement {
  return (
    <SupporterPreviewUpsell
      description="Copilot Navigator slides in over Copilot Chat with all your chats in one place, so long-running work stays easy to find and manage."
      points={NAVIGATOR_POINTS}
      media={
        // Width cap keeps the 4:3 animation under 40vh tall so the footer buttons fit short windows: https://github.com/Brevilabs/obsidian-copilot-private/issues/819
        <img
          alt="The Copilot Navigator sidebar lifts out of the Obsidian workspace, fills with pinned chats, projects and recent chats, then a chat finishes and another gets pinned"
          className="tw-mx-auto tw-block tw-h-auto tw-w-full tw-max-w-[calc(40vh*4/3)] tw-rounded-md tw-border tw-border-solid tw-border-border"
          height={900}
          src={NAVIGATOR_HIGHLIGHT_URL}
          width={1200}
        />
      }
      medium="navigator_dialog"
      onClose={onClose}
    />
  );
}

export class NavigatorUpsellModal extends ReactModal {
  constructor(app: App) {
    super(app, "Copilot Navigator is a preview for Supporters");
  }

  protected renderContent(close: () => void): React.ReactElement {
    return <NavigatorUpsellContent onClose={close} />;
  }
}
