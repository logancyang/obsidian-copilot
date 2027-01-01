import type { Meta, StoryObj } from "@/lib/story";
import {
  ProviderVerificationStatus,
  type ProviderVerificationStatusProps,
} from "./ProviderVerificationStatus";

const meta = {
  title: "Settings/Provider Verification",
  component: ProviderVerificationStatus,
  parameters: { gallery: { host: "settings-tab", layout: "padded" } },
} satisfies Meta<ProviderVerificationStatusProps>;
export default meta;

export const Verified: StoryObj<ProviderVerificationStatusProps> = {
  args: { result: { ok: true, checkedAt: 0 } },
};
export const MissingKey: StoryObj<ProviderVerificationStatusProps> = {
  args: {
    result: {
      ok: false,
      code: "missing_api_key",
      message: "API key is missing. Configure this provider to enter it again.",
      checkedAt: 0,
    },
  },
};
export const InvalidKey: StoryObj<ProviderVerificationStatusProps> = {
  args: {
    result: {
      ok: false,
      code: "invalid_api_key",
      message: "The provider rejected this API key.",
      checkedAt: 0,
    },
  },
};
export const Offline: StoryObj<ProviderVerificationStatusProps> = {
  args: {
    result: { ok: false, code: "network", message: "Could not reach this provider.", checkedAt: 0 },
  },
};
