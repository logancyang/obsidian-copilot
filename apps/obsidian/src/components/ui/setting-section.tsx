import React from "react";
import { cn } from "@/lib/utils";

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
      <div className="tw-overflow-hidden tw-rounded-xl tw-border tw-border-solid tw-border-border tw-bg-primary tw-shadow-sm">
        <div className="tw-divide-y tw-divide-border [&>*]:tw-px-4">{children}</div>
      </div>
    </div>
  );
}
