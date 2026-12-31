import React from "react";
import { App } from "obsidian";
import { CopilotDialogHeading } from "@/components/modals/CopilotDialogHeading";
import { ReactModal } from "@/components/modals/ReactModal";
import { Button, TextButton } from "@/components/ui/button";
import { logError } from "@/logger";
import {
  DEFAULT_COPILOT_PLUS_CHAT_MODEL,
  applyLicenseSettings,
  hasVerifiedFeature,
} from "@/plusUtils";

export interface WelcomePlan {
  teammates: boolean;
  connectors: boolean;
  aiBoost: boolean;
}

export interface CopilotPlusWelcomeModalContentProps {
  plan: WelcomePlan;
  onOpenPlusTab?: () => void;
  onConfirm: () => void;
  onCancel: () => void;
}

interface PlanItem {
  name: string;
  detail: string;
}

function planItems(plan: WelcomePlan): PlanItem[] {
  return [
    { name: "Premium models", detail: ", with no API keys to set up" },
    ...(plan.teammates
      ? [{ name: "Copilot Teammates", detail: ", an AI team that takes on tasks with you" }]
      : []),
    ...(plan.connectors
      ? [{ name: "Connectors", detail: ", to Notion, Linear, Jira and 30+ more apps" }]
      : []),
    {
      name: "Premium web search, YouTube, X and OpenArtifacts",
      detail: ", in every agent, Codex included",
    },
    plan.aiBoost
      ? { name: "AI boost search", detail: ", and chats flagged when they wait on you" }
      : { name: "Chats flagged", detail: " when they wait on you" },
  ];
}

export function CopilotPlusWelcomeModalContent({
  plan,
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
          {planItems(plan).map((item) => (
            <li key={item.name} className="tw-m-0">
              <strong className="tw-font-semibold tw-text-normal">{item.name}</strong>
              {item.detail}
            </li>
          ))}
        </ul>
      </div>
      <p className="tw-m-0 tw-text-ui-small tw-text-muted">
        Everything is on. Each one has its own switch on{" "}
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
      <p className="tw-m-0 tw-border-0 tw-border-t tw-border-solid tw-border-border tw-pt-4 tw-text-sm">
        Would you like to make <b className="tw-text-accent">{DEFAULT_COPILOT_PLUS_CHAT_MODEL}</b>{" "}
        the default model for chat and your agents now? You can always change this later in
        Settings.
      </p>
      <div className="tw-flex tw-w-full tw-justify-end tw-gap-2">
        <Button variant="ghost" onClick={onCancel}>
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
        plan={{
          teammates: hasVerifiedFeature("custom_agents"),
          connectors: hasVerifiedFeature("connectors"),
          aiBoost: hasVerifiedFeature("search_ai_boost"),
        }}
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
