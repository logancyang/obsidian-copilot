import * as React from "react";
import * as ScrollAreaPrimitive from "@radix-ui/react-scroll-area";

import { bindGestureEndSweep } from "@/lib/gesture-suppression";
import { cn } from "@/lib/utils";

const ScrollArea = React.forwardRef<
  React.ElementRef<typeof ScrollAreaPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof ScrollAreaPrimitive.Root>
>(({ className, children, ...props }, ref) => {
  // Thumb safety net (#5037): the dependency's thumb drag saves the body's
  // current inline webkitUserSelect at pointerdown and re-applies that saved
  // value at pointerup on the capturing element. A failed prior gesture can
  // leave "none" saved, and the next thumb drag then restores "none" over
  // "none" — selection stays dead app-wide with no in-page path that clears
  // it. This sweep clears the inline value on any pointerup/pointercancel;
  // bubble phase, so it runs after the dependency's own pointerup handler.
  // Restore by clearing, never by re-applying a saved value. node_modules is
  // not patched.
  // https://github.com/logancyang/obsidian-copilot/issues/5037
  const rootRef = React.useRef<HTMLDivElement | null>(null);
  const setRootRef = React.useCallback(
    (node: HTMLDivElement | null) => {
      rootRef.current = node;
      if (typeof ref === "function") {
        ref(node);
      } else if (ref) {
        ref.current = node;
      }
    },
    [ref]
  );
  React.useEffect(() => {
    // Bind the sweep where the component actually mounts: popovers render
    // into another window's document through the portal containers, and a
    // gesture ending there never reaches a listener on the module realm's
    // global document.
    // https://github.com/logancyang/obsidian-copilot/issues/5037
    const ownerDocument = rootRef.current?.ownerDocument ?? activeDocument;
    const unbind = bindGestureEndSweep(
      ownerDocument,
      () => {
        // The dependency latches and restores the bare realm global's body
        // (@radix-ui/react-scroll-area dist index.mjs L506-507/L518). Plugin
        // and dependency are one bundle, so that `document` is this code's
        // `document` — and when the view lives in a popout it is NOT the
        // mounted document the gesture ends in. Clear the stranded latch on
        // both candidate bodies, gated on the exact stranded value: it clears
        // "none" wherever it is found and leaves every non-"none" inline value
        // — a healthy "" or another actor's — untouched. Clear through the
        // camelCase setter — Chromium ignores removeProperty with the
        // undashed property name, so the latch would survive it. The bare
        // global is deliberate; do not swap it for ownerDocument.defaultView,
        // which resolves to the popout's realm when mounted in one.
        // https://github.com/logancyang/obsidian-copilot/issues/5037
        const stranded = "none";
        const cleared = "";
        for (const body of [ownerDocument.body, document.body]) {
          if (body.style.webkitUserSelect === stranded) {
            body.style.webkitUserSelect = cleared;
          }
        }
      },
      { capture: false }
    );
    return unbind;
  }, []);

  return (
    <ScrollAreaPrimitive.Root
      ref={setRootRef}
      className={cn("tw-relative tw-overflow-hidden", className)}
      {...props}
    >
      <ScrollAreaPrimitive.Viewport className="tw-size-full tw-rounded-[inherit] [&>div:first-child]:!tw-block">
        {children}
      </ScrollAreaPrimitive.Viewport>
      <ScrollBar />
      <ScrollAreaPrimitive.Corner />
    </ScrollAreaPrimitive.Root>
  );
});
ScrollArea.displayName = ScrollAreaPrimitive.Root.displayName;

const ScrollBar = React.forwardRef<
  React.ElementRef<typeof ScrollAreaPrimitive.ScrollAreaScrollbar>,
  React.ComponentPropsWithoutRef<typeof ScrollAreaPrimitive.ScrollAreaScrollbar>
>(({ className, orientation = "vertical", ...props }, ref) => (
  <ScrollAreaPrimitive.ScrollAreaScrollbar
    ref={ref}
    orientation={orientation}
    className={cn(
      "tw-flex tw-touch-none tw-select-none tw-transition-colors",
      orientation === "vertical" &&
        "tw-h-full tw-w-2.5 tw-border-l tw-border-l-transparent tw-p-px",
      orientation === "horizontal" &&
        "tw-h-2.5 tw-flex-col tw-border-t tw-border-t-transparent tw-p-px",
      className
    )}
    {...props}
  >
    <ScrollAreaPrimitive.ScrollAreaThumb className="tw-relative tw-flex-1 tw-rounded-full tw-bg-[var(--background-modifier-border)]" />
  </ScrollAreaPrimitive.ScrollAreaScrollbar>
));
ScrollBar.displayName = ScrollAreaPrimitive.ScrollAreaScrollbar.displayName;

export { ScrollArea };
