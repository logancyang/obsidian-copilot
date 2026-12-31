import { CustomAgentsUpsellModal } from "@/agents/ui/CustomAgentsUpsell";
import { usePlugin } from "@/contexts/PluginContext";
import { useTab } from "@/contexts/TabContext";
import { hasSelfHostSearchKey } from "@/LLMProviders/selfHostServices";
import { shouldUseMiyo } from "@/miyo/miyoRuntimePolicy";
import { BOOST_KEY } from "@/miyo/searchBoost/access";
import {
  navigateToPlusPage,
  useIsEntitlementVerificationPending,
  useLicenseState,
  useVerifiedFeature,
} from "@/plusUtils";
import { updateSetting, useSettingsValue } from "@/settings/model";
import { PlusSettings } from "@/settings/v2/components/PlusSettings";
import {
  PLUS_FEATURES,
  PlusFeatures,
  type PlusFeatureControl,
  type PlusFeatureId,
  type PlusFeatureNote,
} from "@/settings/v2/components/ui/PlusFeatures";
import { SEARCH_PROVIDER_CONFIGS } from "@/settings/v2/components/ui/SelfHostWebSearchSettings";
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

const LOCKED: PlusFeatureControl = Object.freeze({ kind: "locked" });
const NOT_IN_PLAN: PlusFeatureControl = Object.freeze({ kind: "notInPlan" });

export const PlusTab: React.FC = () => {
  const plugin = usePlugin();
  const settings = useSettingsValue();
  const { setSelectedTab, showAgentModels } = useTab();
  const licensed = useLicenseState().status === "active";
  const pending = useIsEntitlementVerificationPending();
  const boostGrant = useVerifiedFeature("search_ai_boost");
  const teammatesGrant = useVerifiedFeature("custom_agents");
  const connectorsGrant = useVerifiedFeature("connectors");
  const selfHostGrant = useVerifiedFeature("self_host");
  const closeSettings = () =>
    (plugin.app as unknown as { setting: { close: () => void } }).setting.close();

  const toggle = (setting: PlusSwitchSetting): PlusFeatureControl =>
    licensed
      ? {
          kind: "switch",
          checked: settings[setting],
          disabled: pending,
          onCheckedChange: (checked) => updateSetting(setting, checked),
        }
      : LOCKED;
  const action = (label: string, onClick: () => void): PlusFeatureControl =>
    licensed ? { kind: "button", label, disabled: pending, onClick } : LOCKED;
  // A licensed plan can lack one feature, such as an older key without Connectors, so only that row offers Upgrade.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1194
  const inPlan = (grant: boolean | undefined, control: PlusFeatureControl) =>
    licensed && grant === false ? NOT_IN_PLAN : control;

  const boost = inPlan(boostGrant, toggle("aiBoostSearch"));
  // The Plus switch only allows AI boost; it still needs Miyo and each device's own yes, so the row says which is missing.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1194
  let boostNote: PlusFeatureNote | undefined;
  if (boost.kind === "switch" && boost.checked && !shouldUseMiyo(settings)) {
    boostNote = {
      text: "Needs Miyo, which isn't set up.",
      action: { label: "Set up Miyo", onClick: () => setSelectedTab("miyo") },
    };
  } else if (
    boost.kind === "switch" &&
    boost.checked &&
    plugin.app.loadLocalStorage(BOOST_KEY) !== true
  ) {
    boostNote = {
      text: "Off on this device until you say yes in Copilot search.",
      action: {
        label: "Open Copilot search",
        onClick: () => {
          closeSettings();
          void plugin.openCopilotSearch("notes");
        },
      },
    };
  }

  return (
    <PlusFeatures
      licenseCard={<PlusSettings />}
      licensed={licensed}
      toolsOnDesktopOnly={!isDesktopRuntime()}
      controls={{
        premiumWebSearch: toggle("premiumWebSearch"),
        youtubeTranscripts: toggle("youtubeTranscripts"),
        xPosts: toggle("xPosts"),
        openArtifacts: toggle("openArtifacts"),
        flagChatsWaitingOnYou: toggle("flagChatsWaitingOnYou"),
        aiBoostSearch: boost,
        premiumModels: action("Configure models", () => showAgentModels("opencode")),
        copilotTeammates: inPlan(
          teammatesGrant,
          action("Create a teammate", () => {
            closeSettings();
            void plugin.openNewTeammate?.();
          })
        ),
        connectors: inPlan(
          connectorsGrant,
          action("Open Connectors", () => setSelectedTab("connectors"))
        ),
      }}
      notes={boostNote && { aiBoostSearch: boostNote }}
      customServices={
        settings.enableSelfHostMode && selfHostGrant
          ? {
              searchProvider: hasSelfHostSearchKey()
                ? SEARCH_PROVIDER_CONFIGS[settings.selfHostSearchProvider].label
                : null,
              supadata: !!settings.supadataApiKey,
              onOpenSelfHost: () => setSelectedTab("selfhost"),
            }
          : undefined
      }
      onUpgrade={(feature) => {
        // Copilot Teammates already has its own upgrade dialog with a video, so its tag opens that instead of pricing.
        // https://github.com/Brevilabs/obsidian-copilot-private/issues/1194
        if (feature === "copilotTeammates") {
          new CustomAgentsUpsellModal(plugin.app, "plus_settings").open();
        } else {
          navigateToPlusPage("plus_settings", PLUS_FEATURES[feature].guide);
        }
      }}
    />
  );
};
