import { CopilotPlusWelcomeModal } from "@/components/modals/CopilotPlusWelcomeModal";
import { useApp } from "@/context";
import {
  checkIsPaidUser,
  type LicenseStatus,
  navigateToPlusPage,
  useLicenseState,
} from "@/plusUtils";
import { setSettings, useSettingsValue } from "@/settings/model";
import { confirmRemoveLicense } from "@/settings/v2/components/confirmRemoveLicense";
import { InactiveLicenseCard } from "@/settings/v2/components/ui/InactiveLicenseCard";
import { LicenseKeyField } from "@/settings/v2/components/ui/LicenseKeyField";
import { PlusUpsell } from "@/settings/v2/components/ui/PlusUpsell";
import { safeAsyncHandler } from "@/utils/safeAsyncHandler";
import React, { useState } from "react";

interface PlusSettingsProps {
  onSeeFeatures?: () => void;
}

export function PlusSettings({ onSeeFeatures }: PlusSettingsProps) {
  const app = useApp();
  const settings = useSettingsValue();
  const { status } = useLicenseState();
  const [enteringFrom, setEnteringFrom] = useState<LicenseStatus | null>(null);
  const [licenseKey, setLicenseKey] = useState("");
  const [isChecking, setIsChecking] = useState(false);
  const [isRejected, setIsRejected] = useState(false);

  const apply = async () => {
    // The welcome dialog a key opens covers the update dialog; its record is held aside while the key is
    // checked, so the home can't open that dialog over the welcome as the license turns active, and comes
    // back when no welcome opens. https://github.com/Brevilabs/obsidian-copilot-private/issues/1195
    const updateRecord = settings.plusToolsMigration;
    setSettings({ plusLicenseKey: licenseKey, plusToolsMigration: undefined });
    setIsChecking(true);
    const isPaid = await checkIsPaidUser(app, { trigger: "manual" });
    setIsChecking(false);
    if (!isPaid) {
      setSettings({ plusToolsMigration: updateRecord });
      setIsRejected(true);
      return;
    }
    setEnteringFrom(null);
    setLicenseKey("");
    new CopilotPlusWelcomeModal(app, onSeeFeatures).open();
  };

  if (status === "active") return null;

  const keyField = enteringFrom && (
    <LicenseKeyField
      value={licenseKey}
      isChecking={isChecking}
      isRejected={isRejected}
      onChange={(value) => {
        setLicenseKey(value);
        setIsRejected(false);
      }}
      onApply={safeAsyncHandler(apply)}
    />
  );

  // Applying a key stores it before it is checked, which already reads as inactive, so the card stays the one the user opened the field on.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1200
  return (enteringFrom ?? status) === "none" ? (
    <PlusUpsell
      onSeePlans={() => navigateToPlusPage("settings")}
      onEnterKey={() => setEnteringFrom("none")}
      onSeeFeatures={onSeeFeatures}
      keyField={keyField}
    />
  ) : (
    <InactiveLicenseCard
      onEnterKey={() => setEnteringFrom("inactive")}
      onRenew={() => navigateToPlusPage("settings")}
      onRemove={() => confirmRemoveLicense(app)}
      keyField={keyField}
    />
  );
}
