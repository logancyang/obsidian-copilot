import { useApp } from "@/context";
import { logError } from "@/logger";
import { useLicenseState } from "@/plusUtils";
import { confirmRemoveLicense } from "@/settings/v2/components/confirmRemoveLicense";
import {
  LicenseStatusBar,
  type LicenseUsage,
  NO_LICENSE_USAGE,
} from "@/settings/v2/components/ui/LicenseStatusBar";
import React, { useEffect, useState } from "react";

const LIFETIME_PLAN = "believer";

interface LicenseStatusProps {
  readUsage?: () => Promise<readonly LicenseUsage[]>;
}

export function LicenseStatus({ readUsage }: LicenseStatusProps) {
  const app = useApp();
  const { status, plan } = useLicenseState();
  const [usage, setUsage] = useState(NO_LICENSE_USAGE);
  const isActive = status === "active";

  useEffect(() => {
    if (!isActive || !readUsage) return;
    let cancelled = false;
    readUsage().then(
      (next) => {
        if (!cancelled) setUsage(next);
      },
      (error) => logError("Could not read Copilot Plus usage", error)
    );
    return () => {
      cancelled = true;
      setUsage(NO_LICENSE_USAGE);
    };
  }, [isActive, readUsage]);

  if (!isActive) return null;
  return (
    <LicenseStatusBar
      planLabel={plan === LIFETIME_PLAN ? "Lifetime" : (plan ?? "Active")}
      usage={usage}
      onRemove={() => confirmRemoveLicense(app)}
    />
  );
}
