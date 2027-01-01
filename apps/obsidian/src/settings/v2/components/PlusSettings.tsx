import { createProductUrl, PRODUCT_URLS } from "@/lib/productLinks";
import { CopilotPlusWelcomeModal } from "@/components/modals/CopilotPlusWelcomeModal";
import { useApp } from "@/context";
import { Button } from "@/components/ui/button";
import { PasswordInput } from "@/components/ui/password-input";
import { checkIsPaidUser, navigateToPlusPage, useIsPaidUser, useLicenseState } from "@/plusUtils";
import { setSettings, useSettingsValue } from "@/settings/model";
import { PlusLicenseCard } from "@/settings/v2/components/ui/PlusLicenseCard";
import { PlusUpsell } from "@/settings/v2/components/ui/PlusUpsell";
import { ExternalLink, Loader2 } from "lucide-react";
import React, { useState } from "react";
import { safeAsyncHandler } from "@/utils/safeAsyncHandler";

function getPlusUsageMock(): { currentPct: number; weeklyPct: number } | null {
  return null;
}

const LIFETIME_PLAN = "believer";

interface PlusSettingsProps {
  onSeeFeatures?: () => void;
}

export function PlusSettings({ onSeeFeatures }: PlusSettingsProps) {
  const app = useApp();
  const settings = useSettingsValue();
  const [error, setError] = useState<string | null>(null);
  const [isChecking, setIsChecking] = useState(false);
  const isPaidUser = useIsPaidUser();
  const license = useLicenseState();
  const [localLicenseKey, setLocalLicenseKey] = useState(settings.plusLicenseKey);
  const usageData = getPlusUsageMock();

  const keyField = (
    <>
      <div className="tw-flex tw-items-center tw-gap-2">
        <PasswordInput
          className="tw-w-full"
          placeholder="Enter your license key"
          value={localLicenseKey}
          onChange={(value) => {
            setLocalLicenseKey(value);
          }}
        />
        <Button
          disabled={isChecking}
          onClick={safeAsyncHandler(async () => {
            // The welcome dialog a key opens covers the update dialog; its record is held aside while the key is
            // checked, so the home can't open that dialog over the welcome as the license turns active, and comes
            // back when no welcome opens. https://github.com/Brevilabs/obsidian-copilot-private/issues/1195
            const updateRecord = settings.plusToolsMigration;
            setSettings({ plusLicenseKey: localLicenseKey, plusToolsMigration: undefined });
            setIsChecking(true);
            const result = await checkIsPaidUser(app, { trigger: "manual" });
            setIsChecking(false);
            if (!result) {
              setSettings({ plusToolsMigration: updateRecord });
              setError("Invalid license key");
            } else {
              setError(null);
              new CopilotPlusWelcomeModal(app, onSeeFeatures).open();
            }
          })}
          className="tw-min-w-10 tw-text-xs md:tw-text-sm"
        >
          {isChecking ? <Loader2 className="tw-size-2 tw-animate-spin md:tw-size-4" /> : "Apply"}
        </Button>
      </div>
      {error && <div className="tw-text-error">{error}</div>}
    </>
  );

  if (license.status !== "active") {
    return (
      <PlusUpsell
        hasInactiveKey={license.status === "inactive"}
        isCheckingKey={isChecking}
        onSeePlans={() => navigateToPlusPage("settings")}
        onSeeFeatures={onSeeFeatures}
        keyField={keyField}
      />
    );
  }

  return (
    <PlusLicenseCard
      planLabel={
        isChecking
          ? undefined
          : license.plan === LIFETIME_PLAN
            ? "Lifetime"
            : (license.plan ?? "Active")
      }
      keyField={keyField}
      onSeeFeatures={onSeeFeatures}
    >
      {isPaidUser && usageData && (
        <div className="tw-flex tw-items-center tw-justify-between tw-gap-4 tw-border-t tw-border-border tw-pt-4 tw-text-sm">
          <div className="tw-flex tw-items-center tw-gap-3 tw-text-muted">
            <span className="tw-flex tw-items-center tw-gap-1.5">
              <span className="tw-text-accent">●</span>
              <span>
                Current 5h <strong className="tw-font-semibold">{usageData.currentPct}%</strong>{" "}
                used
              </span>
            </span>
            <span className="tw-text-faint">·</span>
            <span className="tw-flex tw-items-center tw-gap-1.5">
              <span className="tw-text-accent">●</span>
              <span>
                Weekly <strong className="tw-font-semibold">{usageData.weeklyPct}%</strong> used
              </span>
            </span>
          </div>
          <Button
            variant="ghost"
            size="sm"
            className="tw-gap-1 tw-text-sm tw-text-accent hover:tw-text-accent-hover"
            onClick={() => {
              window.open(
                createProductUrl(PRODUCT_URLS.COPILOT_DASHBOARD, "usage_footer"),
                "_blank"
              );
            }}
          >
            Dashboard <ExternalLink className="tw-size-3.5" />
          </Button>
        </div>
      )}
    </PlusLicenseCard>
  );
}
