import { usePlugin } from "@/contexts/PluginContext";
import { useTab } from "@/contexts/TabContext";
import { shouldUseMiyo } from "@/miyo/miyoRuntimePolicy";
import { useIsEntitlementVerificationPending, useLicenseState } from "@/plusUtils";
import { updateSetting, useSettingsValue } from "@/settings/model";
import { LicenseStatus } from "@/settings/v2/components/LicenseStatus";
import { PlusSettings } from "@/settings/v2/components/PlusSettings";
import { type LicenseUsage, NO_LICENSE_USAGE } from "@/settings/v2/components/ui/LicenseStatusBar";
import {
  PlusFeatures,
  type PlusFeatureControl,
  type PlusFeatureId,
  type PlusFeatureNote,
} from "@/settings/v2/components/ui/PlusFeatures";
import { isDesktopRuntime } from "@/utils/desktopRuntime";
import React from "react";

type PlusSwitchSetting = Extract<
  PlusFeatureId,
  | "premiumWebSearch"
  | "youtubeTranscripts"
  | "xPosts"
  | "openArtifacts"
  | "flagChatsWaitingOnYou"
  | "aiBoostSearch"
>;

async function readLicenseUsage(): Promise<readonly LicenseUsage[]> {
  const { CopilotPlusUsageReader } = await import("@/agentMode");
  const reading = await new CopilotPlusUsageReader().readPlanUsage();
  return reading.kind === "usage" ? reading.planUsage.windows : NO_LICENSE_USAGE;
}

export const PlusTab: React.FC = () => {
  const plugin = usePlugin();
  const settings = useSettingsValue();
  const { setSelectedTab, showAgentModels } = useTab();
  const license = useLicenseState().status;
  const isVerificationPending = useIsEntitlementVerificationPending();
  // An inactive key keeps every row in place at its saved choice, so the user sees what comes back with a working key.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1200
  const unavailable = isVerificationPending || license !== "active";

  const toggle = (setting: PlusSwitchSetting): PlusFeatureControl => ({
    kind: "switch",
    checked: settings[setting],
    disabled: unavailable,
    onCheckedChange: (checked) => updateSetting(setting, checked),
  });
  const action = (label: string, onClick: () => void, disabled = false): PlusFeatureControl => ({
    kind: "button",
    label,
    disabled: unavailable || disabled,
    onClick,
  });
  const { openNewTeammate } = plugin;

  // AI boost ranks what Miyo finds, so a switch that is on does nothing without Miyo and the row says so.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1194
  const boostNote: PlusFeatureNote | undefined =
    license === "active" && settings.aiBoostSearch && !shouldUseMiyo(settings)
      ? {
          text: "Needs Miyo, which isn't set up.",
          action: { label: "Set up Miyo", onClick: () => setSelectedTab("miyo") },
        }
      : undefined;

  return (
    <PlusFeatures
      licenseCard={
        <>
          <PlusSettings />
          <LicenseStatus readUsage={isDesktopRuntime() ? readLicenseUsage : undefined} />
        </>
      }
      license={license}
      toolsOnDesktopOnly={!isDesktopRuntime()}
      controls={{
        premiumWebSearch: toggle("premiumWebSearch"),
        youtubeTranscripts: toggle("youtubeTranscripts"),
        xPosts: toggle("xPosts"),
        openArtifacts: toggle("openArtifacts"),
        flagChatsWaitingOnYou: toggle("flagChatsWaitingOnYou"),
        aiBoostSearch: toggle("aiBoostSearch"),
        premiumModels: action("Configure models", () => showAgentModels("opencode")),
        copilotTeammates: action(
          "Create a teammate",
          () => {
            (plugin.app as unknown as { setting: { close: () => void } }).setting.close();
            void openNewTeammate?.();
          },
          // Teammates load only with desktop agent chats; elsewhere the button would close settings and open nothing.
          // https://github.com/Brevilabs/obsidian-copilot-private/issues/1194
          !openNewTeammate
        ),
        connectors: action("Open Connectors", () => setSelectedTab("connectors")),
      }}
      notes={boostNote && { aiBoostSearch: boostNote }}
    />
  );
};
