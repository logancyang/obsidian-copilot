import { AgentStatusCard } from "@/agentMode/ui/AgentStatusCard";
import {
  defineChatCardSlot,
  NO_PLACED_CHAT_CARDS,
  type ChatCardContext,
} from "@/agentMode/ui/chatCards";
import { SignInCard } from "@/agentMode/ui/SignInCard";
import { useBackendAuthState } from "@/agentMode/session/useBackendAuthState";
import { SIGN_IN_OFFER, type BackendDescriptor, type SignInOffer } from "@/agentMode/session/types";
import {
  findBackendDescriptor,
  useBackendInstallState,
  useManagedInstallActionState,
  useSessionBackendDescriptor,
} from "@/agentMode/ui/useBackendDescriptor";
import { AgentSessionManager } from "@/agentMode/session/AgentSessionManager";
import { TextButton } from "@/components/ui/button";
import { logError } from "@/logger";
import type CopilotPlugin from "@/main";
import { Notice } from "obsidian";
import React from "react";

interface Props {
  manager?: AgentSessionManager;
  plugin: CopilotPlugin;
  onInstallClick: () => void;
}

export const AgentModeStatus: React.FC<Props> = ({ manager, plugin, onInstallClick }) => {
  const descriptor = useSessionBackendDescriptor(manager);
  const installState = useBackendInstallState(descriptor);
  const managedInstall = useManagedInstallActionState(descriptor, plugin);
  const auth = useBackendAuthState(descriptor);

  const [, setTick] = React.useState(0);
  React.useEffect(() => {
    if (!manager) return;
    return manager.subscribe(() => setTick((v) => v + 1));
  }, [manager]);

  const heldConfigChange = manager?.hasHeldConfigChange(descriptor.id) ?? false;
  // A reload waits for a running turn to finish, so read the queued restart
  // rather than the click: the action then reports progress for exactly as
  // long as the restart is actually outstanding.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/475
  const reloading = manager?.isBackendRestartPending(descriptor.id) ?? false;

  const handleReload = React.useCallback(() => {
    manager?.applyHeldConfigChange(descriptor.id).catch((e) => {
      logError("[AgentMode] reload after config change failed", e);
    });
  }, [manager, descriptor.id]);

  const handleUpgrade = React.useCallback(() => {
    const action = descriptor.managedInstall;
    if (!action || managedInstall.kind === "running") return;
    new Notice(`Updating ${descriptor.displayName}…`);
    action
      .run(plugin.app, plugin.manifest)
      .then(() => new Notice(`${descriptor.displayName} updated.`))
      .catch((e) => {
        logError("[AgentMode] upgrade failed", e);
        new Notice(
          `Failed to update ${descriptor.displayName}. Check the Copilot log for details.`
        );
      });
  }, [descriptor, plugin, managedInstall.kind]);

  if (installState.kind === "absent") {
    return (
      <AgentStatusCard
        message={`${descriptor.displayName} not installed`}
        action={{ label: `Install ${descriptor.displayName}`, onClick: onInstallClick }}
      />
    );
  }

  if (installState.kind === "checking") {
    return <AgentStatusCard message={`Checking ${descriptor.displayName} version…`} />;
  }

  if (installState.kind === "incompatible") {
    const canUpgrade = descriptor.managedInstall !== undefined;
    const upgrading = managedInstall.kind === "running";
    const failed = managedInstall.kind === "error";
    return (
      <AgentStatusCard
        tone={failed ? "error" : "warning"}
        // State supplies the summary; never infer a cause by parsing the backend's full error.
        // https://github.com/Brevilabs/obsidian-copilot-private/issues/410
        summary={
          upgrading
            ? `Updating ${descriptor.displayName}…`
            : failed
              ? `${descriptor.displayName} update failed`
              : `${descriptor.displayName} update required`
        }
        message={
          upgrading ? managedInstall.label : failed ? managedInstall.message : installState.message
        }
        action={{
          label: canUpgrade
            ? upgrading
              ? "Updating…"
              : failed
                ? "Retry"
                : "Update"
            : `Configure ${descriptor.displayName}`,
          disabled: canUpgrade && upgrading,
          onClick: canUpgrade
            ? handleUpgrade
            : () => descriptor.openInstallUI(plugin.app, plugin.manifest),
        }}
        // An older second install can stay selected after the user updates, so the card keeps asking.
        // https://github.com/Brevilabs/obsidian-copilot-private/issues/1075
        note={
          !upgrading && (
            <>
              Also check whether you have multiple versions installed and make sure you{" "}
              <TextButton onClick={() => descriptor.openInstallUI(plugin.app, plugin.manifest)}>
                set up the correct path
              </TextButton>
              .
            </>
          )
        }
      />
    );
  }

  if (installState.kind === "error") {
    return (
      <AgentStatusCard
        tone="error"
        summary={`${descriptor.displayName} setup error`}
        message={installState.message}
        action={{
          label: `Configure ${descriptor.displayName}`,
          onClick: () => descriptor.openInstallUI(plugin.app, plugin.manifest),
        }}
      />
    );
  }

  if (descriptor.auth && auth.status && !auth.status.signedIn) {
    return (
      <SignInCard
        agentName={descriptor.displayName}
        signingIn={auth.signingIn}
        signInUrl={auth.url}
        onSignIn={auth.signIn}
      />
    );
  }

  if (!manager) {
    return null;
  }

  const bootError = manager.getLastError();
  if (!bootError) {
    // Settings the running agent was spawned with have changed since. Applying
    // them restarts the backend and replaces this conversation, so the manager
    // holds the restart and the choice of when to take it belongs here. A boot
    // error keeps its recovery action, which also applies any held config.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/475
    if (!heldConfigChange) return null;
    return (
      <AgentStatusCard
        layout="row"
        message={`${descriptor.displayName} settings changed`}
        action={{
          label: reloading ? "Reloading…" : "Reload",
          disabled: reloading,
          onClick: handleReload,
        }}
      />
    );
  }

  // The agent that failed to start need not be the open chat's, so the card names and retries the failed one.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1117
  const failed = findBackendDescriptor(bootError.backendId) ?? descriptor;

  const handleRetry = (): void => {
    // A failed session may remain active after startup rejects. Apply corrected
    // settings before retrying so that session cannot mask the new config.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/475
    const retry = manager.hasHeldConfigChange(failed.id)
      ? manager.applyHeldConfigChange(failed.id)
      : manager.createSession(failed.id);
    retry.catch((e) => {
      logError("[AgentMode] retry failed", e);
    });
  };

  return (
    <AgentStatusCard
      tone="error"
      summary={`${failed.displayName} ran into a problem`}
      message={bootError.message}
      // Retry starts or restarts a chat, so a second click while one starts would open a duplicate.
      // https://github.com/Brevilabs/obsidian-copilot-private/issues/1117
      action={{ label: "Retry", disabled: manager.getIsStarting(), onClick: handleRetry }}
    />
  );
};

interface FailedReplySignInCardProps {
  descriptor: BackendDescriptor;
  offer: SignInOffer;
  chat: ChatCardContext["chat"];
}

const FailedReplySignInCard: React.FC<FailedReplySignInCardProps> = ({
  descriptor,
  offer,
  chat,
}) => {
  const auth = useBackendAuthState(descriptor);
  // Signing in replaces only an account login; offering it for a rejected API key would move the user onto a subscription they did not choose.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1029
  if (!auth.status?.accountLogin) return null;
  if (offer.signInStarted && !auth.signingIn && auth.status?.signedIn) return null;
  return (
    <div className="tw-mx-3 tw-my-2">
      <SignInCard
        agentName={descriptor.displayName}
        signingIn={auth.signingIn}
        signInUrl={auth.url}
        onSignIn={() => {
          auth.signIn();
          chat.updateChatState(SIGN_IN_OFFER, (current) =>
            current ? { ...current, signInStarted: true } : current
          );
        }}
      />
    </div>
  );
};

export const signInCardSlot = defineChatCardSlot({
  key: SIGN_IN_OFFER,
  place: (offer) =>
    offer
      ? [{ id: "sign-in", afterUserMessageId: offer.afterUserMessageId }]
      : NO_PLACED_CHAT_CARDS,
  render: (offer, _cardId, { chat }) => {
    const descriptor = offer && findBackendDescriptor(offer.backendId);
    if (!offer || !descriptor?.auth) return null;
    return <FailedReplySignInCard descriptor={descriptor} offer={offer} chat={chat} />;
  },
});
