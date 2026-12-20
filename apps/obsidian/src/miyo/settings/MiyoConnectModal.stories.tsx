import { createProductUrl, PRODUCT_URLS } from "@/lib/productLinks";
import type { Meta, StoryObj } from "@/lib/story";
import React from "react";
import { MiyoConnectContent } from "./MiyoConnectModal";

type MiyoConnectContentProps = React.ComponentProps<typeof MiyoConnectContent>;

const meta = {
  title: "Settings/Miyo Connect Dialog",
  component: MiyoConnectContent,
  args: {
    step: "addVault",
    downloadUrl: createProductUrl(PRODUCT_URLS.MIYO, "connection"),
    canAutoAdd: true,
    onClose: () => {},
    onRetry: () => {},
    onAddVault: async () => "added",
  },
  parameters: { gallery: { host: "modal", layout: "padded" } },
} satisfies Meta<MiyoConnectContentProps>;
export default meta;

export const RegisterVault: StoryObj<MiyoConnectContentProps> = {};

export const ManualSetup: StoryObj<MiyoConnectContentProps> = {
  args: { canAutoAdd: false },
};

export const MiyoNotRunning: StoryObj<MiyoConnectContentProps> = {
  args: { step: "guide" },
};

export const RefusedWithReason: StoryObj<MiyoConnectContentProps> = {
  args: {
    onAddVault: async () => ({
      error:
        'This folder is inside "Documents" (/home/felix/Documents), which is already in Miyo. ' +
        'Remove "Documents" from Miyo, or exclude this folder from it, then try again.',
    }),
  },
};

export const RefusedWithoutReason: StoryObj<MiyoConnectContentProps> = {
  args: { onAddVault: async () => ({ error: "" }) },
};
