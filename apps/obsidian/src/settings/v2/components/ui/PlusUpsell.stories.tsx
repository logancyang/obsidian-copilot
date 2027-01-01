import type { Meta, StoryObj } from "@/lib/story";
import React from "react";
import { LicenseKeyField } from "./LicenseKeyField";
import { PlusUpsell, type PlusUpsellProps } from "./PlusUpsell";

const keyField = { value: "", isChecking: false, isRejected: false };
const ignore = () => {};

const meta = {
  title: "Settings/Plus Upsell",
  component: PlusUpsell,
  parameters: { gallery: { host: "settings-tab", layout: "padded" } },
  args: { onSeePlans: ignore, onEnterKey: ignore, onSeeFeatures: ignore },
} satisfies Meta<PlusUpsellProps>;
export default meta;

export const OnBasicTab: StoryObj<PlusUpsellProps> = {};

export const OnPlusTab: StoryObj<PlusUpsellProps> = { args: { onSeeFeatures: undefined } };

export const EnteringKey: StoryObj<PlusUpsellProps> = {
  args: { keyField: <LicenseKeyField {...keyField} onChange={ignore} onApply={ignore} /> },
};

export const CheckingKey: StoryObj<PlusUpsellProps> = {
  args: {
    keyField: (
      <LicenseKeyField
        {...keyField}
        value="plus-license-key-0000"
        isChecking
        onChange={ignore}
        onApply={ignore}
      />
    ),
  },
};

export const RejectedKey: StoryObj<PlusUpsellProps> = {
  args: {
    keyField: (
      <LicenseKeyField
        {...keyField}
        value="wrong-key"
        isRejected
        onChange={ignore}
        onApply={ignore}
      />
    ),
  },
};
