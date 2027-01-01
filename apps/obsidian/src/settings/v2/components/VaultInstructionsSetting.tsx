import { Button } from "@/components/ui/button";
import { InstructionsTextarea } from "@/instructions/InstructionsTextarea";
import { ArrowUpRight } from "lucide-react";
import React from "react";

export interface VaultInstructionsSettingProps {
  value: string;
  onChange: (next: string) => void;
  onOpen: () => void;
}

export const VaultInstructionsSetting: React.FC<VaultInstructionsSettingProps> = ({
  value,
  onChange,
  onOpen,
}) => (
  <div className="tw-flex tw-w-full tw-flex-col tw-gap-3 tw-py-3.5">
    <div className="tw-grid tw-w-full tw-grid-cols-[minmax(0,1fr)_auto] tw-items-center tw-gap-4">
      <div className="tw-space-y-1.5">
        <div className="tw-text-sm tw-font-medium tw-leading-4">Custom instructions</div>
        <div className="tw-text-xs tw-leading-4 tw-text-muted">
          Agents follow these in every chat. Saved to AGENTS.md in your vault.
        </div>
      </div>
      <Button
        variant="secondary"
        className="tw-h-[30px] tw-gap-1.5 tw-px-3 tw-text-ui-small"
        onClick={onOpen}
      >
        <ArrowUpRight className="tw-size-3" />
        Open AGENTS.md
      </Button>
    </div>
    <InstructionsTextarea
      label="Custom instructions"
      value={value}
      onChange={onChange}
      className="tw-min-h-24"
    />
  </div>
);
