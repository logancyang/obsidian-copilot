import type { CapabilityStatus } from "@/miyo/miyoStatusStore";
import { Input } from "@/components/ui/input";
import { SettingSection } from "@/components/ui/setting-section";
import { StatusPill } from "@/components/ui/status-pill";
import { cn } from "@/lib/utils";
import React from "react";

export interface MiyoConnectionPanelProps {
  mode: "local" | "remote";
  address: string;
  onModeChange: (mode: "local" | "remote") => void;
  onAddressChange: (address: string) => void;
  downloadUrl: string;
  activeMode: "local" | "remote";
  enabled: boolean;
  status: CapabilityStatus;
  checking: boolean;
  localSupported?: boolean;
  error?: string;
  children: React.ReactNode;
}

export function MiyoConnectionPanel({
  mode,
  address,
  onModeChange,
  onAddressChange,
  downloadUrl,
  activeMode,
  enabled,
  status,
  checking,
  localSupported = true,
  error,
  children,
}: MiyoConnectionPanelProps) {
  const groupId = React.useId();
  const connected = enabled && (status === "available" || status === "stale");
  const statusLabel = checking ? "Checking…" : connected ? "Connected" : "Offline";
  return (
    <SettingSection>
      <div className="tw-flex tw-flex-col tw-items-start tw-gap-3 tw-py-3.5">
        <span id={`${groupId}-label`} className="tw-sr-only">
          Connection
        </span>
        <div
          role="radiogroup"
          aria-labelledby={`${groupId}-label`}
          className="tw-flex tw-w-full tw-flex-wrap tw-gap-3"
        >
          {(["local", "remote"] as const).map((value) => {
            const unavailable = value === "local" && !localSupported;
            return (
              <label
                key={value}
                className={cn(
                  "tw-min-w-0 tw-flex-1 tw-basis-48 tw-rounded-lg tw-border tw-border-solid tw-p-3 focus-within:tw-ring-2 focus-within:tw-ring-ring",
                  unavailable ? "tw-cursor-not-allowed tw-opacity-45" : "tw-cursor-pointer",
                  mode === value
                    ? "tw-border-interactive-accent tw-bg-interactive-accent/10"
                    : "tw-border-border"
                )}
                aria-disabled={unavailable}
              >
                <div className="tw-flex tw-flex-wrap tw-items-center tw-gap-2">
                  <span className="tw-inline-flex tw-items-center tw-gap-2">
                    <input
                      type="radio"
                      className="tw-m-0 tw-size-4 tw-shrink-0"
                      name={groupId}
                      value={value}
                      checked={mode === value}
                      disabled={unavailable}
                      onChange={() => onModeChange(value)}
                    />
                    <span className="tw-text-sm tw-font-medium">
                      {value === "local" ? "Local" : "Remote server"}
                    </span>
                  </span>
                  {activeMode === value && !unavailable && (
                    <span role="status" className="tw-inline-flex">
                      <StatusPill tone={connected && !checking ? "success" : "neutral"}>
                        {statusLabel}
                      </StatusPill>
                    </span>
                  )}
                </div>
                {unavailable && (
                  <span className="tw-mt-1 tw-block tw-text-xs tw-text-muted">
                    Needs Miyo running on this device. Use Remote server instead.
                  </span>
                )}
              </label>
            );
          })}
        </div>
        {mode === "remote" ? (
          <div className="tw-w-full tw-space-y-2">
            <label htmlFor={`${groupId}-address`} className="tw-block tw-text-xs tw-font-medium">
              Server address
            </label>
            <Input
              id={`${groupId}-address`}
              value={address}
              onChange={(event) => onAddressChange(event.target.value)}
              placeholder="http://miyo-home:8742"
              aria-invalid={Boolean(error)}
            />
          </div>
        ) : connected && activeMode === "local" ? null : (
          <div className="tw-text-xs tw-text-muted">
            Open Miyo on this computer, then connect. Don&apos;t have it yet?{" "}
            <a
              href={downloadUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="tw-text-accent tw-no-underline hover:tw-underline"
            >
              Download
            </a>
          </div>
        )}
        {error && (
          <div role="alert" className="tw-text-xs tw-text-error">
            {error}
          </div>
        )}
        {children}
      </div>
    </SettingSection>
  );
}
