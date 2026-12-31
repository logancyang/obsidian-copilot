import React from "react";
import { App } from "obsidian";
import { CopilotDialogHeading } from "@/components/modals/CopilotDialogHeading";
import { ReactModal } from "@/components/modals/ReactModal";
import { Button, TextButton } from "@/components/ui/button";
import { logError } from "@/logger";
import { applyLicenseSettings } from "@/plusUtils";
import { allPlusSwitchesOn } from "@/services/plusTools/plusTools";
import { getSettings } from "@/settings/model";

export interface CopilotPlusWelcomeModalContentProps {
  everythingOn: boolean;
  onOpenPlusTab?: () => void;
  onConfirm: () => void;
  onCancel: () => void;
}

interface PlanItem {
  name: string;
  detail: string;
}

const PLAN_ITEMS: readonly PlanItem[] = Object.freeze([
  { name: "Premium models", detail: ", with no API keys to set up" },
  { name: "Copilot Teammates", detail: ", an AI team that takes on tasks with you" },
  { name: "Connectors", detail: ", to Notion, Linear, Jira and 30+ more apps" },
  {
    name: "Premium web search, YouTube, X and OpenArtifacts",
    detail: ", in every agent, Codex included",
  },
  {
    name: "AI boost search and AI chat status",
    detail: ", to find the right notes and the chats that need you",
  },
]);

export function CopilotPlusWelcomeModalContent({
  everythingOn,
  onOpenPlusTab,
  onConfirm,
  onCancel,
}: CopilotPlusWelcomeModalContentProps) {
  return (
    <div className="tw-flex tw-flex-col tw-gap-4">
      <CopilotDialogHeading>Welcome to Copilot Plus</CopilotDialogHeading>
      <div className="tw-flex tw-flex-col tw-gap-2 tw-text-sm tw-text-muted">
        <p className="tw-m-0">Thanks for purchasing! Your plan includes:</p>
        <ul className="tw-m-0 tw-flex tw-flex-col tw-gap-1.5 tw-pl-5">
          {PLAN_ITEMS.map((item) => (
            <li key={item.name} className="tw-m-0">
              <strong className="tw-font-semibold tw-text-normal">{item.name}</strong>
              {item.detail}
            </li>
          ))}
        </ul>
      </div>
      <p className="tw-m-0 tw-text-ui-small tw-text-muted">
        {/* A renewed key keeps the user's saved switches, so the dialog claims they're all on only when they are. https://github.com/Brevilabs/obsidian-copilot-private/issues/1195 */}
        {everythingOn && "Everything is on. "}Each one has its own switch on{" "}
        {onOpenPlusTab ? (
          <TextButton
            className="tw-text-ui-small"
            onClick={() => {
              onOpenPlusTab();
              onCancel();
            }}
          >
            the Plus tab
          </TextButton>
        ) : (
          "this tab"
        )}
        .
      </p>
      <div className="tw-flex tw-flex-col tw-gap-1.5 tw-border-0 tw-border-t tw-border-solid tw-border-border tw-pt-4">
        <p className="tw-m-0 tw-text-sm tw-font-semibold">
          Use Copilot Plus Flash as your default model?
        </p>
        <p className="tw-m-0 tw-text-ui-small tw-text-muted">
          New chats start with it. You can pick another model in any chat.
        </p>
      </div>
      <div className="tw-flex tw-w-full tw-justify-end tw-gap-2">
        <Button variant="secondary" onClick={onCancel}>
          Apply later
        </Button>
        <Button variant="default" onClick={onConfirm}>
          Apply now
        </Button>
      </div>
    </div>
  );
}

export class CopilotPlusWelcomeModal extends ReactModal {
  constructor(
    app: App,
    private readonly onOpenPlusTab?: () => void
  ) {
    super(app);
  }

  protected renderContent(close: () => void): React.ReactElement {
    return (
      <CopilotPlusWelcomeModalContent
        everythingOn={allPlusSwitchesOn(getSettings())}
        onOpenPlusTab={this.onOpenPlusTab}
        onConfirm={() => {
          void applyLicenseSettings().catch((error) =>
            logError("Failed to apply the licensed default model", error)
          );
          close();
        }}
        onCancel={close}
      />
    );
  }
}
