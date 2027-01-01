import type { Meta, StoryObj } from "@/lib/story";
import React from "react";
import { InactiveLicenseCard, type InactiveLicenseCardProps } from "./InactiveLicenseCard";
import { LicenseKeyField } from "./LicenseKeyField";

const ignore = () => {};

const meta = {
  title: "Settings/Inactive License Card",
  component: InactiveLicenseCard,
  parameters: { gallery: { host: "settings-tab", layout: "padded" } },
  args: { onEnterKey: ignore, onRenew: ignore, onRemove: ignore },
} satisfies Meta<InactiveLicenseCardProps>;
export default meta;

export const Inactive: StoryObj<InactiveLicenseCardProps> = {};

export const EnteringKey: StoryObj<InactiveLicenseCardProps> = {
  args: {
    keyField: (
      <LicenseKeyField
        value=""
        isChecking={false}
        isRejected={false}
        onChange={ignore}
        onApply={ignore}
      />
    ),
  },
};
