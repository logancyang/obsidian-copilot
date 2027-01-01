import { SETTING_LIST_ROW_CLASS } from "@/components/ui/setting-section";
import React from "react";

export interface SkillRowLayoutProps {
  name: string;
  description: string;
  annotations?: React.ReactNode;
  controls: React.ReactNode;
  actions: React.ReactNode;
}

export function SkillRowLayout({
  name,
  description,
  annotations,
  controls,
  actions,
}: SkillRowLayoutProps) {
  return (
    <div className={SETTING_LIST_ROW_CLASS}>
      <div className="tw-min-w-0 tw-max-w-full tw-flex-1 tw-basis-48 tw-@container/skill-title">
        <div className="tw-flex tw-flex-wrap tw-items-center tw-gap-2">
          <span
            title={name}
            className="tw-max-w-full tw-truncate tw-text-sm tw-font-medium tw-leading-4 tw-text-normal"
          >
            {name}
          </span>
          {annotations}
        </div>
        {description.length > 0 && (
          <div
            title={description}
            className="tw-mt-1 tw-truncate tw-text-xs tw-leading-4 tw-text-muted"
          >
            {description}
          </div>
        )}
      </div>
      <div className="tw-flex tw-shrink-0 tw-items-center tw-gap-3">
        {controls}
        {actions}
      </div>
    </div>
  );
}
