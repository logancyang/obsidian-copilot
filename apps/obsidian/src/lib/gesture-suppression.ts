/**
 * Document-level gesture-end sweep for body selection/cursor suppression.
 *
 * The drag/resize handlers suppress text selection on <body> for the duration
 * of a gesture and restore it from the gesture's own pointerup closure, gated
 * on a pointerId match. When that pointerup is missed — the pointer is
 * released outside the document, the ids mismatch, or the capturing element
 * is swapped mid-drag during a live re-render — the suppression used to
 * strand on <body> until reload. Binding this sweep next to the gesture
 * listeners clears the suppression on any pointerup/pointercancel, whatever
 * its pointerId: restore by clearing, never by re-applying a saved value that
 * may itself be stale. The gesture logic itself stays pointerId-guarded (a
 * second finger must not move, resize, or release the panel —
 * https://github.com/Brevilabs/obsidian-copilot-private/issues/798).
 * https://github.com/logancyang/obsidian-copilot/issues/5037
 */

/**
 * Binds a document-level gesture-end sweep: `onGestureEnd` runs on every
 * pointerup/pointercancel that reaches the document, regardless of
 * pointerId, until the returned function unbinds it.
 *
 * Capturing by default: capture listeners on the same node run in
 * registration order, so a sweep bound after the gesture's own guarded
 * handlers runs after them. Pass `{ capture: false }` to run in the bubble
 * phase instead, after the handlers on the event path below this document.
 * React attaches its delegated synthetic listeners at the root/portal
 * container rather than the element itself, so a document-level bubble sweep
 * runs after a React dependency's own pointerup handler (the scroll-area
 * thumb net relies on this to run after the dependency's restore).
 * https://github.com/logancyang/obsidian-copilot/issues/5037
 */
export function bindGestureEndSweep(
  doc: Document,
  onGestureEnd: () => void,
  options: { capture?: boolean } = {}
): () => void {
  const capture = options.capture ?? true;
  const handler = (): void => {
    onGestureEnd();
  };
  doc.addEventListener("pointerup", handler, capture);
  doc.addEventListener("pointercancel", handler, capture);
  return () => {
    doc.removeEventListener("pointerup", handler, capture);
    doc.removeEventListener("pointercancel", handler, capture);
  };
}
