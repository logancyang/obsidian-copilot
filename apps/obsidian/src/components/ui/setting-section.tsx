import React from "react";
import { cn } from "@/lib/utils";

// Obsidian has no border reset, so a divider shows only with a style, and the style needs every other side at 0. https://github.com/Brevilabs/obsidian-copilot-private/issues/1200
export const SETTING_DIVIDERS_CLASS = cn(
  "tw-divide-x-0 tw-divide-y tw-divide-solid tw-divide-border"
);

export const SETTING_LIST_CLASS = cn(
  "tw-m-0 tw-list-none tw-overflow-hidden tw-rounded-xl tw-border tw-border-solid tw-border-border tw-bg-primary tw-p-0 tw-shadow-sm",
  SETTING_DIVIDERS_CLASS
);

export const SETTING_LIST_ROW_CLASS = cn(
  "tw-flex tw-flex-wrap tw-items-center tw-gap-x-3 tw-gap-y-2 tw-py-3 tw-pl-4 tw-pr-3"
);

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
      className={cn("tw-text-base tw-font-semibold tw-leading-5 tw-text-normal", className)}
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
    <div className="tw-flex tw-flex-wrap tw-items-center tw-justify-between tw-gap-x-4 tw-gap-y-2">
      <div className="tw-min-w-0 tw-space-y-1.5">
        <SettingSectionHeading role="heading" aria-level={2}>
          {title}
        </SettingSectionHeading>
        <div className="tw-text-ui-small tw-leading-[18px] tw-text-muted">{description}</div>
      </div>
      {action}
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
