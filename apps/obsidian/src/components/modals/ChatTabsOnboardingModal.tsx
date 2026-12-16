import { ReactModal } from "@/components/modals/ReactModal";
import { Button, TextButton } from "@/components/ui/button";
import { App } from "obsidian";
import React, { useState } from "react";

const CHATS_LIST_IMAGE = {
  dark: "https://images.brevilabs.com/newsletters/copilot-releases/4.2.0/chats-dark-80ccc2c2.webp",
  light:
    "https://images.brevilabs.com/newsletters/copilot-releases/4.2.0/chats-light-55e31420.webp",
};

export interface ChatTabsOnboardingContentProps {
  dark: boolean;
  onClose: () => void;
  onTurnOnTabs: (ownerWindow: Window) => void;
}

export function ChatTabsOnboardingContent({
  dark,
  onClose,
  onTurnOnTabs,
}: ChatTabsOnboardingContentProps): React.ReactElement {
  const [imageShown, setImageShown] = useState(true);
  return (
    <div className="tw-flex tw-flex-col tw-gap-4">
      {imageShown && (
        <div className="tw-flex tw-justify-center tw-rounded-lg tw-bg-secondary tw-px-6 tw-pt-6">
          <img
            alt="The Chats list at the top of a chat"
            className="tw-block tw-w-full tw-max-w-sm tw-rounded-t-md tw-border tw-border-b-0 tw-border-solid tw-border-border"
            // Offline, the picture cannot load, so the dialog shows its text alone.
            // https://github.com/Brevilabs/obsidian-copilot-private/issues/1164
            onError={() => setImageShown(false)}
            src={dark ? CHATS_LIST_IMAGE.dark : CHATS_LIST_IMAGE.light}
          />
        </div>
      )}
      <div>
        <div className="tw-text-ui-small tw-font-semibold tw-text-accent">New Copilot home</div>
        <h2 className="tw-mb-0 tw-mt-1 tw-text-ui-larger tw-font-semibold">
          Chat tabs are gone. You won’t need them.
        </h2>
        <p className="tw-mb-0 tw-mt-2 tw-text-muted">
          Choose Chats at the top of any chat to see what needs you and jump to another chat in one
          click.
        </p>
      </div>
      {/* Obsidian focuses a dialog's first button as it opens, so Got it comes first and the row is drawn reversed.
          https://github.com/Brevilabs/obsidian-copilot-private/issues/1164 */}
      <div className="tw-flex tw-flex-row-reverse tw-flex-wrap tw-items-center tw-justify-between tw-gap-2">
        <Button onClick={onClose}>Got it</Button>
        <TextButton
          onClick={(event) => {
            onTurnOnTabs(event.currentTarget.win);
            onClose();
          }}
        >
          Prefer tabs? Turn them on
        </TextButton>
      </div>
    </div>
  );
}

export class ChatTabsOnboardingModal extends ReactModal {
  constructor(
    app: App,
    private readonly onTurnOnTabs: (ownerWindow: Window) => void
  ) {
    super(app);
  }

  protected renderContent(close: () => void): React.ReactElement {
    return (
      <ChatTabsOnboardingContent
        dark={this.modalEl.doc.body.hasClass("theme-dark")}
        onClose={close}
        onTurnOnTabs={this.onTurnOnTabs}
      />
    );
  }
}
