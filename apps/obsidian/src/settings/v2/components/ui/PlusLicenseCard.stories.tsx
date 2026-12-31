import { Button } from "@/components/ui/button";
import { PasswordInput } from "@/components/ui/password-input";
import type { Meta, StoryObj } from "@/lib/story";
import React from "react";
import { PlusLicenseCard, type PlusLicenseCardProps } from "./PlusLicenseCard";

const meta = {
  title: "Settings/Plus License Card",
  component: PlusLicenseCard,
  parameters: { gallery: { host: "settings-tab", layout: "padded" } },
  args: {
    planLabel: "plus",
    keyField: (
      <div className="tw-flex tw-items-center tw-gap-2">
        <PasswordInput className="tw-w-full" value="plus-license-key-0000" />
        <Button>Apply</Button>
      </div>
    ),
  },
} satisfies Meta<PlusLicenseCardProps>;
export default meta;

export const OnPlusTab: StoryObj<PlusLicenseCardProps> = {};

export const OnBasicTab: StoryObj<PlusLicenseCardProps> = { args: { onSeeFeatures: () => {} } };

export const Lifetime: StoryObj<PlusLicenseCardProps> = { args: { planLabel: "Lifetime" } };

export const Checking: StoryObj<PlusLicenseCardProps> = { args: { planLabel: undefined } };
