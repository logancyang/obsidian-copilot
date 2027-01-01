import { Button } from "@/components/ui/button";
import { PasswordInput } from "@/components/ui/password-input";
import { Loader2 } from "lucide-react";
import React from "react";

export interface LicenseKeyFieldProps {
  value: string;
  isChecking: boolean;
  isRejected: boolean;
  onChange: (value: string) => void;
  onApply: () => void;
}

export function LicenseKeyField({
  value,
  isChecking,
  isRejected,
  onChange,
  onApply,
}: LicenseKeyFieldProps) {
  return (
    <div className="tw-flex tw-flex-col tw-gap-2">
      <div className="tw-flex tw-items-center tw-gap-2">
        <PasswordInput
          className="tw-min-w-0 tw-flex-1"
          inputClassName="!tw-bg-modifier-form-field md:!tw-text-sm"
          label="License key"
          placeholder="Enter your license key"
          autoFocus
          invalid={isRejected}
          value={value}
          onChange={onChange}
        />
        <Button
          className="tw-flex-none tw-px-3 tw-text-ui-small"
          disabled={isChecking || value === ""}
          onClick={onApply}
        >
          {isChecking && <Loader2 className="tw-size-3.5 tw-animate-spin" />}
          Apply
        </Button>
      </div>
      {isRejected && (
        <div role="alert" className="tw-text-ui-small tw-leading-[18px] tw-text-normal">
          This key didn&apos;t work. Check it and try again.
        </div>
      )}
    </div>
  );
}
