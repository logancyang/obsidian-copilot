import React from "react";
import { cn } from "@/lib/utils";

interface SettingSectionProps {
  label?: React.ReactNode;
  description?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}

export function SettingSection({ label, description, children, className }: SettingSectionProps) {
  return (
    <div className={cn("tw-space-y-2", className)}>
      {label && (
        <div className="tw-space-y-0.5">
          <div className="tw-text-xs tw-font-semibold tw-text-muted">{label}</div>
          {description && <div className="tw-text-xs tw-text-muted">{description}</div>}
        </div>
      )}
      <div className="tw-overflow-hidden tw-rounded-xl tw-border tw-border-solid tw-border-border tw-bg-primary tw-shadow-sm">
        <div className="tw-divide-y tw-divide-border [&>*]:tw-px-4">{children}</div>
      </div>
    </div>
  );
}
