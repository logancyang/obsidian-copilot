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
  <div className="tw-flex tw-w-full tw-flex-col tw-gap-3 tw-py-2.5">
    <div className="tw-flex tw-w-full tw-flex-wrap tw-items-center tw-gap-x-4 tw-gap-y-3">
      <div className="tw-min-w-0 tw-flex-1 tw-basis-48 tw-space-y-1.5">
        <div className="tw-text-sm tw-font-medium tw-leading-4">Custom instructions</div>
        <div className="tw-text-xs tw-leading-4 tw-text-muted">
          Agents follow these in every chat. Saved to AGENTS.md in your vault.
        </div>
      </div>
      <Button variant="secondary" size="md" onClick={onOpen}>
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
