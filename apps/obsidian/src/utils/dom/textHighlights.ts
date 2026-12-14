export function rangeAt(root: Element, start: number, end: number): Range | null {
  const walker = root.ownerDocument.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const range = root.ownerDocument.createRange();
  let seen = 0;
  let started = false;
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const length = (node as Text).length;
    // At a cell boundary, centering the match on the previous cell leaves the matched text out of view. https://github.com/logancyang/obsidian-copilot/issues/4867
    if (!started && start < seen + length) {
      range.setStart(node, start - seen);
      started = true;
    }
    if (started && end <= seen + length) {
      range.setEnd(node, end - seen);
      return range;
    }
    seen += length;
  }
  return null;
}

export function highlightLayer(
  view: Window & typeof window,
  name: string,
  priority: number
): Highlight {
  const existing = view.CSS.highlights.get(name);
  if (existing) return existing;
  const created = new view.Highlight();
  created.priority = priority;
  view.CSS.highlights.set(name, created);
  return created;
}
