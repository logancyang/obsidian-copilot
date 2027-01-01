import React from "react";
import { cn } from "@/lib/utils";

export const SETTING_LIST_CLASS = cn(
  "tw-m-0 tw-list-none tw-overflow-hidden tw-rounded-xl tw-border tw-border-solid tw-border-border tw-bg-primary tw-px-0 tw-py-1.5 tw-shadow-sm"
);

export const SETTING_LIST_ROW_CLASS = cn(
  "tw-flex tw-flex-wrap tw-items-center tw-gap-x-3 tw-gap-y-2 tw-py-2.5 tw-pl-4 tw-pr-3"
);

export const SETTING_TEXT_INSET_CLASS = cn("tw-px-[17px]");

interface SettingSectionProps {
  label?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}

export function SettingSectionHeading({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "tw-text-base tw-font-semibold tw-leading-5 tw-text-normal",
        SETTING_TEXT_INSET_CLASS,
        className
      )}
      {...props}
    />
  );
}

interface SettingPageHeadingProps {
  title: React.ReactNode;
  description: React.ReactNode;
  action?: React.ReactNode;
}

export function SettingPageHeading({ title, description, action }: SettingPageHeadingProps) {
  return (
    <div className="tw-flex tw-items-center tw-justify-between tw-gap-4">
      <div className="tw-min-w-0 tw-space-y-1.5">
        <SettingSectionHeading role="heading" aria-level={2} className={cn(action && "tw-pr-0")}>
          {title}
        </SettingSectionHeading>
        <div
          className={cn(
            "tw-text-ui-small tw-leading-[18px] tw-text-muted",
            SETTING_TEXT_INSET_CLASS,
            action && "tw-pr-0"
          )}
        >
          {description}
        </div>
      </div>
      {action && <div className="tw-shrink-0">{action}</div>}
    </div>
  );
}

export function SettingSection({ label, children, className }: SettingSectionProps) {
  return (
    <div className={cn("tw-space-y-2", className)}>
      {label && <SettingSectionHeading>{label}</SettingSectionHeading>}
      <div className={cn(SETTING_LIST_CLASS, "[&>*]:tw-px-4")}>{children}</div>
    </div>
  );
}
