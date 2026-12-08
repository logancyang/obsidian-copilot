import {
  useNavigatorDrawer,
  type NavigatorDrawerState,
} from "@/agentMode/navigator/hooks/useNavigatorDrawer";
import {
  ensureNavigatorEntitlement,
  useIsNavigatorEnabled,
} from "@/agentMode/navigator/navigatorEntitlement";
import { NavigatorUpsellModal } from "@/agentMode/navigator/ui/NavigatorUpsell";
import {
  SessionsSidebar,
  type SessionsSidebarProps,
} from "@/agentMode/navigator/ui/SessionsSidebar";
import { EVENT_NAMES } from "@/constants";
import { EventTargetContext } from "@/context";
import { cn } from "@/lib/utils";
import React, {
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

export interface NavigatorDrawerFrameProps {
  onClose: () => void;
  closing?: boolean;
  onClosed?: () => void;
  children: React.ReactNode;
}

export function NavigatorDrawerFrame({
  onClose,
  closing = false,
  onClosed,
  children,
}: NavigatorDrawerFrameProps): React.ReactElement {
  const panelRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const eventTarget = useContext(EventTargetContext);

  // Focusing the panel while it still sits off-screen would scroll it into view and make the slide-in jump.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1103
  useEffect(() => panelRef.current?.focus({ preventScroll: true }), []);

  // Coming back to Copilot Chat with the Navigator open returns the keyboard to the Navigator, not the chat hidden under it.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1103
  useEffect(() => {
    if (closing) return;
    const refocus = () => panelRef.current?.focus({ preventScroll: true });
    eventTarget?.addEventListener(EVENT_NAMES.CHAT_IS_VISIBLE, refocus);
    return () => eventTarget?.removeEventListener(EVENT_NAMES.CHAT_IS_VISIBLE, refocus);
  }, [eventTarget, closing]);

  // With no slide-out running, no animationend would ever remove the panel from over the chat.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1103
  useLayoutEffect(() => {
    if (!closing || !panelRef.current) return;
    const { animationName } = panelRef.current.ownerDocument.defaultView!.getComputedStyle(
      panelRef.current
    );
    if (!animationName || animationName === "none") onClosed?.();
  }, [closing, onClosed]);

  return (
    <div
      className={cn(
        "tw-absolute tw-inset-0 tw-z-cover tw-overflow-hidden tw-@container/navigator",
        closing && "tw-pointer-events-none"
      )}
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
        className={cn(
          "tw-absolute tw-inset-y-0 tw-right-0 tw-flex tw-w-full tw-flex-col tw-border-0 tw-border-solid tw-border-border tw-bg-secondary tw-outline-none tw-duration-200 @[672px]/navigator:tw-w-[448px] @[672px]/navigator:tw-border-l @[672px]/navigator:tw-shadow-[-12px_0_24px_-12px_rgba(0,0,0,0.35)]",
          closing
            ? "tw-ease-in tw-animate-out tw-slide-out-to-right-full tw-fill-mode-forwards"
            : "tw-ease-out tw-animate-in tw-slide-in-from-right-full"
        )}
        onAnimationEnd={(event) => {
          if (closing && event.target === event.currentTarget) onClosed?.();
        }}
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
  const admitted = useRef(false);

  const closeIntoUpsell = useCallback(() => {
    onClose();
    new NavigatorUpsellModal(app).open();
    awaitingUnlock.current = true;
  }, [app, onClose]);

  // Every open checks the license, so usage is counted; without access the Supporter dialog opens instead of the Navigator.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/834
  useEffect(() => {
    if (!open) return;
    let current = true;
    void ensureNavigatorEntitlement(app).then((allowed) => {
      if (!current) return;
      if (allowed) admitted.current = true;
      else closeIntoUpsell();
    });
    return () => {
      current = false;
      admitted.current = false;
    };
  }, [open, app, closeIntoUpsell]);

  // A cached grant opens the Navigator at once, so a license check that then revokes access must close it, or its button stays pressed over nothing.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/834
  useEffect(() => {
    if (!open || !admitted.current || enabled !== false) return;
    admitted.current = false;
    closeIntoUpsell();
  }, [open, enabled, closeIntoUpsell]);

  // A Supporter who unlocks preview from the dialog lands in the Navigator without finding its button again.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/819
  useEffect(() => {
    if (!awaitingUnlock.current || enabled !== true) return;
    awaitingUnlock.current = false;
    onOpen();
  }, [enabled, onOpen]);

  const [mounted, setMounted] = useState(open);
  if (open && !mounted) setMounted(true);
  const handleClosed = useCallback(() => setMounted(false), []);

  if (!mounted || enabled === false) return null;

  return (
    <NavigatorDrawerFrame onClose={onClose} closing={!open} onClosed={handleClosed}>
      <SessionsSidebar {...sidebarProps} onClose={onClose} />
    </NavigatorDrawerFrame>
  );
}

export interface NavigatorControls extends NavigatorDrawerState {
  replacesRecentChats: boolean;
}

export interface NavigatorDrawerHostProps extends Omit<SessionsSidebarProps, "onClose"> {
  children: (navigator: NavigatorControls) => React.ReactNode;
}

export function NavigatorDrawerHost({
  children,
  ...sidebarProps
}: NavigatorDrawerHostProps): React.ReactElement {
  const navigator = useNavigatorDrawer();
  const replacesRecentChats = useNavigatorReplacesRecentChats();
  return (
    <div className="tw-relative tw-size-full tw-overflow-hidden">
      {children({ ...navigator, replacesRecentChats })}
      <NavigatorDrawer
        open={navigator.open}
        onOpen={navigator.show}
        onClose={navigator.close}
        {...sidebarProps}
      />
    </div>
  );
}

export function useNavigatorReplacesRecentChats(): boolean {
  // The Navigator lists every chat one click from the home, so a Recent chats tab beside it repeats the same list; a token still verifying counts as access, so a Supporter's Recent chats never flashes in and out.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1103
  return useIsNavigatorEnabled() !== false;
}
