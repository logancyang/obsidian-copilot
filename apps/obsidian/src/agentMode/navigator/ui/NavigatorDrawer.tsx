import {
  ensureNavigatorEntitlement,
  useIsNavigatorEnabled,
} from "@/agentMode/navigator/navigatorEntitlement";
import { NavigatorUpsellContent } from "@/agentMode/navigator/ui/NavigatorUpsell";
import {
  SessionsSidebar,
  type SessionsSidebarProps,
} from "@/agentMode/navigator/ui/SessionsSidebar";
import { Button } from "@/components/ui/button";
import { PanelRightClose } from "lucide-react";
import React, { useCallback, useEffect, useRef } from "react";

export const NAVIGATOR_FILLS_PANE_BELOW_PX = 480;

export interface NavigatorDrawerFrameProps {
  onClose: () => void;
  children: (closeIfFillingPane: () => void) => React.ReactNode;
}

export function NavigatorDrawerFrame({
  onClose,
  children,
}: NavigatorDrawerFrameProps): React.ReactElement {
  const frameRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => panelRef.current?.focus(), []);

  // A Navigator that fills the pane hides the chat a pick opens, so the pick also closes it.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1103
  const closeIfFillingPane = useCallback(() => {
    if ((frameRef.current?.clientWidth ?? 0) < NAVIGATOR_FILLS_PANE_BELOW_PX) onClose();
  }, [onClose]);

  return (
    <div
      ref={frameRef}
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
        {children(closeIfFillingPane)}
      </div>
    </div>
  );
}

export interface NavigatorUpsellPanelProps {
  onClose: () => void;
}

export function NavigatorUpsellPanel({ onClose }: NavigatorUpsellPanelProps): React.ReactElement {
  return (
    <div className="tw-flex tw-min-h-0 tw-flex-col tw-gap-2 tw-overflow-y-auto tw-p-2">
      <div className="tw-flex tw-items-center tw-gap-1">
        <h2 className="tw-m-0 tw-flex-1 tw-pl-2 tw-text-ui-medium tw-font-semibold">
          Copilot Navigator is a preview for Supporters
        </h2>
        <Button
          variant="ghost2"
          size="icon"
          aria-label="Close Copilot Navigator"
          title="Close Copilot Navigator"
          className="tw-size-8 tw-shrink-0"
          onClick={onClose}
        >
          <PanelRightClose className="tw-size-4" />
        </Button>
      </div>
      <div className="tw-px-2">
        <NavigatorUpsellContent onClose={onClose} />
      </div>
    </div>
  );
}

export interface NavigatorDrawerProps extends Omit<SessionsSidebarProps, "onPicked"> {
  open: boolean;
}

export function NavigatorDrawer({
  open,
  onClose,
  ...sidebarProps
}: NavigatorDrawerProps): React.ReactElement | null {
  const enabled = useIsNavigatorEnabled();
  const { app } = sidebarProps.plugin;

  // Every open checks the license, so usage is counted and a fresh grant swaps the upsell for the chats.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/834
  useEffect(() => {
    if (open) void ensureNavigatorEntitlement(app);
  }, [open, app]);

  if (!open) return null;

  return (
    <NavigatorDrawerFrame onClose={onClose}>
      {(closeIfFillingPane) =>
        enabled === false ? (
          <NavigatorUpsellPanel onClose={onClose} />
        ) : (
          <SessionsSidebar {...sidebarProps} onClose={onClose} onPicked={closeIfFillingPane} />
        )
      }
    </NavigatorDrawerFrame>
  );
}
