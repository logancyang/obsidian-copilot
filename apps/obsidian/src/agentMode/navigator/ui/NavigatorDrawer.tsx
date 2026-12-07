import {
  ensureNavigatorEntitlement,
  useIsNavigatorEnabled,
} from "@/agentMode/navigator/navigatorEntitlement";
import { NavigatorUpsellModal } from "@/agentMode/navigator/ui/NavigatorUpsell";
import {
  SessionsSidebar,
  type SessionsSidebarProps,
} from "@/agentMode/navigator/ui/SessionsSidebar";
import React, { useEffect, useId, useRef } from "react";

export interface NavigatorDrawerFrameProps {
  onClose: () => void;
  children: React.ReactNode;
}

export function NavigatorDrawerFrame({
  onClose,
  children,
}: NavigatorDrawerFrameProps): React.ReactElement {
  const panelRef = useRef<HTMLDivElement>(null);
  const titleId = useId();

  // Focusing the panel while it still sits off-screen would scroll it into view and make the slide-in jump.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1103
  useEffect(() => panelRef.current?.focus({ preventScroll: true }), []);

  return (
    <div
      className="tw-absolute tw-inset-0 tw-z-cover tw-overflow-hidden tw-@container/navigator"
      onKeyDown={(event) => {
        if (event.key !== "Escape" || event.defaultPrevented) return;
        event.preventDefault();
        onClose();
      }}
    >
      <div aria-hidden="true" className="tw-absolute tw-inset-0" onClick={onClose} />
      <div
        ref={panelRef}
        role="region"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="tw-absolute tw-inset-y-0 tw-right-0 tw-flex tw-w-full tw-flex-col tw-bg-secondary tw-outline-none tw-duration-200 tw-ease-out tw-animate-in tw-slide-in-from-right-full @[672px]/navigator:tw-w-[448px] @[672px]/navigator:tw-shadow-[-12px_0_24px_-12px_rgba(0,0,0,0.35)]"
      >
        <span id={titleId} className="tw-sr-only">
          Copilot Navigator
        </span>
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
