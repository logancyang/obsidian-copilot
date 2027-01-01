import React from "react";
import type {
  BackendAuthStatus,
  InstallState,
  ManagedInstallActionState,
} from "@/agentMode/session/types";
import { Button, QuietButton } from "@/components/ui/button";
import { TruncatedText } from "@/components/TruncatedText";
import { DestinationIcon } from "@/components/ui/DestinationIcon";
import { Progress } from "@/components/ui/progress";
import { StatusPill } from "@/components/ui/status-pill";
import { cn } from "@/lib/utils";
import type { Destination } from "@/types/destination";
import { openLinkInSystemBrowser } from "@/utils/electronShell";
import { AlertTriangle, Check } from "lucide-react";

const PRIMARY_BUTTON = "tw-h-[30px] tw-px-3 tw-text-ui-small";

export interface AgentBackendHeaderProps {
  displayName: string;
  installState: InstallState;
  authStatus?: BackendAuthStatus | null;
  signingIn?: boolean;
  signInUrl?: string | null;
  onSignIn?: () => void;
  managedInstall: ManagedInstallActionState;
  onUpdate?: () => void;
  resolvedPath: string | null;
  onConfigure: () => void;
  destination?: Destination;
}

interface AgentProblem {
  title: string;
  tone?: "warning" | "error";
  detail: React.ReactNode;
  hidePath?: boolean;
  primary?: React.ReactNode;
  hideConfigure?: boolean;
}

function findProblem({
  displayName,
  installState,
  authStatus,
  signingIn,
  signInUrl,
  onSignIn,
  managedInstall,
  onUpdate,
  onConfigure,
}: AgentBackendHeaderProps): AgentProblem | null {
  const primaryButton = (label: string, onClick?: () => void) => (
    <Button className={PRIMARY_BUTTON} onClick={onClick}>
      {label}
    </Button>
  );

  const repairing = installState.kind === "incompatible" || installState.kind === "error";
  if (repairing && managedInstall.kind === "running") {
    return {
      title: `Updating ${displayName}…`,
      detail: (
        <>
          {managedInstall.label}
          {managedInstall.percent !== undefined && (
            <Progress
              className="tw-mt-2 tw-h-1 tw-bg-modifier-hover"
              value={managedInstall.percent}
              aria-label="Installation progress"
            />
          )}
        </>
      ),
      hidePath: true,
      primary: (
        <Button className={PRIMARY_BUTTON} disabled>
          Updating…
        </Button>
      ),
      hideConfigure: true,
    };
  }
  if (repairing && managedInstall.kind === "error") {
    return {
      title: `${displayName} update failed`,
      tone: "error",
      detail: managedInstall.message,
      primary: primaryButton("Retry", onUpdate),
    };
  }

  // Each state offers its own fix, because a lone Configure button left people guessing what to do.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1200
  switch (installState.kind) {
    case "checking":
      return null;
    case "absent":
      return {
        title: `${displayName} isn't installed`,
        detail: onUpdate
          ? "Let Copilot install it for you, or use a copy you already have."
          : "Get the install command, or point Copilot to a copy you already have.",
        primary: primaryButton(`Install ${displayName}`, onConfigure),
        hideConfigure: true,
      };
    case "error":
      return {
        title: `${displayName} setup error`,
        tone: "error",
        detail: installState.message,
        primary: primaryButton("Configure", onConfigure),
        hideConfigure: true,
      };
    case "incompatible":
      return {
        title: `${displayName} update required`,
        tone: "warning",
        detail: `You have v${installState.currentVersion}. Copilot needs v${installState.minVersion} or newer.`,
        primary: onUpdate
          ? primaryButton("Update", onUpdate)
          : primaryButton("Configure", onConfigure),
        hideConfigure: !onUpdate,
      };
    case "ready":
      if (authStatus?.signedIn !== false) return null;
      if (!signingIn) {
        return {
          title: `${displayName} not signed in`,
          detail: "Sign in to use it in Copilot.",
          primary: primaryButton("Sign in", onSignIn),
        };
      }
      return {
        title: `Signing in to ${displayName}…`,
        detail: "Finish signing in on the page that opened in your browser.",
        primary: signInUrl ? (
          <Button asChild className={PRIMARY_BUTTON}>
            <a
              href={signInUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={openLinkInSystemBrowser}
            >
              Open sign-in page
            </a>
          </Button>
        ) : undefined,
      };
  }
}

function AgentPath({ path, destination }: { path: string | null; destination?: Destination }) {
  return (
    <>
      {path && (
        <TruncatedText className="tw-w-auto tw-min-w-0 tw-font-mono tw-text-xs tw-text-muted">
          {path}
        </TruncatedText>
      )}
      {destination && <DestinationIcon destination={destination} />}
    </>
  );
}

export function AgentBackendHeader(props: AgentBackendHeaderProps) {
  const { installState, authStatus, resolvedPath, destination, onConfigure } = props;
  const problem = findProblem(props);

  if (!problem) {
    return (
      <div className="tw-flex tw-items-center tw-justify-between tw-gap-4 tw-py-2.5">
        <div className="tw-flex tw-min-w-0 tw-flex-1 tw-items-center tw-gap-2.5">
          {installState.kind === "checking" ? (
            <StatusPill tone="neutral">Checking…</StatusPill>
          ) : authStatus === null ? (
            <StatusPill tone="neutral">Checking sign-in…</StatusPill>
          ) : (
            <StatusPill tone="success">
              <Check aria-hidden className="tw-size-3" />
              Ready
            </StatusPill>
          )}
          <AgentPath path={resolvedPath} destination={destination} />
        </div>
        <Button
          variant="secondary"
          className={cn(PRIMARY_BUTTON, "tw-shrink-0")}
          onClick={onConfigure}
        >
          Configure
        </Button>
      </div>
    );
  }

  return (
    <div className="tw-flex tw-flex-col tw-gap-3 tw-py-4 sm:tw-flex-row sm:tw-items-center sm:tw-justify-between sm:tw-gap-6">
      <div className="tw-flex tw-min-w-0 tw-flex-1 tw-flex-col tw-gap-1.5">
        <div className="tw-flex tw-items-center tw-gap-2 tw-text-sm tw-font-medium tw-leading-4">
          {problem.tone && (
            <AlertTriangle
              aria-hidden
              className={cn(
                "tw-size-4 tw-shrink-0",
                problem.tone === "error" ? "tw-text-error" : "tw-text-muted"
              )}
            />
          )}
          {problem.title}
        </div>
        <div className="tw-select-text tw-text-xs tw-leading-4 tw-text-muted [overflow-wrap:anywhere]">
          {problem.detail}
        </div>
        {!problem.hidePath && (resolvedPath || destination) && (
          <div className="tw-flex tw-min-w-0 tw-items-center tw-gap-2.5 tw-leading-4">
            <AgentPath path={resolvedPath} destination={destination} />
          </div>
        )}
      </div>
      <div className="tw-flex tw-flex-none tw-flex-row-reverse tw-items-center tw-justify-end tw-gap-3 sm:tw-flex-row">
        {!problem.hideConfigure && (
          <QuietButton className="tw-h-[30px] tw-px-1" onClick={onConfigure}>
            Configure
          </QuietButton>
        )}
        {problem.primary}
      </div>
    </div>
  );
}
