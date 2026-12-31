import { Button } from "@/components/ui/button";
import { PasswordInput } from "@/components/ui/password-input";
import type { Meta, StoryObj } from "@/lib/story";
import React from "react";
import { PlusUpsell, type PlusUpsellProps } from "./PlusUpsell";

const meta = {
  title: "Settings/Plus Upsell",
  component: PlusUpsell,
  parameters: { gallery: { host: "settings-tab", layout: "padded" } },
  args: {
    hasInactiveKey: false,
    isCheckingKey: false,
    onSeePlans: () => {},
    keyField: (
      <div className="tw-flex tw-items-center tw-gap-2">
        <PasswordInput className="tw-w-full" placeholder="Enter your license key" />
        <Button>Apply</Button>
      </div>
    ),
  },
} satisfies Meta<PlusUpsellProps>;
export default meta;

export const Free: StoryObj<PlusUpsellProps> = {};

export const InactiveKey: StoryObj<PlusUpsellProps> = { args: { hasInactiveKey: true } };

export const OnBasicTab: StoryObj<PlusUpsellProps> = { args: { onSeeFeatures: () => {} } };
