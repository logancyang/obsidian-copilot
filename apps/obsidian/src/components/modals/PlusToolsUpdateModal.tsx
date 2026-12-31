import { CopilotDialogHeading } from "@/components/modals/CopilotDialogHeading";
import { ReactModal } from "@/components/modals/ReactModal";
import { Button, TextButton } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { PLUS_TOOL_SETTINGS, type PlusToolSetting } from "@/settings/migrations/plusToolsMigration";
import { PLUS_FEATURES } from "@/settings/v2/components/ui/PlusFeatures";
import { App } from "obsidian";
import React from "react";

export interface PlusToolsUpdateContentProps {
  switches: Readonly<Record<PlusToolSetting, boolean>>;
  turnedOn: readonly PlusToolSetting[];
  onClose: () => void;
  onOpenPlusSettings: (ownerWindow: Window) => void;
}

function toolState(on: boolean, turnedOn: boolean): string {
  if (!on) return "Off, as you set it";
  return turnedOn ? "Now on" : "On";
}

export function PlusToolsUpdateContent({
  switches,
  turnedOn,
  onClose,
  onOpenPlusSettings,
}: PlusToolsUpdateContentProps): React.ReactElement {
  return (
    <div className="tw-flex tw-flex-col tw-gap-4">
      <CopilotDialogHeading>Your Plus tools now work in every agent</CopilotDialogHeading>
      <p className="tw-m-0 tw-text-sm tw-text-muted">
        Premium web search, YouTube and X now run inside Copilot, so they work in Codex chats too.
        Here is where yours stand:
      </p>
      <dl className="tw-m-0 tw-overflow-hidden tw-rounded-lg tw-border tw-border-solid tw-border-border tw-bg-secondary">
        {PLUS_TOOL_SETTINGS.map((tool, index) => {
          const nowOn = switches[tool] && turnedOn.includes(tool);
          return (
            <div
              key={tool}
              className={cn(
                "tw-flex tw-items-center tw-justify-between tw-gap-4 tw-px-3.5 tw-py-2.5 tw-text-ui-small",
                index > 0 && "tw-border-0 tw-border-t tw-border-solid tw-border-border"
              )}
            >
              <dt className="tw-font-medium tw-text-normal">{PLUS_FEATURES[tool].title}</dt>
              <dd className={cn("tw-m-0", nowOn ? "tw-text-accent" : "tw-text-muted")}>
                {toolState(switches[tool], turnedOn.includes(tool))}
              </dd>
            </div>
          );
        })}
      </dl>
      {/* Obsidian focuses a dialog's first button as it opens, so Got it comes first and the row is drawn reversed.
          https://github.com/Brevilabs/obsidian-copilot-private/issues/1164 */}
      <div className="tw-flex tw-flex-row-reverse tw-flex-wrap tw-items-center tw-justify-between tw-gap-2">
        <Button onClick={onClose}>Got it</Button>
        <TextButton
          className="tw-text-ui-small"
          onClick={(event) => {
            onOpenPlusSettings(event.currentTarget.win);
            onClose();
          }}
        >
          Change them in Plus settings
        </TextButton>
      </div>
    </div>
  );
}

export class PlusToolsUpdateModal extends ReactModal {
  constructor(
    app: App,
    private readonly switches: Readonly<Record<PlusToolSetting, boolean>>,
    private readonly turnedOn: readonly PlusToolSetting[],
    private readonly onOpenPlusSettings: (ownerWindow: Window) => void
  ) {
    super(app);
  }

  protected renderContent(close: () => void): React.ReactElement {
    return (
      <PlusToolsUpdateContent
        switches={this.switches}
        turnedOn={this.turnedOn}
        onClose={close}
        onOpenPlusSettings={this.onOpenPlusSettings}
      />
    );
  }
}
