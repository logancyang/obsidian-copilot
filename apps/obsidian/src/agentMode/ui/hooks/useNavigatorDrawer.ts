import { EVENT_NAMES } from "@/constants";
import { ChatViewEventTarget, EventTargetContext } from "@/context";
import { useCallback, useContext, useEffect, useState } from "react";

export interface NavigatorDrawerState {
  open: boolean;
  toggle: () => void;
  close: () => void;
}

export function useNavigatorDrawer(): NavigatorDrawerState {
  const [open, setOpen] = useState(false);
  const eventTarget = useContext(EventTargetContext);

  useEffect(() => {
    const bus = eventTarget instanceof ChatViewEventTarget ? eventTarget : null;
    const handleOpen = () => {
      bus?.consumePendingOpenNavigator();
      setOpen(true);
    };
    eventTarget?.addEventListener(EVENT_NAMES.OPEN_NAVIGATOR, handleOpen);
    if (bus?.consumePendingOpenNavigator()) setOpen(true);
    return () => eventTarget?.removeEventListener(EVENT_NAMES.OPEN_NAVIGATOR, handleOpen);
  }, [eventTarget]);

  const toggle = useCallback(() => setOpen((current) => !current), []);
  const close = useCallback(() => setOpen(false), []);
  return { open, toggle, close };
}
