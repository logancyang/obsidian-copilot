import { Button } from "@/components/ui/button";
import { SettingItem } from "@/components/ui/setting-item";
import { SettingPageHeading, SettingSection } from "@/components/ui/setting-section";
import { useTab } from "@/contexts/TabContext";
import { cn } from "@/lib/utils";
import { useIsSelfHostEligible } from "@/plusUtils";
import { updateSetting, useSettingsValue, type SelfHostSearchProvider } from "@/settings/model";
import { SelfHostWebSearchSettings } from "@/settings/v2/components/ui/SelfHostWebSearchSettings";
import { ArrowUpRight, ShieldCheck } from "lucide-react";
import React from "react";

const BYOK_TAB_ID = "byok";

const SUPADATA_SIGNUP_URL = "https://supadata.ai/?ref=obcopilot";
const SEARCH_PROVIDER_KEY_FIELDS = {
  firecrawl: "firecrawlApiKey",
  perplexity: "perplexityApiKey",
  parallel: "parallelApiKey",
  exa: "exaApiKey",
} as const satisfies Record<SelfHostSearchProvider, keyof ReturnType<typeof useSettingsValue>>;

const SignUpLink: React.FC<{ href: string }> = ({ href }) => (
  <a
    href={href}
    target="_blank"
    rel="noopener noreferrer"
    className="tw-text-accent tw-no-underline hover:tw-underline"
  >
    Sign up <ArrowUpRight className="tw-inline tw-size-3 tw-align-text-bottom" />
  </a>
);

export const SelfHostSettings: React.FC = () => {
  const settings = useSettingsValue();
  const { setSelectedTab } = useTab();
  const isEligible = useIsSelfHostEligible();
  const selfHostOn = settings.enableSelfHostMode;

  return (
    <div className="tw-space-y-5">
      <SettingPageHeading
        title="Self-Host Mode"
        description="Use your own servers for models and document processing."
      />

      <SettingSection>
        <SettingItem
          type="switch"
          title={
            <>
              Enable Self-Host Mode
              <span className="tw-rounded-sm tw-bg-interactive-normal tw-px-1.5 tw-py-0.5 tw-text-ui-smallest tw-font-semibold tw-leading-none tw-text-muted">
                Lifetime license
              </span>
            </>
          }
          checked={selfHostOn}
          onCheckedChange={(checked) => updateSetting("enableSelfHostMode", checked)}
          disabled={isEligible !== true && !selfHostOn}
        />

        <div className="tw-flex tw-items-center tw-gap-2 tw-py-2.5 tw-text-xs tw-leading-4 tw-text-muted">
          <ShieldCheck className="tw-size-3.5 tw-shrink-0 tw-text-accent" />
          Cloud agents and models stay available, marked with a warning.
        </div>
      </SettingSection>

      <div className={cn("tw-space-y-5", !selfHostOn && "tw-pointer-events-none tw-opacity-40")}>
        <SettingSection label="Web search">
          <SelfHostWebSearchSettings
            apiKeys={{
              firecrawl: settings.firecrawlApiKey,
              perplexity: settings.perplexityApiKey,
              parallel: settings.parallelApiKey,
              exa: settings.exaApiKey,
            }}
            disabled={!selfHostOn}
            provider={settings.selfHostSearchProvider}
            onProviderChange={(provider) => updateSetting("selfHostSearchProvider", provider)}
            onApiKeyChange={(provider, value) =>
              updateSetting(SEARCH_PROVIDER_KEY_FIELDS[provider], value)
            }
          />

          <SettingItem
            type="password"
            title="Supadata API key"
            description={
              <span>
                For YouTube transcripts. <SignUpLink href={SUPADATA_SIGNUP_URL} />
              </span>
            }
            value={settings.supadataApiKey}
            onChange={(value) => updateSetting("supadataApiKey", value)}
            placeholder="sd-…"
            disabled={!selfHostOn}
          />
        </SettingSection>

        <SettingSection label="Self-hosted models">
          <SettingItem
            type="custom"
            title="LLM & embedding models"
            description="Add them as an OpenAI-compatible provider on the BYOK tab."
          >
            <Button
              variant="secondary"
              size="md"
              onClick={() => setSelectedTab(BYOK_TAB_ID)}
              disabled={!selfHostOn}
            >
              Open BYOK
            </Button>
          </SettingItem>
        </SettingSection>
      </div>
    </div>
  );
};
