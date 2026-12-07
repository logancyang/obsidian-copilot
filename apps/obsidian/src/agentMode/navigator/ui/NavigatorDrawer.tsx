import {
  ensureNavigatorEntitlement,
  useIsNavigatorEnabled,
} from "@/agentMode/navigator/navigatorEntitlement";
import { NavigatorUpsellModal } from "@/agentMode/navigator/ui/NavigatorUpsell";
import {
  SessionsSidebar,
  type SessionsSidebarProps,
} from "@/agentMode/navigator/ui/SessionsSidebar";
import React, { useEffect, useRef } from "react";

export interface NavigatorDrawerFrameProps {
  onClose: () => void;
  children: React.ReactNode;
}

export function NavigatorDrawerFrame({
  onClose,
  children,
}: NavigatorDrawerFrameProps): React.ReactElement {
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => panelRef.current?.focus(), []);

  return (
    <div
      className="tw-absolute tw-inset-0 tw-z-cover tw-overflow-hidden tw-@container/navigator"
      onKeyDown={(event) => {
        if (event.key !== "Escape" || event.defaultPrevented) return;
        event.preventDefault();
        onClose();
      }}
    >
      <div
        aria-hidden="true"
        className="tw-absolute tw-inset-0 tw-hidden tw-bg-overlay tw-opacity-40 tw-duration-200 tw-animate-in tw-fade-in @[480px]/navigator:tw-block"
        onClick={onClose}
      />
      <div
        ref={panelRef}
        role="region"
        aria-label="Copilot Navigator"
        tabIndex={-1}
        className="tw-absolute tw-inset-y-0 tw-right-0 tw-flex tw-w-full tw-flex-col tw-bg-secondary tw-outline-none tw-duration-200 tw-animate-in tw-slide-in-from-right-full @[480px]/navigator:tw-w-80 @[480px]/navigator:tw-border-y-0 @[480px]/navigator:tw-border-l @[480px]/navigator:tw-border-r-0 @[480px]/navigator:tw-border-solid @[480px]/navigator:tw-border-border @[480px]/navigator:tw-shadow-xl"
      >
        {children}
      </div>
    </div>
  );
}

export interface NavigatorDrawerProps extends SessionsSidebarProps {
  open: boolean;
  onOpen: () => void;
}

export function NavigatorDrawer({
  open,
  onOpen,
  onClose,
  ...sidebarProps
}: NavigatorDrawerProps): React.ReactElement | null {
  const enabled = useIsNavigatorEnabled();
  const { app } = sidebarProps.plugin;
  const awaitingUnlock = useRef(false);

  // Every open checks the license, so usage is counted; without access the Supporter dialog opens instead of the Navigator.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/834
  useEffect(() => {
    if (!open) return;
    let current = true;
    void ensureNavigatorEntitlement(app).then((allowed) => {
      if (!current || allowed) return;
      onClose();
      new NavigatorUpsellModal(app).open();
      awaitingUnlock.current = true;
    });
    return () => {
      current = false;
    };
  }, [open, app, onClose]);

  // A Supporter who unlocks preview from the dialog lands in the Navigator without finding its button again.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/819
  useEffect(() => {
    if (!awaitingUnlock.current || enabled !== true) return;
    awaitingUnlock.current = false;
    onOpen();
  }, [enabled, onOpen]);

  if (!open || enabled === false) return null;

  return (
    <NavigatorDrawerFrame onClose={onClose}>
      <SessionsSidebar {...sidebarProps} onClose={onClose} />
    </NavigatorDrawerFrame>
  );
}
